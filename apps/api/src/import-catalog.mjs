import groups from '@lananh/catalog/price-list.json' with { type: 'json' };
import { connect } from './data.mjs';

const { client, db } = await connect();
try {
  const demo = process.argv.includes('--demo');
  const services = db.collection('services');
  const defaultMinutes = {
    'combo-goi-dau': 30,
    'peel-da': 60,
    'lieu-trinh-da': 60,
    'triet-long': 45
  };
  for (const group of groups) {
    for (const { _id, duration, ...item } of group.items) {
      const minutes = duration ?? defaultMinutes[group.id];
      await services.updateOne({ _id }, {
        $set: {
          name: item.name, price: item.price,
          ...Object.fromEntries(['priceMax', 'tiers', 'packagePrice', 'offer'].filter(key => item[key] !== undefined).map(key => [key, item[key]]))
        },
        $setOnInsert: { active: true, duration: minutes, description: '' }
      }, { upsert: true });
    }
  }
  if (demo) {
    for (const [staffId, name] of [['linh','Linh'], ['an','An']]) {
      await db.collection('staff').updateOne({ _id: staffId }, { $set: { name, active: true } }, { upsert: true });
      for (let offset = 0; offset < 14; offset++) {
        const day = new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
        await db.collection('schedules').updateOne({ _id: staffId + '-' + day }, {
          $setOnInsert: { staffId, day, from: 540, to: 1140, breaks: [{ from: 720, to: 780 }] }
        }, { upsert: true });
      }
    }
    await services.updateMany({ _id: { $in: ['cham-soc-co-ban', 'duong-am', 'thu-gian-mat'] } }, { $set: { active: false } });
  }
  console.log('Đã đồng bộ các dịch vụ đặt được từ bảng giá Lan Anh Spa.');
} finally {
  await client.close();
}

