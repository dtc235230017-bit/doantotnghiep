import { MongoClient } from 'mongodb';
import { publicGroupId } from './catalogue.mjs';

export async function connect() {
  if (!process.env.MONGODB_URI) throw new Error('Chưa cấu hình MONGODB_URI.');
  const client = await MongoClient.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  return { client, db: client.db(process.env.MONGODB_DB || 'spa_booking') };
}

export const fail = (status, message) => Object.assign(new Error(message), { status });
export const text = (value, max = 120) => typeof value === 'string' ? value.trim().slice(0, max) : '';
export const phoneNumber = value => text(value, 40).replace(/[ .()-]/g, '').replace(/^\+84/, '0');
export const id = value => typeof value === 'string' && /^[a-z0-9-]{1,80}$/i.test(value);
export const step = 15 * 60_000;

export function dayStart(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) throw fail(400, 'Ngày không hợp lệ.');
  const midnight = Date.parse(value + 'T00:00:00+07:00');
  if (!Number.isFinite(midnight) || new Date(midnight + 7 * 3600000).toISOString().slice(0, 10) !== value) {
    throw fail(400, 'Ngày không hợp lệ.');
  }
  return midnight;
}

export async function openSlots(db, { serviceId, day, staffId, excludeAppointment }, session) {
  if (!id(serviceId) || (staffId && !id(staffId))) throw fail(400, 'Dịch vụ hoặc nhân viên không hợp lệ.');
  const start = dayStart(day);
  const options = { session };
  const service = await db.collection('services').findOne({ _id: serviceId, active: true }, options);
  if (!service) throw fail(404, 'Dịch vụ hiện không khả dụng.');
  const group = publicGroupId(service);
  if (group && await db.collection('serviceGroups').findOne({ _id: group, active: false }, options)) {
    throw fail(404, 'Dịch vụ hiện không khả dụng.');
  }
  if (!Number.isInteger(service.duration) || service.duration < 15 || service.duration % 15) throw fail(409, 'Spa chưa thiết lập thời lượng dịch vụ.');
  const hours = await db.collection('spa').findOne({ _id: 'profile' }, options);
  const staff = await db.collection('staff').find({
    active: true, $or: [{ skills: null }, { skills: serviceId }], ...(staffId ? { _id: staffId } : {})
  }, options).toArray();
  const staffIds = staff.map(person => person._id);
  const schedules = await db.collection('schedules').find({ day, staffId: { $in: staffIds } }, options).toArray();
  const busy = await db.collection('slots').find({
    staffId: { $in: staffIds }, ...(excludeAppointment ? { appointmentId: { $ne: excludeAppointment } } : {}), start: { $gte: start, $lt: start + 24 * 3600000 }
  }, options).toArray();
  const occupied = new Set(busy.map(slot => slot.staffId + ':' + slot.start));
  const slots = [];
  const times = new Map();
  const now = Date.now();
  const names = new Map(staff.map(person => [person._id, person.name]));
  for (const schedule of schedules) {
    for (let minute = Math.max(schedule.from, hours?.open ?? 0); minute + service.duration <= Math.min(schedule.to, hours?.close ?? 1440); minute += 15) {
      const end = minute + service.duration;
      const time = start + minute * 60000;
      if (time <= now) continue;
      if (!times.has(time)) times.set(time, false);
      if ((schedule.breaks || []).some(pause => minute < pause.to && end > pause.from)) continue;
      const cells = Array.from({ length: service.duration / 15 }, (_, index) => time + index * step);
      if (!cells.some(cell => occupied.has(schedule.staffId + ':' + cell))) {
        times.set(time, true);
        slots.push({ staffId: schedule.staffId, staffName: names.get(schedule.staffId), time });
      }
    }
  }
  return {
    service, slots: slots.sort((a, b) => a.time - b.time),
    times: [...times].sort(([a], [b]) => a - b).map(([time, available]) => ({ time, available }))
  };
}

