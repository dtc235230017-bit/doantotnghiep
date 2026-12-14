export function readSpaProfile(db) {
  return db.collection('spa').findOne({ _id: 'profile' });
}

const timeLabel = minute => String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');

export function spaContact(profile = {}) {
  const { name = 'Lan Anh Spa', address, phone, open, close } = profile || {};
  return {
    name, address, hotline: phone,
    hours: Number.isInteger(open) && Number.isInteger(close) ? timeLabel(open) + '–' + timeLabel(close) : undefined
  };
}

export function contactReply(contact) {
  const details = [
    contact.address && 'Địa chỉ: ' + contact.address,
    contact.hotline && 'Hotline: ' + contact.hotline,
    contact.hours && 'Giờ hoạt động: ' + contact.hours
  ].filter(Boolean);
  return details.length ? details.join('\n') : 'Spa chưa công bố thông tin liên hệ.';
}
