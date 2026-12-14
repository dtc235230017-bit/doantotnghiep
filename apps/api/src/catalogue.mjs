import base from '@lananh/catalog/price-list.json' with { type: 'json' };

const defaults = [
  { id: 'goi-dau', label: 'Gội đầu', description: 'Chăm sóc tóc, da đầu và thư giãn.', image: '/spa/goi-dau.jpg' },
  { id: 'cham-soc-da', label: 'Chăm sóc da', description: 'Làm sạch và nuôi dưỡng làn da.', image: '/spa/cham-soc-da.jpg' },
  { id: 'peel-da', label: 'Peel da', description: 'Chăm sóc và cải thiện bề mặt da.', image: '/spa/peel-da.jpg' },
  { id: 'lieu-trinh-da', label: 'Liệu trình da', description: 'Chăm sóc da theo từng liệu trình phù hợp.', image: '/spa/home-renewal.webp' },
  { id: 'triet-long', label: 'Triệt lông', description: 'Chăm sóc da theo từng vùng cơ thể.', image: '/spa/triet-long.jpg' }
];

const defaultGroupOf = new Map(base.flatMap(group => group.items.map(item => [item._id, group.id])));
export function publicGroupId(service) {
  const category = service.category || defaultGroupOf.get(service._id);
  return category === 'combo-goi-dau' ? 'goi-dau' : category;
}

export async function initializeServiceGroups(db) {
  const collection = db.collection('serviceGroups');
  await collection.bulkWrite(defaults.map(({ id, ...group }, index) => ({
    updateOne: {
      filter: { _id: id },
      update: { $setOnInsert: { ...group, order: index + 1, active: true } },
      upsert: true
    }
  })));
}

export async function serviceGroups(db, includeInactive = false) {
  const saved = await db.collection('serviceGroups').find().toArray();
  return defaults.map((group, index) => {
    const { _id, ...override } = saved.find(item => item._id === group.id) || {};
    return { active: true, order: index + 1, ...group, ...override };
  }).filter(group => includeInactive || group.active).sort((a, b) => a.order - b.order);
}

export const categoryIds = new Set(base.map(group => group.id));

export async function catalogue(db) {
  const [records, groupsMeta] = await Promise.all([db.collection('services').find().toArray(), serviceGroups(db)]);
  const visible = new Set(groupsMeta.map(group => group.id));
  const byId = new Map(records.map(record => [record._id, record]));
  const groups = base.map(group => ({ ...group, items: [] }));
  const known = new Set();
  for (const group of base) {
    for (const item of group.items) {
      known.add(item._id);
      const record = byId.get(item._id);
      if (record?.active !== true) continue;
      const destination = groups.find(entry => entry.id === (record?.category || group.id));
      (destination || groups.find(entry => entry.id === group.id)).items.push({ ...item, ...record, bookable: record?.active === true });
    }
  }
  for (const record of records) {
    if (known.has(record._id) || !record.active) continue;
    const group = groups.find(entry => entry.id === record.category);
    if (group) group.items.push({ ...record, bookable: true });
  }
  return groups.filter(group => visible.has(group.id === 'combo-goi-dau' ? 'goi-dau' : group.id));
}
