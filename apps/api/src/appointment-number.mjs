export async function nextAppointmentNumber(db, options) {
  const counter = await db.collection('coordination').findOneAndUpdate(
    { _id: 'appointment-number' }, { $inc: { value: 1 } },
    { ...options, upsert: true, returnDocument: 'after' }
  );
  return counter.value;
}

export async function initializeAppointmentNumbers(client, db) {
  const appointments = db.collection('appointments');
  const coordination = db.collection('coordination');
  await appointments.createIndex({ number: 1 }, { unique: true, partialFilterExpression: { number: { $type: 'number' } } });
  await coordination.updateOne({ _id: 'appointment-number' }, { $setOnInsert: { value: 0 } }, { upsert: true });
  let more;
  do {
    more = await client.withSession(session => session.withTransaction(async () => {
      const options = { session };
      const rows = await appointments.find({ number: { $exists: false } }, { ...options, projection: { _id: 1 } })
        .sort({ createdAt: 1, _id: 1 }).limit(100).toArray();
      if (!rows.length) return false;
      const last = await coordination.findOneAndUpdate({ _id: 'appointment-number' }, { $inc: { value: rows.length } },
        { ...options, returnDocument: 'after' });
      await appointments.bulkWrite(rows.map(({ _id }, index) => ({
        updateOne: { filter: { _id }, update: { $set: { number: last.value - rows.length + index + 1 } } }
      })), options);
      return rows.length === 100;
    }));
  } while (more);
}
