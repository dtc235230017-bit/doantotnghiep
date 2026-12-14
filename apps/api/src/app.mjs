import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { connect, fail, text, id, phoneNumber, dayStart, openSlots, step } from './data.mjs';
import { authRoutes, hashPassword } from './auth.mjs';
import { chat, saveKnowledge } from './knowledge.mjs';
import { catalogue, categoryIds, serviceGroups, publicGroupId, initializeServiceGroups } from './catalogue.mjs';
import { initializeAppointmentNumbers, nextAppointmentNumber } from './appointment-number.mjs';
import { registerOperations } from './operations.mjs';

const { client, db } = await connect();
const collection = name => db.collection(name);
await Promise.all([
  collection('slots').createIndex({ staffId: 1, start: 1 }, { unique: true }),
  collection('schedules').createIndex({ day: 1, staffId: 1 }, { unique: true }),
  collection('accounts').createIndex({ googleSub: 1 }, { unique: true, sparse: true }),
  collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  collection('appointments').createIndex({ time: 1, staffId: 1 }),
  collection('appointments').createIndex({ status: 1, day: 1, staffId: 1 }),
  collection('appointments').createIndex({ 'payment.at': 1 }),
  collection('knowledge').createIndex({ documentId: 1 }),
  collection('historyAccess').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  collection('previews').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
]);

await initializeAppointmentNumbers(client, db);
await initializeServiceGroups(db);

const adminName = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
if (!await collection('accounts').findOne({ _id: adminName, role: 'manager' })) {
  if (!id(adminName)) throw new Error('ADMIN_USERNAME không hợp lệ.');
  await collection('accounts').updateOne({ _id: adminName }, {
    $setOnInsert: { role: 'manager', passwordHash: hashPassword(process.env.ADMIN_PASSWORD), active: true }
  }, { upsert: true });
}
const app = express();
app.disable('x-powered-by');
app.use('/api', express.json({ limit: '16kb' }), (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) throw fail(415, 'Yêu cầu JSON.');
  next();
});
const limiter = limit => rateLimit({ windowMs: 60000, limit, message: { error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.' } });
const { requireUser, manager } = authRoutes(app, db, limiter(15));

app.get('/api/services', async (_req, res) => {
  const [records, groups] = await Promise.all([
    collection('services').find({ active: true }).sort({ name: 1 }).toArray(), serviceGroups(db)
  ]);
  const ids = new Set(groups.map(group => group.id));
  res.json(records.filter(service => !publicGroupId(service) || ids.has(publicGroupId(service))));
});
app.get('/api/catalogue', async (_req, res) => res.json(await catalogue(db)));
app.get('/api/service-groups', async (_req, res) => res.json(await serviceGroups(db)));
app.get('/api/service-groups/:id', async (req, res) => {
  const groups = await serviceGroups(db);
  const group = groups.find(item => item.id === req.params.id);
  if (!group) throw fail(404, 'Nhóm dịch vụ không tồn tại hoặc đã ngừng hiển thị.');
  const tables = (await catalogue(db)).filter(item => item.id === group.id || (group.id === 'goi-dau' && item.id === 'combo-goi-dau'));
  res.json({ group, tables, groups });
});
app.get('/api/manage-service-groups', requireUser, manager, async (_req, res) => res.json(await serviceGroups(db, true)));
app.put('/api/manage-service-groups/:id', requireUser, manager, async (req, res) => {
  const group = (await serviceGroups(db, true)).find(item => item.id === req.params.id);
  if (!group) throw fail(404, 'Không tìm thấy nhóm dịch vụ.');
  const { active, order } = req.body;
  const label = text(req.body.label, 80), description = text(req.body.description, 180);
  const image = text(req.body.image, 500) || group.image;
  if (!label || typeof active !== 'boolean' || !Number.isInteger(order) || order < 1 || order > 5 ||
      !/^(?:https:\/\/|\/spa\/[^/])/i.test(image)) throw fail(400, 'Kiểm tra tên, thứ tự và đường dẫn ảnh nhóm.');
  await collection('serviceGroups').updateOne({ _id: group.id }, { $set: { label, description, image, order, active } }, { upsert: true });
  res.json({ ok: true });
});
app.get('/api/availability', limiter(50), async (req, res) => {
  const { slots, times } = await openSlots(db, req.query);
  res.json(req.query.format === 'times' ? times : slots);
});
app.post('/api/chat', limiter(10), async (req, res) => res.json(await chat(db, req.body)));

function summary(appointment) {
  const { _id, number, serviceName, staffName, time, end, price, status } = appointment;
  return { code: _id, number, serviceName, staffName, time, end, price, status };
}

function bookingInput(body = {}, internal = false) {
  const { serviceId, staffId, day, time, expectedPrice, expectedDuration, format } = body;
  const name = text(body.name);
  const phone = phoneNumber(body.phone);
  const channel = internal ? 'admin' : body.channel === 'chat' ? 'chat' : 'web';
  if ((internal ? !id(staffId) : (staffId !== undefined && !id(staffId))) || !id(serviceId) ||
      typeof body.name !== 'string' || body.name.trim().length > 120 || name.length < 2 || !/\p{L}/u.test(name) || !/^0\d{9}$/.test(phone) ||
      !Number.isSafeInteger(time) || !Number.isSafeInteger(expectedPrice) || !Number.isInteger(expectedDuration)) {
    throw fail(400, 'Vui lòng nhập họ tên, số điện thoại và chọn giờ.');
  }
  if (format !== undefined && format !== 'package') throw fail(400, 'Hình thức đặt lịch không hợp lệ.');
  dayStart(day);
  return { serviceId, staffId, day, time, name, phone, channel, expectedPrice, expectedDuration, ...(format ? { format } : {}) };
}
const unavailableSlot = () => Object.assign(fail(409, 'Giờ này vừa hết chỗ hoặc không còn khả dụng. Vui lòng chọn giờ khác.'), { reason: 'slot_unavailable' });
function bookedPrice(service, format) {
  if (format !== 'package') return service.price;
  if (!Number.isSafeInteger(service.packagePrice) || service.packagePrice <= 0) throw fail(409, 'Liệu trình này hiện không khả dụng.');
  return service.packagePrice;
}
const signatureFor = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');

async function previewAppointment(req, res) {
  const data = bookingInput(req.body, Boolean(req.user));
  const { service, slots } = await openSlots(db, data);
  const slot = slots.find(item => item.time === data.time);
  if (!slot) throw unavailableSlot();
  const price = bookedPrice(service, data.format);
  if (price !== data.expectedPrice || service.duration !== data.expectedDuration) {
    throw fail(409, 'Giá hoặc thời lượng đã thay đổi. Hãy tải lại trang để xem thông tin mới.');
  }
  const key = randomUUID();
  await collection('previews').insertOne({
    _id: key, signature: signatureFor(data), expiresAt: new Date(Date.now() + 600000)
  });
  res.json({ key, serviceName: service.name, time: slot.time, price, duration: service.duration });
}

async function bookAppointment(req, res) {
  const data = bookingInput(req.body, Boolean(req.user));
  const { serviceId, staffId, day, time, name, phone, channel, expectedPrice, expectedDuration } = data;
  const { key } = req.body;
  if (req.body.confirmed !== true || !id(key) || key.length < 32) throw fail(400, 'Vui lòng kiểm tra và xác nhận trước khi đặt lịch.');
  const signature = signatureFor(data);
  const status = req.user ? 'confirmed' : 'pending';
  const booking = collection('appointments');
  function replay(existing) {
    if (existing.signature !== signature) throw fail(409, 'Thông tin đặt lịch đã thay đổi. Vui lòng thử lại.');
    return summary(existing);
  }
  const existing = await booking.findOne({ _id: key });
  if (existing) return res.json(replay(existing));
  try {
    const saved = await client.withSession(session => session.withTransaction(async () => {
      const options = { session };
      const previous = await booking.findOne({ _id: key }, options);
      if (previous) return replay(previous);
      if (!await collection('previews').findOne({ _id: key, signature, expiresAt: { $gt: new Date() } }, options)) {
        throw fail(409, 'Thông tin xác nhận đã thay đổi hoặc hết hạn.');
      }
      // Cùng ghi một bản ghi điều phối để kiểm tra lịch trên dữ liệu cấu hình mới nhất.
      await collection('coordination').updateOne({ _id: 'calendar' }, { $inc: { revision: 1 } }, options);
      const { service, slots } = await openSlots(db, { serviceId, day, staffId }, session);
      const price = bookedPrice(service, data.format);
      if (price !== expectedPrice || service.duration !== expectedDuration) {
        throw fail(409, 'Giá hoặc thời lượng dịch vụ đã thay đổi. Hãy tải lại trang để xem thông tin mới.');
      }
      const slot = slots.find(item => item.time === time);
      if (!slot) throw unavailableSlot();
      const number = await nextAppointmentNumber(db, options);
      const appointment = {
        _id: key, number, signature, day, time, end: time + service.duration * 60000,
        staffId: slot.staffId, staffName: slot.staffName, serviceId, serviceName: service.name,
        price, name, phone, channel, status, ...(data.format ? { format: data.format } : {}), createdAt: new Date()
      };
      await booking.insertOne(appointment, options);
      await collection('slots').insertMany(Array.from({ length: service.duration / 15 }, (_, index) => ({
        appointmentId: key, staffId: slot.staffId, start: time + index * step
      })), options);
      await collection('customers').updateOne({ _id: phone }, {
        $setOnInsert: { name, createdAt: new Date() }, $set: { lastBookedAt: new Date() }
      }, { ...options, upsert: true });
      await collection('events').insertOne({ appointmentId: key, status, actor: req.user?._id || channel, at: new Date() }, options);
      return summary(appointment);
    }));
    res.status(201).json(saved);
  } catch (error) {
    if (error.code !== 11000) throw error;
    const duplicate = await booking.findOne({ _id: key });
    if (duplicate) return res.json(replay(duplicate));
    throw unavailableSlot();
  }
}
app.post('/api/appointments/preview', limiter(20), previewAppointment);
app.post('/api/appointments', limiter(20), bookAppointment);
app.post('/api/admin/appointments/preview', requireUser, manager, previewAppointment);
app.post('/api/admin/appointments', requireUser, manager, bookAppointment);

app.get('/api/staff/appointments', requireUser, async (req, res) => {
  const filter = req.user.role === 'manager' ? {} : { staffId: req.user.staffId, status: { $ne: 'pending' } };
  if (req.query.day) {
    dayStart(req.query.day);
    filter.day = req.query.day;
  } else if (req.query.from || req.query.to) {
    const from = dayStart(req.query.from), to = dayStart(req.query.to);
    if (from > to || to - from > 31 * 86400000) throw fail(400, 'Chọn khoảng tối đa 32 ngày.');
    filter.day = { $gte: req.query.from, $lte: req.query.to };
  }
  if (id(req.query.serviceId)) filter.serviceId = req.query.serviceId;
  if (req.user.role === 'manager' && id(req.query.staffId)) filter.staffId = req.query.staffId;
  if (['pending','confirmed','serving','completed','cancelled'].includes(req.query.status) && (req.query.status !== 'pending' || req.user.role === 'manager')) filter.status = req.query.status;
  const finished = ['completed', 'cancelled'];
  const list = req.query.list;
  if (list === 'active' || list === 'history') {
    const visibleStatuses = list === 'history' ? finished
      : req.user.role === 'manager' ? ['pending', 'confirmed', 'serving'] : ['confirmed', 'serving'];
    filter.status = { $in: typeof filter.status === 'string' ? visibleStatuses.filter(status => status === filter.status) : visibleStatuses };
  }
  const order = list === 'active' || list === 'history' ? 1 : -1;
  res.json(await collection('appointments').find(filter, { projection: { signature: 0, ...(req.user.role !== 'manager' ? { payment: 0 } : {}) } })
    .sort({ time: order, number: 1, _id: 1 }).limit(500).toArray());
});
app.patch('/api/appointments/:id/status', requireUser, async (req, res) => {
  const { status } = req.body;
  const transitions = { confirmed: 'pending', serving: 'confirmed', completed: 'serving', cancelled: { $in: ['pending', 'confirmed'] } };
  if (typeof status !== 'string' || !Object.hasOwn(transitions, status)) throw fail(400, 'Trạng thái không hợp lệ.');
  if (['confirmed', 'cancelled'].includes(status) && req.user.role !== 'manager') throw fail(403, 'Chỉ quản lý được hủy lịch.');
  await client.withSession(session => session.withTransaction(async () => {
    const filter = { _id: req.params.id, status: transitions[status] };
    if (req.user.role !== 'manager') filter.staffId = req.user.staffId;
    const options = { session };
    const previous = await collection('appointments').findOneAndUpdate(filter, { $set: { status } }, { ...options, returnDocument: 'before' });
    if (!previous) throw fail(409, 'Không thể cập nhật lịch hẹn này.');
    if (status === 'cancelled') await collection('slots').deleteMany({ appointmentId: req.params.id }, options);
    await collection('events').insertOne({
      appointmentId: req.params.id, from: previous.status, status,
      actor: req.user._id, at: new Date(), reason: text(req.body.reason, 500)
    }, options);
  }));
  res.json({ ok: true });
});

const settings = ['services', 'staff', 'schedules', 'customers'];
await collection('coordination').updateOne({ _id: 'calendar' }, { $setOnInsert: { revision: 0 } }, { upsert: true });
app.get('/api/manage/:type', requireUser, manager, async (req, res) => {
  if (!settings.includes(req.params.type)) throw fail(404, 'Danh mục không tồn tại.');
  const filter = req.params.type === 'staff' ? { deletedAt: { $exists: false } } : {};
  const records = await collection(req.params.type).find(filter).sort({ _id: 1 }).limit(500).toArray();
  if (req.params.type !== 'schedules' || !records.length) return res.json(records);

  const days = [...new Set(records.map(shift => shift.day))];
  const staffIds = [...new Set(records.map(shift => shift.staffId))];
  const totals = await collection('appointments').aggregate([
    { $match: { status: 'completed', day: { $in: days }, staffId: { $in: staffIds } } },
    { $group: { _id: { staffId: '$staffId', day: '$day' }, count: { $sum: 1 } } }
  ]).toArray();
  const counts = new Map(totals.map(({ _id, count }) => [_id.staffId + ':' + _id.day, count]));
  res.json(records.map(shift => ({ ...shift, completedServices: counts.get(shift.staffId + ':' + shift.day) ?? 0 })));
});
app.put('/api/manage/:type', requireUser, manager, async (req, res) => {
  const { type } = req.params;
  const body = req.body;
  const name = text(body.name);
  let key = body._id || randomUUID();
  let values;
  if (type === 'services') {
    if (!name || !Number.isInteger(body.duration) || body.duration < 15 || body.duration > 480 || body.duration % 15 ||
        !Number.isSafeInteger(body.price) || body.price < 0) throw fail(400, 'Kiểm tra tên, giá và thời lượng theo bước 15 phút.');
    values = { name, description: text(body.description, 1000), duration: body.duration, price: body.price, active: body.active !== false };
    if (body.category && !categoryIds.has(body.category)) throw fail(400, 'Danh mục không hợp lệ.');
    if (body.category) values.category = body.category;
    if (typeof body.image === 'string') {
      if (body.image && !/^https:\/\//i.test(body.image)) throw fail(400, 'Đường dẫn ảnh phải dùng HTTPS.');
      values.image = text(body.image, 1500);
    }
    for (const field of ['priceMax', 'packagePrice', 'sessions', 'bonus']) {
      if (body[field] === undefined) continue;
      if (!Number.isSafeInteger(body[field]) || body[field] < 0 || (field === 'priceMax' && body[field] > 0 && body[field] < body.price)) {
        throw fail(400, 'Kiểm tra khoảng giá và số buổi.');
      }
      values[field] = body[field];
    }
    if (body.tiers !== undefined) {
      if (!Array.isArray(body.tiers) || body.tiers.length > 10 || !body.tiers.every(amount => Number.isSafeInteger(amount) && amount > 0) ||
        (body.tiers.length && body.tiers[0] !== body.price)) throw fail(400, 'Mức giá đầu tiên phải trùng giá dịch vụ. Các mức giá phải là số nguyên dương.');
      values.tiers = body.tiers;
    }
    if (typeof body.offer === 'string') values.offer = text(body.offer, 250);
  } else if (type === 'staff') {
    if (!name) throw fail(400, 'Vui lòng nhập tên nhân viên.');
    values = { name, active: body.active !== false };
    if (body.skills === null) values.skills = null;
    if (Array.isArray(body.skills)) {
      if (!body.skills.every(id)) throw fail(400, 'Danh sách chuyên môn không hợp lệ.');
      values.skills = [...new Set(body.skills)];
    }
    if (Object.hasOwn(body, 'phone')) {
      const phone = phoneNumber(body.phone);
      if (text(body.phone) && !/^0\d{9,10}$/.test(phone)) throw fail(400, 'Số điện thoại nhân viên không hợp lệ.');
      values.phone = phone;
    }
    if (Object.hasOwn(body, 'email')) {
      const email = text(body.email, 254).toLowerCase();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, 'Email nhân viên không hợp lệ.');
      values.email = email;
    }
    if (Object.hasOwn(body, 'position')) values.position = text(body.position);
    if (Object.hasOwn(body, 'experience')) values.experience = text(body.experience, 1500);
    if (Object.hasOwn(body, 'experienceYears')) {
      const years = body.experienceYears;
      if (years !== null && (!Number.isInteger(years) || years < 0 || years > 80)) {
        throw fail(400, 'Số năm kinh nghiệm phải là số nguyên từ 0 đến 80.');
      }
      values.experienceYears = years;
    }
  } else if (type === 'schedules') {
    dayStart(body.day);
    const validMinute = value => Number.isInteger(value) && value >= 0 && value <= 1440 && value % 15 === 0;
    const { staffId, day, from, to, breaks = [] } = body;
    if (!id(staffId) || !validMinute(from) || !validMinute(to) || from >= to || !Array.isArray(breaks) ||
        !breaks.every(pause => pause && validMinute(pause.from) && validMinute(pause.to) &&
          pause.from >= from && pause.to <= to && pause.from < pause.to)) throw fail(400, 'Kiểm tra giờ ca và khoảng nghỉ theo bước 15 phút.');
    key = staffId + '-' + day;
    values = { staffId, day, from, to, breaks: breaks.map(({ from, to }) => ({ from, to })) };
  } else if (type === 'customers') {
    key = phoneNumber(body._id);
    if (!/^0\d{9}$/.test(key) || name.length < 2) throw fail(400, 'Kiểm tra họ tên và số điện thoại.');
    values = { name, note: text(body.note, 500) };
  } else {
    throw fail(404, 'Danh mục không tồn tại.');
  }
  if (!id(key)) throw fail(400, 'Mã bản ghi không hợp lệ.');
  await client.withSession(session => session.withTransaction(async () => {
    const options = { session };
    if (type !== 'customers') await collection('coordination').updateOne({ _id: 'calendar' }, { $inc: { revision: 1 } }, options);
    if (type === 'staff' && await collection('staff').findOne({ _id: key, deletedAt: { $exists: true } }, options)) {
      throw fail(404, 'Nhân viên đã bị xóa.');
    }
    if (type === 'schedules' && !await collection('staff').findOne({ _id: values.staffId, deletedAt: { $exists: false } }, options)) {
      throw fail(400, 'Nhân viên không tồn tại.');
    }
    if (type === 'staff' && (!values.active || Array.isArray(values.skills))) {
      const future = await collection('appointments').find({
        staffId: key, status: { $in: ['pending', 'confirmed', 'serving'] }, end: { $gt: Date.now() }
      }, options).toArray();
      if (future.some(item => !values.active || !values.skills.includes(item.serviceId))) throw fail(409, 'Nhân viên còn lịch không phù hợp với thay đổi này.');
    }
    if (type === 'schedules') {
      const start = dayStart(values.day);
      const future = await collection('appointments').find({
        staffId: values.staffId, day: values.day, status: { $in: ['pending', 'confirmed', 'serving'] }, end: { $gt: Date.now() }
      }, options).toArray();
      if (future.some(item => {
        const from = (item.time - start) / 60000, to = (item.end - start) / 60000;
        return from < values.from || to > values.to || values.breaks.some(pause => from < pause.to && to > pause.from);
      })) throw fail(409, 'Ca mới xung đột với một lịch đang giữ chỗ.');
    }
    await collection(type).updateOne({ _id: key }, { $set: values }, { ...options, upsert: true });
  }));
  res.json({ _id: key, ...values });
});
app.delete('/api/manage/staff/:id', requireUser, manager, async (req, res) => {
  const staffId = req.params.id;
  if (!id(staffId)) throw fail(400, 'Mã nhân viên không hợp lệ.');
  await client.withSession(session => session.withTransaction(async () => {
    const options = { session };
    await collection('coordination').updateOne({ _id: 'calendar' }, { $inc: { revision: 1 } }, options);
    const employee = await collection('staff').findOne({ _id: staffId }, options);
    if (!employee) throw fail(404, 'Không tìm thấy nhân viên.');
    if (employee.deletedAt) return;
    const pending = await collection('appointments').findOne({
      staffId,
      $or: [{ status: 'serving' }, { status: { $in: ['pending', 'confirmed'] }, end: { $gt: Date.now() } }]
    }, options);
    if (pending) throw fail(409, 'Nhân viên còn lịch sắp tới hoặc đang phục vụ. Hãy xử lý những lịch này trước khi xóa.');
    await collection('staff').updateOne({ _id: staffId }, { $set: { active: false, deletedAt: new Date() } }, options);
    await collection('schedules').deleteMany({ staffId }, options);
    const accounts = collection('accounts');
    const staffAccounts = { staffId, role: 'staff' };
    const users = await accounts.find(staffAccounts, { ...options, projection: { _id: 1 } }).toArray();
    await accounts.updateMany(staffAccounts, { $set: { active: false } }, options);
    await collection('sessions').deleteMany({ userId: { $in: users.map(user => user._id) } }, options);
  }));
  res.json({ ok: true });
});
app.get('/api/manage-accounts', requireUser, manager, async (_req, res) => {
  const accounts = await collection('accounts').find({}, {
    projection: { _id: 1, role: 1, staffId: 1, active: 1 }
  }).sort({ role: 1, _id: 1 }).toArray();
  res.json(accounts.map(({ _id, role, staffId, active }) => ({ username: _id, role, staffId, active: active === true })));
});
app.patch('/api/manage-accounts/:username', requireUser, manager, async (req, res) => {
  const { username } = req.params;
  const { active } = req.body;
  if (!id(username) || typeof active !== 'boolean') throw fail(400, 'Tài khoản hoặc trạng thái không hợp lệ.');
  await client.withSession(session => session.withTransaction(async () => {
    const options = { session };
    await collection('coordination').updateOne({ _id: 'calendar' }, { $inc: { revision: 1 } }, options);
    const accounts = collection('accounts');
    const user = await accounts.findOne({ _id: username, role: 'staff' }, options);
    if (!user) throw fail(404, 'Không tìm thấy tài khoản nhân viên.');
    if (active && !await collection('staff').findOne({ _id: user.staffId, deletedAt: { $exists: false } }, options)) {
      throw fail(409, 'Không thể mở lại tài khoản của nhân viên đã bị xóa.');
    }
    await accounts.updateOne({ _id: username }, { $set: { active } }, options);
    if (!active) await collection('sessions').deleteMany({ userId: username }, options);
  }));
  res.json({ username, active });
});
app.post('/api/manage-accounts', requireUser, manager, async (req, res) => {
  const username = text(req.body.username, 40).toLowerCase();
  const staffId = req.body.staffId;
  if (!id(username) || !id(staffId)) throw fail(400, 'Kiểm tra tên tài khoản và nhân viên.');
  const passwordHash = hashPassword(req.body.password);
  await client.withSession(session => session.withTransaction(async () => {
    const options = { session };
    await collection('coordination').updateOne({ _id: 'calendar' }, { $inc: { revision: 1 } }, options);
    if (!await collection('staff').findOne({ _id: staffId, deletedAt: { $exists: false } }, options)) {
      throw fail(400, 'Kiểm tra tên tài khoản và nhân viên.');
    }
    await collection('accounts').insertOne({ _id: username, staffId, role: 'staff', active: true, passwordHash }, options);
  }));
  res.status(201).json({ username, staffId });
});
app.get('/api/stats', requireUser, manager, async (req, res) => {
  const from = dayStart(req.query.from);
  const to = dayStart(req.query.to);
  if (to < from) throw fail(400, 'Khoảng ngày không hợp lệ.');
  res.json(await collection('appointments').aggregate([
    { $match: { time: { $gte: from, $lt: to + 86400000 } } },
    { $group: { _id: { status: '$status', service: '$serviceName' }, count: { $sum: 1 } } }
  ]).toArray());
});
app.get('/api/manage-knowledge', requireUser, manager, async (req, res) => res.json(
  await collection('knowledge').find({ documentId: { $exists: false } }, { projection: { embedding: 0, text: 0 } }).sort({ title: 1 }).toArray()
));
app.get('/api/knowledge-documents', requireUser, manager, async (_req, res) => {
  const documents = await collection('knowledgeDocuments').find().sort({ updatedAt: -1 }).limit(100).toArray();
  const indexes = await collection('knowledge').listSearchIndexes('spa_knowledge').toArray().catch(() => []);
  res.json({ documents, index: indexes[0]?.status || 'Chưa xác minh' });
});
app.put('/api/knowledge-documents', requireUser, manager, limiter(6), async (req, res) => {
  res.json(await saveKnowledge(client, db, req.body._id || randomUUID(), req.body));
});
app.delete('/api/knowledge-documents/:id', requireUser, manager, async (req, res) => {
  await client.withSession(session => session.withTransaction(async () => {
    const deleted = await collection('knowledgeDocuments').deleteOne({ _id: req.params.id }, { session });
    if (!deleted.deletedCount) throw fail(404, 'Không tìm thấy tài liệu.');
    await collection('knowledge').deleteMany({ documentId: req.params.id }, { session });
  }));
  res.json({ ok: true });
});
app.patch('/api/manage-knowledge/:id', requireUser, manager, async (req, res) => {
  if (typeof req.body.active !== 'boolean') throw fail(400, 'Trạng thái tài liệu không hợp lệ.');
  const result = await collection('knowledge').updateOne({ _id: req.params.id, documentId: { $exists: false } }, { $set: { active: req.body.active } });
  if (!result.matchedCount) throw fail(404, 'Không tìm thấy tài liệu.');
  res.json({ ok: true });
});

registerOperations(app, { client, db, requireUser, manager, limiter });

const dist = fileURLToPath(new URL('../../../dist/', import.meta.url));
app.use(express.static(dist));
app.get('/bang-gia', (_req, res) => res.redirect(302, '/dich-vu'));
app.get(['/admin', '/dat-lich', '/lich-su', '/lien-he', '/gioi-thieu', '/gioi-thieu/chi-tiet', '/dich-vu', '/dich-vu/:id'], (_req, res) => res.sendFile('index.html', { root: dist }));
app.use((req, res) => res.status(404).json({ error: 'Không tìm thấy trang.' }));
app.use((error, req, res, next) => {
  if (error.code === 11000) return res.status(409).json({ error: 'Dữ liệu đã tồn tại.' });
  const status = error.status || 500;
  if (status >= 500) console.error(req.method, req.path, error.name);
  res.status(status).json({ error: status === 500 ? 'Máy chủ gặp lỗi. Vui lòng thử lại.' : error.message, ...(error.reason ? { reason: error.reason } : {}) });
});
app.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => console.log('Máy chủ spa đã sẵn sàng.'));

