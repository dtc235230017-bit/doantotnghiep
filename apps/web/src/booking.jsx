import React, { useEffect, useState } from 'react';
import { api, clock, today, money, fields } from './api.js';
import catalog from '@lananh/catalog/price-list.json';

const catalogIds = new Set(catalog.flatMap(group => group.items.map(item => item._id)));
const cost = item => item.tiers ? item.tiers.map(money).join(' / ') : item.priceMax ? money(item.price) + ' – ' + money(item.priceMax) : money(item.price);

function catalogRows(group, services) {
  return group.items.flatMap(item => {
    const service = services.find(entry => entry._id === item._id);
    return service ? [{ ...item, ...service }] : [];
  });
}

export function Booking({ services, serviceId, setServiceId, channel = 'web', onSaved }) {
  const [day, setDay] = useState(today);
  const [slots, setSlots] = useState(null);
  const [slot, setSlot] = useState(null);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(null);
  const service = services.find(item => item._id === serviceId);
  const bookingPath = channel === 'admin' ? '/admin/appointments' : '/appointments';
  const groupedServices = catalog.map(group => ({ ...group, items: catalogRows(group, services) }));
  const otherServices = services.filter(item => !catalogIds.has(item._id));

  function reset() {
    setSlot(null);
    setSlots(null);
    setSaved(null);
    setError('');
    setAttempt(null);
  }
  async function search(event) {
    event.preventDefault();
    reset();
    setLoading(true);
    try {
      const query = new URLSearchParams({ serviceId, day, ...(channel === 'chat' ? { format: 'times' } : {}) });
      const available = await api('/availability?' + query);
      setSlots(channel === 'chat' ? available.filter(item => item.available) : available);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  async function preview(event) {
    event.preventDefault();
    const data = { ...fields(event.currentTarget), serviceId, day, time: slot.time, ...(slot.staffId ? { staffId: slot.staffId } : {}), channel, expectedPrice: service.price, expectedDuration: service.duration };
    setLoading(true);
    setError('');
    try {
      const quote = await api(bookingPath + '/preview', 'POST', data);
      setAttempt({ data, key: quote.key });
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  async function book(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try { const result = await api(bookingPath, 'POST', { ...attempt.data, key: attempt.key, confirmed: true }); setSaved(result); onSaved?.(); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  useEffect(reset, [serviceId]);
  const serviceSelect = <select required value={serviceId} disabled={loading} onChange={event => {
    reset();
    setServiceId(event.target.value);
  }}>
    <option value="">Chọn dịch vụ</option>
    {groupedServices.filter(group => group.items.length).map(group => <optgroup key={group.id} label={group.label}>
      {group.items.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}
    </optgroup>)}
    {otherServices.length > 0 && <optgroup label="Dịch vụ khác">
      {otherServices.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}
    </optgroup>}
  </select>;
  const dateInput = <input required type="date" min={today()} value={day} disabled={loading} onChange={event => {
    reset();
    setDay(event.target.value);
  }} />;
  const isSelected = item => slot?.staffId === item.staffId && slot?.time === item.time;
  function chooseSlot(item) {
    setSlot(item);
    setAttempt(null);
    setError('');
  }
  const contactFields = <>
    <label>Họ và tên<input required name="name" autoComplete="name" minLength={2} maxLength={120} /></label>
    <label>Số điện thoại<input required name="phone" type="tel" autoComplete="tel" maxLength={25} /></label>
  </>;
  const confirmation = attempt && !saved && <form className="details" onSubmit={book}>
    <strong>Kiểm tra trước khi xác nhận</strong>
    <div>{attempt.data.name} · {attempt.data.phone}</div>
    <div>{service?.name} · {day.split('-').reverse().join('/')} · {clock(slot.time)} · {service?.duration} phút · {service && cost(service)}</div>
    <div className="actions">
      <button type="button" className="secondary" disabled={loading} onClick={() => setAttempt(null)}>Chỉnh sửa</button>
      <button disabled={loading}>Xác nhận đặt lịch</button>
    </div>
  </form>;
  const receipt = saved && <div className="notice" role="status">
    <strong>{saved.status === 'pending' ? 'Đã tiếp nhận lịch hẹn · Chờ Spa xác nhận' : 'Đã xác nhận lịch hẹn'}</strong>
    <div>{saved.serviceName} · {day.split('-').reverse().join('/')} lúc {clock(saved.time)} · {saved.staffName}</div>
    <div>Mã hẹn <strong>{saved.number ?? '—'}</strong></div>
  </div>;
  const feedback = error && <p className="error" role="alert">{error}</p>;

  return <div className="booking">
    <form className="form-row" onSubmit={search}>
      <label>Dịch vụ{serviceSelect}</label>
      <label>Ngày hẹn{dateInput}</label>
      <button disabled={loading || !serviceId}>Tra lịch</button>
    </form>
    {slots && !saved && <div className="slots">
      {slots.length ? slots.map(item => <button type="button" key={item.staffId + item.time}
        aria-pressed={slot?.staffId === item.staffId && slot?.time === item.time}
        className="slot" disabled={loading} onClick={() => { setSlot(item); setAttempt(null); setError(''); }}>
        {clock(item.time)} <span>{item.staffName}</span>
      </button>) : <p>Ngày này chưa có giờ trống.</p>}
    </div>}
    {slot && !saved && <form className="details" onSubmit={preview} hidden={Boolean(attempt)}>
      <strong>{service?.name} · {clock(slot.time)}{slot.staffName ? ' · ' + slot.staffName : ''}</strong>
      <span>{service?.duration} phút · {service && cost(service)}{service?.packagePrice ? ' / buổi lẻ' : ''}</span>
      {service?.offer && <span>{service.offer}</span>}
      {service?.packagePrice && <span>Liệu trình {money(service.packagePrice)} / 10 buổi, tặng 5 buổi. Lịch này dành cho một buổi.</span>}
      {(service?.priceMax || service?.tiers) && <span>Spa xác nhận mức giá cụ thể khi tư vấn.</span>}
      <div className="form-row">{contactFields}</div>
      <button disabled={loading}>Kiểm tra thông tin</button>
    </form>}
    {confirmation}
    {receipt}
    {feedback}
  </div>;
}

