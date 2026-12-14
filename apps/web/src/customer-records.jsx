import React, { useEffect, useRef, useState } from 'react';
import { api, clock, fields, money, statusLabel } from './api.js';
import { telephoneHref, displayTelephone } from './spa-profile.js';
import './history.css';

const filters = [
  ['all', 'Tất cả'], ['upcoming', 'Sắp tới'], ['serving', 'Đang thực hiện'], ['completed', 'Hoàn thành'], ['cancelled', 'Đã hủy']
];
const dateLabel = day => day.split('-').reverse().join('/');
const isUpcoming = row => ['pending', 'confirmed'].includes(row.status) && row.end > Date.now();
const historyStatus = { ...statusLabel, serving: 'Đang thực hiện' };
const photos = { 'goi-dau': 'home-hair.webp', 'combo-goi-dau': 'home-hair.webp', 'peel-da': 'home-peel.webp', 'triet-long': 'triet-long.jpg' };

function appointmentPhoto(row) {
  if (row.image) return row.image;
  const name = row.serviceName.toLocaleLowerCase('vi');
  const type = row.category || (/gội/.test(name) ? 'goi-dau' : /peel/.test(name) ? 'peel-da' : /triệt/.test(name) ? 'triet-long' : '');
  return '/spa/' + (photos[type] || 'home-facial.webp');
}

function HistoryDialog({ row, mode, close, submitReview, busy, error }) {
  const element = useRef(null);
  useEffect(() => {
    const dialog = element.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const values = [
    ['Khách hàng', row.name], ['Số điện thoại', row.maskedPhone],
    ['Dịch vụ', row.serviceName], ['Ngày thực hiện', dateLabel(row.day)],
    ['Giờ thực hiện', clock(row.time)], ['Giá dịch vụ', money(row.price)],
    ['Thanh toán', row.paid ? 'Đã thanh toán tại Spa' : 'Tại Spa']
  ];
  return <dialog className="history-dialog" ref={element} onCancel={event => { event.preventDefault(); close(); }} aria-labelledby="history-dialog-title">
    <header><h2 id="history-dialog-title">{mode === 'detail' ? 'Chi tiết lịch hẹn' : 'Đánh giá dịch vụ'}</h2>
      <button type="button" className="history-close" aria-label="Đóng" onClick={close}>×</button></header>
    {mode === 'detail' ? <>
      <div className="history-dialog-summary"><strong>{historyStatus[row.status]}</strong><small>Mã lịch hẹn: {row.number ?? '—'}</small></div>
      <dl>{values.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <button type="button" className="history-primary" onClick={close}>Đóng</button>
    </> : <form onSubmit={event => submitReview(event, row)}>
      <p>{row.serviceName}</p>
      <label>Mức hài lòng<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} sao</option>)}</select></label>
      <label>Nhận xét<textarea name="comment" maxLength={1000} required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="history-primary" disabled={busy}>Gửi đánh giá</button>
    </form>}
  </dialog>;
}

export function HistoryPage({ hotline }) {
  const [phone, setPhone] = useState('');
  const [lookupQuery, setDemoLookup] = useState(null);
  const [demo, setDemo] = useState(null);
  const [stage, setStage] = useState('phone');
  const [rows, setRows] = useState([]);
  const [syncError, setSyncError] = useState('');
  const [filter, setFilter] = useState('all');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api('/history/demo', 'GET', undefined, controller.signal).then(settings => setDemo(settings.enabled === true))
      .catch(() => { if (!controller.signal.aborted) setDemo(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (stage !== 'list' || busy) return;
    const controller = new AbortController();
    let refreshing = false;
    async function refresh() {
      if (refreshing || document.visibilityState === 'hidden') return;
      refreshing = true;
      try {
        const records = await api(demo ? '/history/demo' : '/history/lookup', 'POST', lookupQuery, controller.signal);
        if (!controller.signal.aborted) {
          setRows(records);
          setSyncError('');
        }
      } catch {
        if (!controller.signal.aborted) setSyncError('Chưa thể cập nhật lịch hẹn. Hệ thống sẽ thử lại.');
      } finally { refreshing = false; }
    }
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [lookupQuery, stage, busy, demo]);

  async function startPhone(event) {
    event.preventDefault();
    const raw = fields(event.currentTarget).phone.trim();
    const value = raw.replace(/[ .()-]/g, '').replace(/^\+84/, '0');
    const number = /^[1-9]\d*$/.test(raw) ? Number(raw) : NaN;
    const validPhone = /^0\d{9}$/.test(value);
    if (!validPhone && !Number.isSafeInteger(number)) {
      setError(demo ? 'Nhập số điện thoại hoặc mã lịch hẹn mẫu hợp lệ.' : 'Nhập số điện thoại hoặc mã lịch hẹn hợp lệ.');
      return;
    }
    const lookup = validPhone ? { phone: value } : { number };
    setError('');
    setBusy(true);
    try {
      setRows(await api(demo ? '/history/demo' : '/history/lookup', 'POST', lookup));
      setPhone(raw);
      setDemoLookup(lookup);
      setFilter('all');
      setStage('list');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function submitReview(event, row) {
    event.preventDefault();
    const data = fields(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api('/history/demo/reviews', 'POST', {
        ...(lookupQuery?.phone ? { phone: lookupQuery.phone } : {}), code: row.code, ...data, rating: Number(data.rating)
      });
      setRows(items => items.map(item => item.code === row.code ? { ...item, reviewed: true } : item));
      setModal(null);
      setNotice('Đã gửi đánh giá.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function reset() {
    setRows([]);
    setSyncError('');
    setError('');
    setNotice('');
    setStage('phone');
  }

  const selected = modal && rows.find(row => row.code === modal.code);
  const visible = rows.filter(row => filter === 'all' || (filter === 'upcoming' ? isUpcoming(row) : row.status === filter));
  return <main className="history-page">
    <div className="history-content">
      {stage !== 'list' ? <>
        <div className="history-intro"><p><a href="/">Trang chủ</a> / Lịch sử đặt lịch</p>
          <h1>Lịch sử đặt lịch</h1><p>{demo ? 'Bản demo · Tra cứu lịch hẹn mẫu' : 'Tra cứu và theo dõi lịch hẹn của bạn tại Spa'}</p>
        </div>
        <section className="history-lookup">
          <span className="history-symbol" aria-hidden="true">▦</span>
          <h2>Tra cứu lịch hẹn</h2>
          <p>{demo ? 'Nhập số điện thoại hoặc mã lịch hẹn mẫu.' : 'Nhập số điện thoại đã dùng khi đặt lịch hoặc mã lịch hẹn.'}</p>
          <form onSubmit={startPhone}>
            <label>Số điện thoại hoặc mã lịch hẹn
              <input type="text" inputMode="numeric" name="phone" autoComplete="off" defaultValue={phone}
                maxLength={26} placeholder="Nhập số điện thoại hoặc mã lịch hẹn" required />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="history-primary" disabled={busy || demo === null}>{busy ? 'Đang tra cứu…' : 'Tra cứu lịch hẹn'}</button>
          </form>
          {demo && <small>Chỉ tra cứu dữ liệu lịch hẹn mẫu.</small>}
        </section>
        {hotline && <p className="history-hotline">Hotline hỗ trợ: <a href={telephoneHref(hotline)}>{displayTelephone(hotline)}</a></p>}
      </> : <section className="history-results">
        <header className="history-results-header"><div>
          <h1>Lịch hẹn của tôi</h1>
          {rows[0]?.name && <p>Xin chào, {rows[0].name}</p>}
          {rows[0]?.maskedPhone && <small>Số điện thoại: {rows[0].maskedPhone}</small>}
        </div></header>
        {demo && <p className="history-scope">Bản demo · Chỉ hiển thị lịch hẹn mẫu.</p>}
        <div className="history-counts">{[
          [rows.length, 'Tổng lịch hẹn'], [rows.filter(isUpcoming).length, 'Sắp tới'], [rows.filter(row => row.status === 'completed').length, 'Hoàn thành']
        ].map(([value, label]) => <div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>
        <div className="history-filters" aria-label="Lọc lịch hẹn">{filters.map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}</div>
        {syncError && <p className="notice" role="status">{syncError}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        {!visible.length && <p>Không có lịch hẹn phù hợp.</p>}
        {visible.map(row => <article className="history-appointment" key={row.code}>
          <header><small>Mã lịch hẹn: {row.number ?? '—'}</small><span className="history-badge" data-status={row.status}>{historyStatus[row.status]}</span></header>
          <div className="history-appointment-main"><img loading="lazy" src={appointmentPhoto(row)} alt="" width="80" height="80" />
            <div><h2>{row.serviceName}</h2><p>{dateLabel(row.day)} · {clock(row.time)}</p><strong>{money(row.price)}</strong></div>
          </div>
          <footer>
            {row.reviewed && <small>Đã đánh giá</small>}
            <button type="button" className="history-secondary" onClick={() => { setError(''); setModal({ code: row.code, mode: 'detail' }); }}>Xem chi tiết</button>
            {demo && row.status === 'completed' && !row.reviewed && <button type="button" className="history-primary" onClick={() => {
              setError(''); setModal({ code: row.code, mode: 'review' });
            }}>Đánh giá dịch vụ</button>}
          </footer>
        </article>)}
        <button type="button" className="history-secondary" disabled={busy} onClick={reset}>Tra cứu lịch hẹn khác</button>
      </section>}
    </div>
    {selected && <HistoryDialog row={selected} mode={modal.mode} close={() => { if (!busy) setModal(null); }} submitReview={submitReview} busy={busy} error={error} />}
  </main>;
}

export function CustomerReviews() {
  const [reviews, setReviews] = useState([]);
  useEffect(() => { api('/reviews').then(setReviews).catch(() => {}); }, []);
  if (!reviews.length) return null;
  return <section><h2>Đánh giá từ khách hàng</h2>
    <div className="cards">{reviews.map((review, index) => <article key={index}>
      <h3>{review.serviceName}</h3><p>{review.rating}/5 sao · {review.comment}</p>
    </article>)}</div>
  </section>;
}
