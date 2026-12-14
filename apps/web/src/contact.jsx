import React, { useState } from 'react';
import { api, fields } from './api.js';
import { hoursLabel, telephoneHref, displayTelephone } from './spa-profile.js';
import './contact.css';

export function ContactPage({ spa, error, loading }) {
  const location = spa.mapLocation || spa.address;
  const directions = location ? 'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: '1', destination: location }) : '';
  const map = location ? 'https://maps.google.com/maps?' + new URLSearchParams({ q: location, output: 'embed' }) : '';
  const hours = spa.contactHours?.match(/\d{2}:\d{2}\s*[–-]\s*\d{2}:\d{2}/)?.[0].replace(/\s*[–-]\s*/, '–') || hoursLabel(spa);
  const addressLines = spa.address?.split(/,\s*(?=xã\s)/i, 2) || [];
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);
  async function sendMessage(event) {
    event.preventDefault();
    if (sending) return;
    const form = event.currentTarget;
    setSending(true);
    setNotice(null);
    try {
      await api('/contact-messages', 'POST', fields(form));
      form.reset();
      setNotice({ text: 'Lan Anh Spa đã nhận được lời nhắn của bạn.' });
    } catch (err) {
      setNotice({ text: err.message, error: true });
    } finally {
      setSending(false);
    }
  }
  return <main className="contact-page">
    <div className="contact-content">
      <div className="contact-grid">
      <section className="contact-info-panel" aria-labelledby="contact-info">
        <h1 id="contact-info">Thông Tin Liên Hệ</h1>
        {error && <p className="error" role="alert">{error}</p>}
        {loading ? <p role="status">Đang tải thông tin Spa…</p> : <dl className="contact-details">
          <div><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg><dt>Địa chỉ:</dt><dd>{addressLines[0] || 'Chưa công bố'}{addressLines[1] && <><br />{addressLines[1]}</>}</dd></div>
          <div><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3h3l2 5-2 2a13 13 0 0 0 6 6l2-2 5 2v3a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2Z"/></svg><dt>Hotline:</dt><dd>{spa.phone ? <a href={telephoneHref(spa.phone)}>{displayTelephone(spa.phone)}</a> : 'Chưa công bố'}</dd></div>
          {spa.email && <div>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="5" width="20" height="14" rx="1" /><path d="m2 6 10 7 10-7" />
            </svg>
            <dt>Email:</dt><dd><a href={'mailto:' + spa.email}>{spa.email}</a></dd>
          </div>}
          <div><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><dt>Thời gian làm việc:</dt><dd>{hours || 'Chưa công bố'}</dd></div>
        </dl>}
      </section>
      <section className="contact-message-panel" aria-labelledby="contact-message-title">
        <h2 id="contact-message-title">Gửi lời nhắn cho Lan Anh Spa</h2>
        <form className="contact-form" onSubmit={sendMessage}>
          <label>Họ và tên <span aria-hidden="true">*</span>
            <input name="name" required minLength={2} maxLength={120} autoComplete="name" placeholder="Nhập họ và tên" />
          </label>
          <label>Số điện thoại <span aria-hidden="true">*</span>
            <input name="phone" type="tel" required maxLength={24} autoComplete="tel" placeholder="Nhập số điện thoại" />
          </label>
          <label className="contact-message-field">Nội dung liên hệ <span aria-hidden="true">*</span>
            <textarea name="message" required minLength={5} maxLength={1500} rows={4} placeholder="Nhập nội dung liên hệ, thắc mắc hoặc yêu cầu của bạn…" />
          </label>
          <button type="submit" disabled={sending}>{sending ? 'Đang gửi…' : 'Gửi tin nhắn'}</button>
          {notice && <p className={notice.error ? 'error' : undefined} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
        </form>
      </section>
      </div>
      {map && <section className="contact-location" aria-labelledby="contact-map-title">
        <div><h2 id="contact-map-title">Vị trí của Spa</h2><a className="contact-outline" href={directions} target="_blank" rel="noopener noreferrer">Chỉ đường Google Maps ↗</a></div>
        <iframe src={map} title="Bản đồ vị trí Lan Anh Spa" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
      </section>}
    </div>
  </main>;
}
