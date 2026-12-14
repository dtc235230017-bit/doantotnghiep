import { randomUUID } from 'node:crypto';
import { readSpaProfile } from './spa-profile.mjs';
import { registerHistorySms } from './history-sms.mjs';
import { dayStart, fail, id, openSlots, phoneNumber, step, text } from './data.mjs';

export function registerOperations(app, { client, db, requireUser, manager, limiter }) {
  const appointments = db.collection('appointments');
  const reviews = db.collection('reviews');
  const spa = db.collection('spa');
  const historyDemo = process.env.SPA_HISTORY_DEMO === 'true';

  async function demoCustomerPhone(rawPhone) {
    if (!historyDemo) throw fail(404, 'Không tìm thấy trang.');
    const phone = phoneNumber(rawPhone);
    if (!/^0\d{9}$/.test(phone)) throw fail(400, 'Nhập số điện thoại hợp lệ.');
    const customer = await db.collection('customers').findOne({ _id: phone, demo: true }, { projection: { _id: 1 } });
    return customer?._id;
  }
  const transaction = operation => client.withSession(session => session.withTransaction(() => operation({ session })));

  async function owned(body) {
    const phone = phoneNumber(body.phone);
    if (!/^0\d{9}$/.test(phone) || !/^[a-f0-9-]{36}$/i.test(body.code)) throw fail(400, 'Nhập số điện thoại và mã hẹn.');
    const item = await appointments.findOne({ _id: body.code, phone });
    if (!item) throw fail(404, 'Không xác minh được lịch hẹn.');
    return item;
  }

  async function historyRecord({ _id, number, name, phone, serviceId, serviceName, day, time, end, price, status, payment }) {
    const [review, service] = await Promise.all([
      reviews.findOne({ _id }, { projection: { _id: 1 } }),
      db.collection('services').findOne({ _id: serviceId }, { projection: { image: 1, category: 1 } })
    ]);
    return { code: _id, number, name, maskedPhone: phone.slice(0, 3) + '****' + phone.slice(-3),
      serviceName, day, time, end, price, status, paid: Boolean(payment),
      image: service?.image, category: service?.category, reviewed: Boolean(review) };
  }
  app.post('/api/history', limiter(12), async (req, res) => {
    res.json(await historyRecord(await owned(req.body)));
  });
  app.post('/api/history/verified', limiter(15), async (req, res) => {
    const phone = phoneNumber(req.body.phone);
    const { codes } = req.body;
    if (!/^0\d{9}$/.test(phone) || !Array.isArray(codes) || !codes.length || codes.length > 20 ||
      !codes.every(code => typeof code === 'string' && /^[a-f0-9-]{36}$/i.test(code))) {
      throw fail(400, 'Thông tin xác minh lịch hẹn không hợp lệ.');
    }
    const rows = await appointments.find({ phone, _id: { $in: codes } }).sort({ time: -1, _id: 1 }).toArray();
    res.json(await Promise.all(rows.map(historyRecord)));
  });
  app.post('/api/history/lookup', limiter(10), async (req, res) => {
    if (historyDemo) throw fail(404);
    res.set('Cache-Control', 'no-store');
    const { phone: rawPhone, number } = req.body || {};
    const phone = phoneNumber(rawPhone);
    const byNumber = number !== undefined;
    if (byNumber ? !Number.isSafeInteger(number) || number < 1 : !/^0\d{9}$/.test(phone)) {
      throw fail(400, 'Nhập số điện thoại hoặc mã lịch hẹn hợp lệ.');
    }
    const rows = await appointments.find(
      { demo: { $ne: true }, ...(byNumber ? { number } : { phone }) },
      { projection: { _id: 0, number: 1, phone: 1, serviceName: 1, day: 1, time: 1, end: 1, price: 1, status: 1 } }
    ).sort({ time: -1 }).limit(byNumber ? 1 : 50).toArray();
    res.json(rows.map(({ phone: customerPhone, ...row }) => ({
      ...row, code: String(row.number ?? row.time), maskedPhone: '*******' + customerPhone.slice(-3)
    })));
  });

  app.get('/api/history/demo', (_req, res) => res.json({ enabled: historyDemo }));
  app.post('/api/history/demo', limiter(15), async (req, res) => {
    if (!historyDemo) throw fail(404, 'Không tìm thấy trang.');
    const { phone: rawPhone, number } = req.body || {};
    if (number !== undefined && (!Number.isSafeInteger(number) || number < 1)) {
      throw fail(400, 'Mã lịch mẫu không hợp lệ.');
    }
    const phone = number === undefined ? await demoCustomerPhone(rawPhone) : null;
    const query = number !== undefined ? { number } : phone ? { phone } : null;
    const rows = query ? await appointments.find({ ...query, demo: true }).sort({ time: -1 }).limit(100).toArray() : [];
    res.json(await Promise.all(rows.map(async row => ({ ...await historyRecord(row), code: String(row.number) }))));
  });

  async function saveReview(item, body, demo = false) {
    const { rating } = body;
    const comment = text(body.comment, 1000);
    if (item.status !== 'completed') throw fail(409, 'Chỉ đánh giá sau khi lịch đã hoàn thành.');
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !comment) throw fail(400, 'Vui lòng chọn sao và nhập nhận xét.');
    await reviews.insertOne({ _id: item._id, serviceName: item.serviceName, rating, comment, createdAt: new Date(), ...(demo ? { demo: true } : {}) });
  }

  app.post('/api/reviews', limiter(10), async (req, res) => {
    await saveReview(await owned(req.body), req.body);
    res.status(201).json({ ok: true });
  });
  app.post('/api/history/demo/reviews', limiter(10), async (req, res) => {
    if (!historyDemo) throw fail(404, 'Không tìm thấy trang.');
    const phone = req.body.phone ? await demoCustomerPhone(req.body.phone) : null;
    const number = Number(req.body.code);
    if (!Number.isSafeInteger(number) || number < 1) throw fail(400, 'Mã lịch mẫu không hợp lệ.');
    const item = (!req.body.phone || phone) && await appointments.findOne({
      number, demo: true, ...(phone ? { phone } : {})
    });
    if (!item) throw fail(404, 'Không tìm thấy lịch hẹn mẫu.');
    await saveReview(item, req.body, true);
    res.status(201).json({ ok: true });
  });
  registerHistorySms(app, { db, limiter, historyRecord, saveReview, demo: historyDemo });
  app.get('/api/reviews', async (_req, res) => {
    res.json(await reviews.find({ demo: { $ne: true } }, { projection: { _id: 0, serviceName: 1, rating: 1, comment: 1 } }).sort({ createdAt: -1 }).limit(6).toArray());
  });
  app.get('/api/staff/schedules', requireUser, async (req, res) => {
    const { from, to } = req.query;
    if (dayStart(to) < dayStart(from)) throw fail(400, 'Khoảng ngày không hợp lệ.');
    const filter = { day: { $gte: from, $lte: to } };
    if (req.user.role !== 'manager') filter.staffId = req.user.staffId;
    res.json(await db.collection('schedules').find(filter).sort({ day: 1, from: 1 }).limit(500).toArray());
  });
  app.get('/api/manage-customers/:phone/history', requireUser, manager, async (req, res) => {
    const phone = phoneNumber(req.params.phone);
    if (!/^0\d{9}$/.test(phone)) throw fail(400, 'Số điện thoại không hợp lệ.');
    res.json(await appointments.find({ phone }, { projection: { serviceName: 1, day: 1, time: 1, status: 1, price: 1 } }).sort({ time: -1 }).limit(200).toArray());
  });

  app.patch('/api/appointments/:id/assignment', requireUser, manager, async (req, res) => {
    const { id: key } = req.params;
    const { staffId, day, time } = req.body;
    if (!id(key) || !id(staffId) || !Number.isSafeInteger(time)) throw fail(400, 'Thông tin phân công không hợp lệ.');
    dayStart(day);
    await transaction(async options => {
      await db.collection('coordination').updateOne({ _id: 'calendar' }, { $inc: { revision: 1 } }, options);
      const current = await appointments.findOne({ _id: key, status: { $in: ['pending', 'confirmed'] } }, options);
      if (!current) throw fail(409, 'Không thể phân công lại lịch này.');
      const { service, slots } = await openSlots(db, { serviceId: current.serviceId, day, staffId, excludeAppointment: key }, options.session);
      const slot = slots.find(entry => entry.time === time);
      if (!slot) throw fail(409, 'Nhân viên không có giờ phù hợp.');
      const cells = db.collection('slots');
      await cells.deleteMany({ appointmentId: key }, options);
      await cells.insertMany(Array.from({ length: service.duration / 15 }, (_, index) => ({ appointmentId: key, staffId, start: time + index * step })), options);
      await appointments.updateOne({ _id: key }, { $set: { staffId, staffName: slot.staffName, day, time, end: time + service.duration * 60000, status: 'confirmed' } }, options);
      await db.collection('events').insertOne({ appointmentId: key, from: current.status, status: 'confirmed', actor: req.user._id, at: new Date() }, options);
    });
    res.json({ ok: true });
  });

  app.post('/api/appointments/:id/payment', requireUser, manager, async (req, res) => {
    const { amount } = req.body;
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1e9) throw fail(400, 'Số tiền thực thu không hợp lệ.');
    const _id = req.params.id;
    const result = await appointments.updateOne({ _id, status: 'completed', payment: { $exists: false } },
      { $set: { payment: { amount, at: new Date(), by: req.user._id } } });
    if (!result.modifiedCount && !await appointments.findOne({ _id, status: 'completed', 'payment.amount': amount })) {
      throw fail(409, 'Lịch chưa hoàn thành hoặc đã ghi nhận một khoản khác.');
    }
    res.json({ ok: true });
  });

  const contactMessages = db.collection('contact_messages');
  app.post('/api/contact-messages', limiter(5), async (req, res) => {
    const { name: rawName, phone: rawPhone, message: rawMessage } = req.body || {};
    const name = text(rawName, 121);
    const phone = phoneNumber(rawPhone);
    const message = text(rawMessage, 1501);
    if (name.length < 2 || name.length > 120 || !/^0\d{9}$/.test(phone) ||
        message.length < 5 || message.length > 1500) {
      throw fail(400, 'Kiểm tra họ tên, số điện thoại và nội dung lời nhắn.');
    }
    await contactMessages.insertOne({ name, phone, message, createdAt: new Date() });
    res.status(201).json({ ok: true });
  });
  app.get('/api/contact-messages', requireUser, manager, async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await contactMessages.find().sort({ _id: -1 }).limit(50).toArray());
  });

  app.get('/api/spa', async (_req, res) => res.json(await readSpaProfile(db) || {}));
  app.put('/api/spa', requireUser, manager, async (req, res) => {
    const b = req.body;
    const { open, close } = b;
    const fields = Object.fromEntries(['name', 'address', 'phone', 'intro', 'image', 'logo'].map(name => [name, text(b[name], 1500)]));
    for (const name of ['philosophy', 'valuesText']) {
      if (typeof b[name] === 'string') fields[name] = text(b[name], 1500);
    }
    const mapLocation = text(b.mapLocation, 250);
    const phone = phoneNumber(fields.phone);
    const hasHours = open !== null || close !== null;
    if (!fields.name || !fields.address || !/^0\d{9,10}$/.test(phone) ||
      (hasHours && (!Number.isInteger(open) || !Number.isInteger(close) || open < 0 || close > 1440 || open >= close)) ||
      [fields.image, fields.logo].some(url => url && !/^https:\/\//i.test(url))) {
      throw fail(400, 'Kiểm tra tên Spa, địa chỉ, hotline, giờ hoạt động và đường dẫn ảnh HTTPS.');
    }
    await transaction(async options => {
      await db.collection('coordination').updateOne({ _id: 'calendar' }, { $inc: { revision: 1 } }, options);
      await spa.updateOne({ _id: 'profile' }, { $set: { ...fields, phone, open, close, ...(typeof b.mapLocation === 'string' ? { mapLocation } : {}) } }, { ...options, upsert: true });
    });
    res.json({ ok: true });
  });

  app.get('/api/stats/overview', requireUser, manager, async (req, res) => {
    const from = dayStart(req.query.from), until = dayStart(req.query.to) + 86400000;
    if (from >= until) throw fail(400, 'Khoảng ngày không hợp lệ.');
    const range = { $gte: new Date(from), $lt: new Date(until) };
    const [customers, staff, services, daily, sources, popular, payments] = await Promise.all([
      db.collection('customers').countDocuments(), db.collection('staff').countDocuments({ active: true }),
      db.collection('services').countDocuments({ active: true }),
      appointments.aggregate([{ $match: { time: { $gte: from, $lt: until } } }, { $group: { _id: '$day', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]).toArray(),
      appointments.aggregate([{ $match: { time: { $gte: from, $lt: until } } }, { $group: { _id: '$channel', count: { $sum: 1 } } }]).toArray(),
      appointments.aggregate([{ $match: { time: { $gte: from, $lt: until }, status: { $ne: 'cancelled' } } }, { $group: { _id: '$serviceName', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 8 }]).toArray(),
      appointments.aggregate([{ $match: { 'payment.at': range } }, { $group: { _id: { $dateToString: { date: '$payment.at', format: '%Y-%m-%d', timezone: 'Asia/Ho_Chi_Minh' } }, revenue: { $sum: '$payment.amount' } } }, { $sort: { _id: 1 } }]).toArray(),
    ]);
    res.json({ customers, staff, services, daily, sources, popular, payments, revenue: payments.reduce((sum, row) => sum + row.revenue, 0) });
  });
}
