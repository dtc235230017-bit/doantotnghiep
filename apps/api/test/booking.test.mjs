import test from 'node:test';
import assert from 'node:assert/strict';
import { dayStart, openSlots, phoneNumber, step } from '../src/data.mjs';

test('đổi ngày Việt Nam sang thời điểm UTC và từ chối ngày sai', () => {
  assert.equal(new Date(dayStart('2099-11-28')).toISOString(), '2099-11-27T17:00:00.000Z');
  assert.throws(() => dayStart('2099-02-29'), { status: 400 });
  assert.throws(() => dayStart(['2099-11-28']), { status: 400 });
  assert.equal(phoneNumber('+84 912 345 678'), '0912345678');
});

test('tra lịch loại bỏ khoảng nghỉ và lịch chồng lấn, giữ lịch liền kề', async () => {
  const day = '2099-11-28';
  const start = dayStart(day) + 9 * 3600000;
  const rows = {
    services: { _id: 'facial', duration: 30, price: 150000, active: true },
    staff: [{ _id: 'staff-1', name: 'An' }],
    schedules: [{ staffId: 'staff-1', from: 540, to: 690, breaks: [{ from: 600, to: 615 }] }],
    slots: [{ staffId: 'staff-1', start }]
  };
  const db = { collection: name => ({
    findOne: async () => rows[name],
    find: query => {
      if (name === 'staff') assert.deepEqual(query, { active: true, $or: [{ skills: null }, { skills: 'facial' }] });
      return { toArray: async () => rows[name] };
    }
  }) };
  const { slots } = await openSlots(db, { day, serviceId: 'facial' });
  assert.deepEqual(slots.map(slot => (slot.time - start) / step), [1, 2, 5, 6, 7, 8]);
  assert.ok(slots.every(slot => slot.staffName === 'An'));
});

test('dịch vụ chưa công bố không có giờ đặt', async () => {
  const db = { collection: () => ({ findOne: async () => null }) };
  await assert.rejects(openSlots(db, { day: '2099-11-28', serviceId: 'hidden' }), { status: 404 });
});

