import React, { useEffect, useRef, useState } from 'react';
import { api, clock, money, today } from './api.js';
import './booking.css';

const steps = ['Chọn dịch vụ', 'Chọn thời gian', 'Thông tin khách hàng', 'Xác nhận đặt lịch'];
const headings = ['Lựa chọn dịch vụ', 'Chọn ngày và giờ', 'Thông tin khách hàng', 'Kiểm tra thông tin lịch hẹn'];
const dayLabel = day => day.split('-').reverse().join('/');
const shiftDay = (day, offset) => new Date(Date.parse(day + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
const priceLabel = service => service.tiers?.length ? service.tiers.map(money).join(' / ')
  : service.priceMax ? money(service.price) + ' – ' + money(service.priceMax) : money(service.price);
const errorText = error => error instanceof TypeError ? 'Không kết nối được máy chủ. Bạn có thể thử lại.' : error.message;

function bookingGroups(catalog, groups) {
  return groups.map(({ id, label }) => ({
    id, label, items: catalog.filter(group => group.id === id || (id === 'goi-dau' && group.id === 'combo-goi-dau'))
      .flatMap(group => group.items.filter(item => item.bookable && Number.isInteger(item.duration) && item.duration >= 15 && item.duration % 15 === 0)
        .map(service => ({
          ...service,
          format: group.id === 'combo-goi-dau' ? 'Combo' : group.id === 'lieu-trinh-da' ? 'Liệu trình da' : 'Buổi lẻ'
        })))
  })).filter(group => group.items.length);
}

function serviceNote(item) {
  const offer = item.offer?.trim();
  if (item.format === 'Buổi lẻ' && !item.sessions && !item.bonus) return offer;
  const sessions = item.sessions > 0 ? item.sessions + ' buổi' : '';
  const bonus = item.bonus > 0 ? 'Tặng ' + item.bonus + ' buổi' : '';
  const existing = (offer || '').toLocaleLowerCase('vi');
  return [sessions && !existing.includes(sessions) ? sessions : '', bonus && !existing.includes(bonus.toLocaleLowerCase('vi')) ? bonus : '', offer]
    .filter(Boolean).join(' · ');
}

function Details({ service, day, time, contact, estimated = false }) {
  const entries = [
    ['Khách hàng', contact?.name], ['Số điện thoại', contact?.phone],
    ['Dịch vụ', service?.name], ['Hình thức', service?.format],
    ['Ngày thực hiện', service && day ? dayLabel(day) : ''],
    ['Giờ bắt đầu', time == null ? '' : clock(time)],
    ['Thời lượng', service ? service.duration + ' phút' : ''],
    [estimated ? 'Giá dự kiến' : 'Giá dịch vụ', service ? priceLabel(service) : ''],
    ['Thanh toán', 'Trực tiếp tại Spa']
  ];
  return <dl className="wizard-details">{entries.filter(([, value]) => value).map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
  )}</dl>;
}

export function BookingWizard() {
  const [groups, setGroups] = useState(null);
  const [groupId, setGroupId] = useState('');
  const [service, setService] = useState(null);
  const [bookingFormat, setBookingFormat] = useState('single');
  const [step, setStep] = useState(0);
  const [day, setDay] = useState(today);
  const [time, setTime] = useState(null);
  const [slots, setSlots] = useState(null);
  const [availabilityError, setAvailabilityError] = useState('');
  const [lookup, setLookup] = useState(0);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [catalogError, setCatalogError] = useState('');
  const [contact, setContact] = useState({ name: '', phone: '' });
  const [quote, setQuote] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestPending = useRef(false);
  const heading = useRef(null);
  const minimum = today();
  const serviceId = service?._id;
  const packageSelected = bookingFormat === 'package' && service?.packagePrice > 0;
  const displayService = packageSelected ? {
    ...service, price: service.packagePrice, tiers: undefined, priceMax: undefined, format: 'Liệu trình · Giữ chỗ một buổi'
  } : service;

  useEffect(() => {
    const controller = new AbortController();
    setCatalogError('');
    Promise.all([
      api('/catalogue', 'GET', undefined, controller.signal),
      api('/service-groups', 'GET', undefined, controller.signal)
    ]).then(([catalog, metadata]) => {
      const items = bookingGroups(catalog, metadata);
      const params = new URLSearchParams(window.location.search);
      const preferred = params.get('dich-vu');
      const group = items.find(item => item.items.some(entry => entry._id === preferred)) || items.find(item => item.id === params.get('nhom')) || items[0];
      setGroups(items);
      setGroupId(group?.id || '');
      const selected = group?.items.find(item => item._id === preferred) || null;
      setService(selected);
      if (selected?.packagePrice > 0 && params.get('hinh-thuc') === 'lieu-trinh') setBookingFormat('package');
    }).catch(err => { if (!controller.signal.aborted) setCatalogError(errorText(err)); });
    return () => controller.abort();
  }, [catalogRetry]);

  useEffect(() => {
    if (step !== 1 || !serviceId || !day) return;
    const controller = new AbortController();
    setSlots(null);
    setAvailabilityError('');
    const query = new URLSearchParams({ serviceId, day, format: 'times' });
    api('/availability?' + query, 'GET', undefined, controller.signal).then(items => {
      if (controller.signal.aborted) return;
      setSlots(items);
      setTime(previous => items.some(item => item.available && item.time === previous) ? previous : null);
    }).catch(err => { if (!controller.signal.aborted) setAvailabilityError(errorText(err)); });
    return () => controller.abort();
  }, [step, serviceId, day, lookup]);

  function move(next) {
    setStep(next);
    window.requestAnimationFrame(() => heading.current?.focus());
  }

  function selectGroup(id) {
    if (id === groupId) return;
    setGroupId(id);
    setService(null);
    setBookingFormat('single');
    setTime(null);
    setQuote(null);
    setError('');
  }

  function selectService(item) {
    if (serviceId !== item._id) {
      setBookingFormat('single');
      setTime(null);
      setQuote(null);
    }
    setService(item);
    setError('');
  }

  function selectDay(value) {
    setDay(value);
    setTime(null);
    setSlots(null);
    setError('');
    setQuote(null);
    setAvailabilityError('');
  }

  function handleBookingError(err) {
    setError(errorText(err));
    if (err.reason === 'slot_unavailable') {
      setTime(null);
      setQuote(null);
      setSlots(null);
      setLookup(value => value + 1);
      move(1);
    }
  }

  async function preview(event) {
    event.preventDefault();
    if (requestPending.current || time == null || !service) return;
    const name = contact.name.trim().replace(/\s+/g, ' ');
    const phone = contact.phone.trim().replace(/[ .()-]/g, '').replace(/^\+84/, '0');
    if (name.length < 2 || !/\p{L}/u.test(name) || !/^0\d{9}$/.test(phone)) {
      setError('Vui lòng nhập họ tên và số điện thoại Việt Nam hợp lệ.');
      return;
    }
    const data = { name, phone, serviceId, day, time, expectedPrice: displayService.price, expectedDuration: service.duration, ...(packageSelected ? { format: 'package' } : {}) };
    requestPending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await api('/appointments/preview', 'POST', data);
      setContact({ name, phone });
      setQuote({ key: result.key, data });
      move(3);
    } catch (err) { handleBookingError(err); }
    finally { requestPending.current = false; setBusy(false); }
  }

  async function confirm(event) {
    event.preventDefault();
    if (!quote || requestPending.current) return;
    requestPending.current = true;
    setBusy(true);
    setError('');
    try {
      const saved = await api('/appointments', 'POST', { ...quote.data, key: quote.key, confirmed: true });
      setReceipt(saved);
      window.requestAnimationFrame(() => heading.current?.focus());
    } catch (err) { handleBookingError(err); }
    finally { requestPending.current = false; setBusy(false); }
  }

  const selectedGroup = groups?.find(group => group.id === groupId);
  const activeSlot = slots?.some(slot => slot.time === time && slot.available && slot.time > Date.now());
  const dayOptions = Array.from({ length: 7 }, (_, offset) => shiftDay(day >= shiftDay(minimum, 7) ? day : minimum, offset));
  const dateFormatter = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

  if (receipt) return <main className="booking-wizard">
    <section className="wizard-card wizard-success">
      <span className="wizard-success-icon" aria-hidden="true">✓</span>
      <h1 ref={heading} tabIndex={-1}>Đặt lịch thành công!</h1>
      <p role="status">Cảm ơn bạn đã đặt lịch tại Spa. {receipt.status === 'pending' ? 'Lịch đang chờ Spa xác nhận.' : ''}</p>
      <div className="wizard-receipt-number">Mã lịch hẹn <strong>{receipt.number}</strong></div>
      <Details service={{ ...displayService, name: receipt.serviceName, price: receipt.price }} day={quote.data.day} time={receipt.time}
        contact={{ name: quote.data.name, phone: quote.data.phone.slice(0, 3) + '****' + quote.data.phone.slice(-3) }} />
      <p>Để xem lịch hẹn, xác minh số điện thoại bằng mã được gửi qua SMS.</p>
      <a className="button wizard-primary" href="/lich-su">Xem lịch sử đặt lịch</a>
      <a className="button wizard-back" href="/">Quay về trang chủ</a>
    </section>
  </main>;

  return <main className="booking-wizard">
    <header className="wizard-heading"><h1>Đặt lịch dịch vụ</h1></header>
    <ol className="wizard-steps" aria-label="Tiến trình đặt lịch">
      {steps.map((label, index) => <li key={label} aria-current={index === step ? 'step' : undefined} data-complete={index < step}>
        <span>{index + 1}</span><strong>{label}</strong>
      </li>)}
    </ol>
    <div className="wizard-layout">
      <section className="wizard-card wizard-form">
        <h2 ref={heading} tabIndex={-1}>{step + 1}. {headings[step]}</h2>
        {step === 0 && <>
          {catalogError ? <><p className="error" role="alert">{catalogError}</p>
            <button type="button" className="secondary" onClick={() => setCatalogRetry(value => value + 1)}>Tải lại dịch vụ</button></> :
            !groups ? <p role="status">Đang tải dịch vụ…</p> : !groups.length ? <p>Spa chưa mở dịch vụ đặt lịch trực tuyến.</p> : <>
              <div className="wizard-categories" aria-label="Nhóm dịch vụ">
                {groups.map(group => <button type="button" key={group.id} aria-pressed={group.id === groupId}
                  onClick={() => selectGroup(group.id)}>{group.label}</button>)}
              </div>
              <div className="wizard-services" role="radiogroup" aria-label="Dịch vụ">
                {selectedGroup?.items.map(item => {
                  const note = serviceNote(item);
                  return <label className="wizard-service" key={item._id}>
                    <input type="radio" name="booking-service" value={item._id} checked={item._id === serviceId}
                      onChange={() => selectService(item)} />
                    <span className="wizard-service-text"><strong>{item.name}</strong>
                      <small>{item.duration} phút · {item.format}{note ? ' · ' + note : ''}</small>
                    </span>
                    <span className="wizard-service-price">{priceLabel(item)}</span>
                  </label>;
                })}
              </div>
              {service?.packagePrice > 0 && <fieldset className="wizard-time">
                <legend>Hình thức dịch vụ</legend><div className="wizard-categories">
                  <button type="button" aria-pressed={!packageSelected} onClick={() => setBookingFormat('single')}>Buổi lẻ · {priceLabel(service)}</button>
                  <button type="button" aria-pressed={packageSelected} onClick={() => setBookingFormat('package')}>Liệu trình · {money(service.packagePrice)}</button>
                </div>
              </fieldset>}
              <div className="wizard-actions"><button className="wizard-primary" type="button" disabled={!service} onClick={() => move(1)}>Tiếp tục</button></div>
            </>}
        </>}
        {step === 1 && <>
          <label>Ngày thực hiện dịch vụ<input type="date" value={day} min={minimum} onChange={event => {
            const value = event.target.value;
            if (value && value >= minimum) selectDay(value);
          }} /></label>
          <div className="wizard-days" role="group" aria-label="Chọn ngày nhanh">
            {dayOptions.map(date => <button type="button" key={date} aria-pressed={date === day} onClick={() => { if (date !== day) selectDay(date); }}>
              <small>{dateFormatter.format(new Date(date + 'T12:00:00+07:00'))}</small>{dayLabel(date).slice(0, 5)}
            </button>)}
          </div>
          <fieldset className="wizard-time"><legend>Khung giờ · Giờ Hà Nội</legend>
            {availabilityError ? <><p className="error" role="alert">{availabilityError}</p><button type="button" className="secondary"
              onClick={() => setLookup(value => value + 1)}>Tra lại giờ trống</button></> :
              !slots ? <p role="status">Đang kiểm tra lịch trống…</p> : <>
                {slots.length > 0 && <div className="wizard-slots">
                  {slots.map(item => <button type="button" key={item.time} aria-pressed={item.time === time}
                    disabled={!item.available || item.time <= Date.now()} onClick={() => { setTime(item.time); setError(''); }}>{clock(item.time)}</button>)}
                </div>}
                {slots.some(item => item.available && item.time > Date.now()) ?
                  <small>Ô xanh đậm là giờ đang chọn. Ô mờ là giờ không khả dụng.</small> :
                  <p role="status">Ngày này chưa có giờ trống. Vui lòng chọn ngày khác.</p>}
              </>}
          </fieldset>
          <div className="wizard-actions"><button type="button" className="secondary" onClick={() => { setError(''); move(0); }}>Quay lại</button>
            <button type="button" className="wizard-primary" disabled={!activeSlot} onClick={() => move(2)}>Tiếp tục</button></div>
        </>}
        {step === 2 && <form onSubmit={preview} className="wizard-fields">
          <label>Họ và tên <input name="name" required minLength={2} maxLength={120} autoComplete="name" placeholder="Nhập họ và tên"
            value={contact.name} onChange={event => setContact({ ...contact, name: event.target.value })} readOnly={busy} /></label>
          <label>Số điện thoại <input name="phone" type="tel" required maxLength={25} autoComplete="tel" placeholder="Nhập số điện thoại"
            value={contact.phone} onChange={event => setContact({ ...contact, phone: event.target.value })} readOnly={busy} /></label>
          <div className="wizard-actions"><button type="button" className="secondary" disabled={busy} onClick={() => { setError(''); move(1); }}>Quay lại</button>
            <button className="wizard-primary" disabled={busy}>{busy ? 'Đang kiểm tra…' : 'Tiếp tục'}</button></div>
        </form>}
        {step === 3 && <form onSubmit={confirm}>
          <Details service={displayService} day={day} time={time} contact={contact} />
          <div className="wizard-actions"><button type="button" className="secondary" disabled={busy} onClick={() => {
            setError(''); setQuote(null); move(2);
          }}>Quay lại</button><button className="wizard-primary" disabled={busy}>{busy ? 'Đang xác nhận…' : 'Xác nhận đặt lịch'}</button></div>
        </form>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
      <aside className="wizard-summary">
        <h2>Thông tin đặt lịch</h2>
        {service ? <Details service={displayService} day={day} time={time} estimated />
          : <p>Chọn dịch vụ để xem tóm tắt lịch hẹn.</p>}
      </aside>
    </div>
  </main>;
}
