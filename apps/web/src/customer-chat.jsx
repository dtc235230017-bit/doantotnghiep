import React, { useEffect, useRef, useState } from 'react';
import { api, clock, money } from './api.js';
import { Booking } from './booking.jsx';
import { servicePrice } from './services.jsx';
import './customer-chat.css';

const storageKey = 'lananh-chat-session';
const greetingFollowup = '\n\nBạn đang muốn tư vấn chăm sóc da, tìm hiểu dịch vụ và bảng giá hay đặt lịch tại Spa?\n\nMình có thể hỗ trợ bạn ngay nhé!';
const prompts = [
  'Tư vấn chăm sóc da', 'Xem dịch vụ và bảng giá', 'Tư vấn dịch vụ phù hợp',
  'Kiểm tra lịch trống', 'Đặt lịch ngay', 'Tra cứu lịch sử đặt lịch'
];
const icons = {
  chat: 'M20.5 11.5a8.5 8.5 0 0 1-11.8 8L4 21l1.4-4.5a8.5 8.5 0 1 1 15.1-5Z M9 12h.1m2.9 0h.1m2.9 0h.1',
  close: 'm6 6 12 12M18 6 6 18',
  reset: 'M4 11a8 8 0 1 1 2.1 6M4 5v6h6',
  send: 'm21 3-7 18-4-7-7-4 18-7ZM10 14 21 3'
};

function Icon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

function loadSession() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey));
    if (Array.isArray(stored)) return { started: Date.now(), turns: stored };
    if (Array.isArray(stored?.turns)) return stored;
  } catch {}
  return { started: Date.now(), turns: [] };
}

function MessageTime({ value }) {
  return value ? <time dateTime={new Date(value).toISOString()} title="Giờ Hà Nội">{clock(value)}</time> : null;
}

export function CustomerChat({ context }) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(loadSession);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [services, setServices] = useState([]);
  const [booking, setBooking] = useState(false);
  const [serviceId, setServiceId] = useState('');
  const [catalogError, setCatalogError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const list = useRef(null);
  const launcher = useRef(null);
  const input = useRef(null);
  const group = context?.group;

  useEffect(() => {
    if (context) setOpen(true);
  }, [context]);

  useEffect(() => {
    try {
      const turns = session.turns.map(turn => ({
        ...turn,
        question: turn.question.replace(/\+?\d[\d .()-]{7,}\d/g, '[số điện thoại]')
          .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email]'),
        answer: turn.answer || 'Yêu cầu bị gián đoạn khi chuyển trang. Bạn có thể gửi lại.'
      }));
      sessionStorage.setItem(storageKey, JSON.stringify({ started: session.started, turns }));
    } catch {}
  }, [session]);

  useEffect(() => {
    if (!booking) return;
    const controller = new AbortController();
    setCatalogError('');
    api('/services', 'GET', undefined, controller.signal).then(setServices).catch(err => {
      if (!controller.signal.aborted) setCatalogError(err.message);
    });
    return () => controller.abort();
  }, [booking]);

  useEffect(() => {
    if (open && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [open, session, booking, services, confirmReset]);

  useEffect(() => { if (open) input.current?.focus({ preventScroll: true }); }, [open]);

  function close() {
    setOpen(false);
    launcher.current?.focus();
  }

  function openBooking(id = '') {
    if (id) setServiceId(id);
    setBooking(true);
  }

  function reset() {
    setSession({ started: Date.now(), turns: [] });
    setDraft('');
    setBooking(false);
    setServiceId('');
    setConfirmReset(false);
    input.current?.focus({ preventScroll: true });
  }

  function addTurn(turn) {
    setSession(current => ({ ...current, turns: [...current.turns, turn] }));
  }

  async function ask(value) {
    const message = value.trim();
    if (busy || confirmReset || !message) return;
    const turn = { question: message, sentAt: Date.now() };
    const normalized = message.toLocaleLowerCase('vi');
    if (/lịch sử đặt lịch|lịch hẹn của (tôi|mình)|tra cứu lịch hẹn/.test(normalized)) {
      addTurn({ ...turn, answer: 'Bạn có thể tra cứu lịch hẹn trên trang Lịch sử đặt lịch.', history: true, answeredAt: Date.now() });
      return;
    }
    if (/đặt lịch|lịch trống|giờ trống|tra lịch|còn giờ/.test(normalized) && !/giá|chi phí|hotline|số điện thoại|địa chỉ/.test(normalized)) {
      openBooking();
      addTurn({ ...turn, answer: 'Bạn chọn dịch vụ và ngày muốn đến để xem giờ trống.', answeredAt: Date.now() });
      return;
    }
    addTurn(turn);
    setBusy(true);
    let reply;
    try {
      reply = await api('/chat', 'POST', { message, ...(group ? { groupId: group.id } : {}) });
    } catch (err) {
      reply = { answer: err.message };
    } finally {
      setSession(current => ({
        ...current, turns: [...current.turns.slice(0, -1), { ...turn, ...reply, answeredAt: Date.now() }]
      }));
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (busy || confirmReset || !draft.trim()) return;
    ask(draft);
    setDraft('');
  }

  return <div className="spa-chat-widget" onKeyDown={event => { if (event.key === 'Escape' && open) close(); }}>
    <aside className="spa-chat-panel" id="spa-chat-panel" aria-label="Trợ lý Lan Anh Spa" hidden={!open}>
      <header className="spa-chat-header">
        <span className="spa-chat-avatar"><Icon name="chat" /></span>
        <div><strong>Trợ lý Lan Anh Spa</strong>
          <small><i className="spa-chat-status" aria-hidden="true" />Tư vấn chăm sóc sắc đẹp 24/7</small>
        </div>
        <button type="button" onClick={() => setConfirmReset(true)} disabled={busy} aria-label="Bắt đầu cuộc trò chuyện mới" title="Bắt đầu cuộc trò chuyện mới"><Icon name="reset" /></button>
        <button type="button" onClick={close} aria-label="Đóng chatbot"><Icon name="close" /></button>
      </header>
      <div className="spa-chat-messages" ref={list} role="log" aria-label="Nội dung trò chuyện">
        <div className="spa-chat-message"><p>Xin chào! 🌿 Mình là <strong>Trợ lý Lan Anh Spa</strong>.{greetingFollowup}</p><MessageTime value={session.started} /></div>
        {group && <p className="spa-chat-context">Đang tư vấn về {group.label}.</p>}
        {session.turns.map((turn, index) => <div className="spa-chat-turn" key={index}>
          <div className="spa-chat-message spa-chat-user"><p>{turn.question}</p><MessageTime value={turn.sentAt} /></div>
          <div className="spa-chat-message">
            <p>{turn.answer || 'Đang trả lời…'}</p>
            {turn.history && <a href="/lich-su">Mở Lịch sử đặt lịch →</a>}
            {turn.priceTables?.map(table => <details className="chat-prices" key={table.id} open={turn.priceTables.length === 1}>
              <summary>{table.label}</summary>
              <ul>{table.items.map(item => <li key={item._id}>
                {item.name} · {servicePrice(item)}{item.offer ? ' · ' + item.offer : ''}
                {item.packagePrice > 0 && <small>Liệu trình {money(item.packagePrice)} / {item.sessions || 10} buổi{(item.bonus ?? 5) > 0 ? ' · Tặng ' + (item.bonus ?? 5) + ' buổi' : ''}</small>}
                {item.bookable && <button type="button" className="secondary" onClick={() => { openBooking(item._id); }}>Đặt lịch</button>}
              </li>)}</ul>
            </details>)}
            {turn.suggestions?.map(item => <button key={item._id} type="button" className="secondary"
              onClick={() => { openBooking(item._id); }}>{item.name}</button>)}
            <MessageTime value={turn.answeredAt} />
          </div>
        </div>)}
        {booking && <div className="spa-chat-booking">
          <button type="button" className="secondary" onClick={() => setBooking(false)}>Ẩn đặt lịch</button>
          {catalogError && <p role="alert">{catalogError}</p>}
          <Booking services={services} serviceId={serviceId} setServiceId={setServiceId} channel="chat" />
        </div>}
      </div>
      {confirmReset && <div className="spa-chat-reset" role="group" aria-label="Xác nhận cuộc trò chuyện mới">
        <p>Bắt đầu cuộc trò chuyện mới và xóa nội dung hiện tại?</p>
        <button type="button" className="secondary" onClick={() => setConfirmReset(false)}>Giữ cuộc trò chuyện</button>
        <button type="button" onClick={reset}>Bắt đầu mới</button>
      </div>}
      <div className="spa-chat-prompts" aria-label="Câu hỏi gợi ý" tabIndex={0}>
        {(group ? ['Bảng giá nhóm này?', ...prompts] : prompts).map(label => <button type="button" key={label}
          disabled={busy || confirmReset} onClick={() => ask(label)}>{label}</button>)}
      </div>
      <form className="spa-chat-input" onSubmit={submit}>
        <input ref={input} name="message" aria-label="Câu hỏi" placeholder="Nhập câu hỏi của bạn..." maxLength={600}
          value={draft} onChange={event => setDraft(event.target.value)} />
        <button type="submit" aria-label="Gửi tin nhắn" disabled={busy || confirmReset || !draft.trim()}><Icon name="send" /></button>
      </form>
    </aside>
    <button className="spa-chat-launch" type="button" ref={launcher} aria-expanded={open} aria-controls="spa-chat-panel"
      aria-label={open ? 'Đóng trợ lý spa' : 'Mở trợ lý spa'} onClick={() => open ? close() : setOpen(true)}>
      <Icon name={open ? 'close' : 'chat'} />
      {!open && <i className="spa-chat-status" aria-hidden="true" />}
    </button>
  </div>;
}
