import { Booking } from './booking.jsx';
import catalog from '@lananh/catalog/price-list.json';
import React, { useEffect, useRef, useState } from 'react';
import { api, clock, fields, money, statusLabel, today } from './api.js';
import './admin.css';
import './login.css';

function GoogleButton({ clientId, onCredential }) {
  const node = useRef(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!clientId) return;
    let disposed = false;
    function render() {
      if (disposed || !node.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: result => callback.current(result.credential) });
      window.google.accounts.id.renderButton(node.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'vi' });
    }
    const fail = () => { if (!disposed) setError(true); };
    if (window.google?.accounts?.id) render();
    else {
      let script = document.querySelector('script[data-google]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.dataset.google = 'yes';
        document.head.append(script);
      }
      script.addEventListener('load', render);
      script.addEventListener('error', fail);
      return () => {
        disposed = true;
        script.removeEventListener('load', render);
        script.removeEventListener('error', fail);
      };
    }
    return () => { disposed = true; };
  }, [clientId]);
  return <><div className="google-button" ref={node} />{error && <p className="error">Không tải được đăng nhập Google.</p>}</>;
}

const tabs = {
  overview: 'Tổng quan', customers: 'Khách hàng', staff: 'Nhân viên',
  categories: 'Danh mục dịch vụ', services: 'Dịch vụ', schedules: 'Lịch làm việc',
  appointments: 'Lịch hẹn', knowledge: 'Dữ liệu chatbot', accounts: 'Tài khoản',
  stats: 'Thống kê', spa: 'Thông tin Spa', profile: 'Tài khoản cá nhân',
  personalSchedule: 'Lịch làm việc của tôi'
};

function AdminOverview({ select }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const day = today();
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ from: day, to: day });
    Promise.all([
      api('/stats/overview?' + params, 'GET', undefined, controller.signal),
      api('/staff/appointments?day=' + day, 'GET', undefined, controller.signal)
    ]).then(([stats, rows]) => {
      setData({ stats, rows: rows.slice().sort((a, b) => a.time - b.time) });
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [day]);

  const stats = data?.stats;
  const metrics = [
    ['Khách hàng', stats?.customers, 'customers'],
    ['Nhân viên', stats?.staff, 'staff'],
    ['Dịch vụ', stats?.services, 'services'],
    ['Lịch hẹn hôm nay', stats?.daily[0]?.count ?? (data ? 0 : undefined), 'appointments']
  ];
  return <>
    <div className="admin-metrics">{metrics.map(([label, value, tab]) =>
      <button type="button" className="admin-metric" key={tab} onClick={() => select(tab)}>
        <span>{label}</span>
        <strong>{value == null ? '—' : new Intl.NumberFormat('vi-VN').format(value)}</strong>
      </button>
    )}</div>
    <section className="admin-agenda">
      <div className="admin-agenda-heading">
        <div><h2>Lịch hẹn trong ngày</h2><p>{day.split('-').reverse().join('/')}</p></div>
        <button type="button" className="secondary" onClick={() => select('appointments')}>Xem lịch hẹn <span aria-hidden="true">→</span></button>
      </div>
      {error ? <p className="error" role="alert">{error}</p> : !data ? <p role="status">Đang tải lịch hẹn…</p> : !data.rows.length ?
        <p className="admin-empty">Hôm nay chưa có lịch hẹn.</p> :
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th scope="col">Khách hàng</th><th scope="col">Dịch vụ</th><th scope="col">Giờ</th><th scope="col">Trạng thái</th></tr></thead>
          <tbody>{data.rows.map(row => <tr key={row._id}>
            <th scope="row">{row.name}</th><td>{row.serviceName}</td><td>{clock(row.time)}</td>
            <td><span className="admin-status" data-status={row.status}>{statusLabel[row.status] || row.status}</span></td>
          </tr>)}</tbody>
        </table></div>
      }
    </section>
  </>;
}

function AdminCategories({ select, run }) {
  const [groups, setGroups] = useState(null);
  const [item, setItem] = useState(null);
  const load = async () => setGroups(await api('/manage-service-groups'));
  useEffect(() => { run(load); }, []);
  if (!groups) return <p role="status">Đang tải danh mục…</p>;
  return <>
    <div className="cards">{groups.map(group => <article key={group.id}>
      <h3>{group.label}</h3><p>{group.description}</p><p>{group.active ? 'Đang hiển thị' : 'Đã ẩn'}</p>
      <button className="secondary" type="button" onClick={() => setItem(group)}>Chỉnh sửa nhóm</button>
    </article>)}</div>
    {item && <form className="details" key={item.id} onSubmit={event => {
      event.preventDefault();
      const values = fields(event.currentTarget);
      run(async () => {
        await api('/manage-service-groups/' + item.id, 'PUT', { ...values, order: Number(values.order), active: values.active === 'on' });
        await load();
        setItem(null);
      }, 'Đã lưu danh mục dịch vụ.');
    }}>
      <label>Tên nhóm<input name="label" required maxLength={80} defaultValue={item.label} /></label>
      <label>Mô tả<textarea name="description" maxLength={180} defaultValue={item.description} /></label>
      <label>Ảnh nhóm<input name="image" maxLength={500} defaultValue={item.image} /></label>
      <label>Thứ tự<input name="order" type="number" min="1" max="5" defaultValue={item.order} required /></label>
      <label className="check"><input name="active" type="checkbox" defaultChecked={item.active} />Hiển thị nhóm</label>
      <button>Lưu nhóm</button>
    </form>}
    <button className="secondary" type="button" onClick={() => select('services')}>Quản lý dịch vụ</button>
  </>;
}

function AppointmentTable({ rows, history = false, renderActions }) {
  if (!rows.length) return <p className="admin-empty">Chưa có lịch hẹn phù hợp.</p>;
  return <div className="admin-table-wrap appointments-table-wrap">
    <table className="admin-table appointments-table">
      <thead><tr>
        <th scope="col">Mã lịch hẹn</th><th scope="col">Tên khách hàng</th>
        <th scope="col">Số điện thoại</th><th scope="col">Ngày giờ hẹn</th>
        {history && <th scope="col">Tình trạng</th>}
        <th scope="col">{history ? 'Thanh toán' : 'Chi tiết và thao tác'}</th>
      </tr></thead>
      <tbody>{rows.map(item => <tr key={item._id}>
        <th scope="row">{item.number ?? '—'}</th>
        <td>{item.name}</td><td>{item.phone}</td>
        <td><time dateTime={new Date(item.time).toISOString()}>{item.day.split('-').reverse().join('/')} · {clock(item.time)}</time></td>
        {history && <td><span className="admin-status" data-status={item.status}>{statusLabel[item.status]}</span></td>}
        <td>{renderActions(item)}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function CustomerAppointmentHistory({ run }) {
  const [rows, setRows] = useState(null);
  async function load() {
    setRows(await api('/staff/appointments?list=history'));
  }
  useEffect(() => { run(load); }, []);
  return <section className="customer-appointment-history">
    <h3>Lịch hẹn đã hoàn thành hoặc đã hủy</h3>
    {rows ? <AppointmentTable rows={rows} history renderActions={item => {
      if (item.status === 'cancelled') return '—';
      if (item.payment) return 'Đã thu ' + money(item.payment.amount);
      return <details>
        <summary>Ghi nhận thanh toán</summary>
        <form className="details" onSubmit={event => {
          event.preventDefault();
          const amountText = fields(event.currentTarget).amount.trim();
          const amount = /^(?:[0-9]+|[0-9]{1,3}(?:\.[0-9]{3})+)$/.test(amountText)
            ? Number(amountText.replaceAll('.', '')) : NaN;
          run(async () => {
            if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1e9) {
              throw new Error('Nhập số tiền từ 1 đến 1.000.000.000 đồng, ví dụ 100000 hoặc 100.000.');
            }
            await api('/appointments/' + item._id + '/payment', 'POST', { amount });
            await load();
          }, 'Đã ghi nhận tiền thực thu.');
        }}>
          <label>Thực thu (VNĐ)<input name="amount" inputMode="numeric" maxLength={13} placeholder="Ví dụ 100.000" required /></label>
          <button>Lưu</button>
        </form>
      </details>;
    }} /> : <p role="status">Đang tải lịch sử…</p>}
  </section>;
}

function AppointmentList({ manager, services, staff, run }) {
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState({});
  const [assignment, setAssignment] = useState(null);
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState(null);
  const [newService, setNewService] = useState('');
  async function load(values) {
    const params = new URLSearchParams(Object.entries({ ...values, list: 'active' }).filter(([, value]) => value));
    setRows(await api('/staff/appointments?' + params));
  }
  useEffect(() => { run(() => load({})); }, []);
  return <>
    <form className="form-row" onSubmit={event => {
      event.preventDefault();
      const selected = fields(event.currentTarget);
      setView(null);
      setFilter(selected);
      run(() => load(selected));
    }}>
      <label>Ngày<input type="date" name="day" /></label>
      <label>Trạng thái<select name="status"><option value="">Tất cả</option>{Object.entries(statusLabel).filter(([status]) => !['completed', 'cancelled'].includes(status) && (manager || status !== 'pending')).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
      {manager && <>
        <label>Dịch vụ<select name="serviceId"><option value="">Tất cả</option>{services.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
        <label>Nhân viên<select name="staffId"><option value="">Tất cả</option>{staff.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
      </>}
      <button>Lọc</button>
    </form>
    <CalendarControls onSelect={(range) => {
      setView(range); setFilter(range);
      run(() => load(range));
    }} />
    {view && <CalendarRange from={view.from} to={view.to} rows={rows}
      describe={item => clock(item.time) + ' · ' + item.serviceName + ' · ' + statusLabel[item.status]} />}
    {manager && <button type="button" className="secondary" onClick={() => setCreating(!creating)}>{creating ? 'Đóng tạo lịch' : 'Tạo lịch tại Spa'}</button>}
    {manager && creating && <Booking channel="admin" services={services.filter(item => item.active)} serviceId={newService} setServiceId={setNewService} onSaved={() => run(() => load(filter))} />}
    <AppointmentTable rows={rows} renderActions={item => <>
      <div>{item.serviceName} · {statusLabel[item.status]}</div>
      <small>{item.staffName}{item.note ? ' · ' + item.note : ''}</small>
      {manager && ['pending', 'confirmed'].includes(item.status) && <button type="button" className="secondary" onClick={() => setAssignment(assignment === item._id ? null : item._id)}>Phân công / đổi giờ</button>}
      {assignment === item._id && <form className="details" onSubmit={event => {
        event.preventDefault();
        const values = fields(event.currentTarget);
        const time = Date.parse(values.day + 'T' + values.time + ':00+07:00');
        run(async () => {
          await api('/appointments/' + item._id + '/assignment', 'PATCH', { ...values, time });
          setAssignment(null);
          await load(filter);
        }, 'Đã phân công và xác nhận lịch.');
      }}>
        <label>Nhân viên<select name="staffId" required defaultValue={item.staffId}>
          {staff.filter(person => person.active).map(person => <option key={person._id} value={person._id}>{person.name}</option>)}
        </select></label>
        <label>Ngày<input type="date" name="day" defaultValue={item.day} required /></label>
        <label>Giờ<input type="time" name="time" defaultValue={clock(item.time)} required /></label>
        <button>Lưu phân công</button>
      </form>}
      <div className="actions">
        {[
          item.status === 'confirmed' && ['serving', 'Tiếp nhận'],
          item.status === 'serving' && ['completed', 'Hoàn tất'],
          manager && ['pending', 'confirmed'].includes(item.status) && ['cancelled', 'Hủy lịch']
        ].filter(Boolean).map(([status, label]) => <button key={status} onClick={() => {
          const reason = status === 'cancelled' ? window.prompt('Lý do hủy lịch', '') : '';
          if (reason === null) return;
          run(async () => {
            await api('/appointments/' + item._id + '/status', 'PATCH', { status, reason });
            await load(filter);
          }, 'Đã cập nhật lịch hẹn.');
        }}>{label}</button>)}
      </div>
    </>} />
  </>;
}

const minutes = value => {
  const [hours, mins] = String(value).split(':').map(Number);
  return hours * 60 + mins;
};
const displayMinute = value => String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');

function staffName(staff, key) {
  return staff.find(person => person._id === key)?.name || key;
}

function WorkScheduleGroups({ records, staff, workDay, select }) {
  const tomorrow = new Date(Date.parse(workDay + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
  return <div className="work-schedule-groups">
    {[[workDay, 'Hôm nay'], [tomorrow, 'Ngày mai']].map(([day, label]) => {
      const shifts = records.filter(shift => shift.day === day).sort((a, b) => a.from - b.from || a.staffId.localeCompare(b.staffId));
      return <section className="work-schedule-day" key={day}>
        <h3>{label} <time dateTime={day}>{day.split('-').reverse().join('/')}</time></h3>
        {shifts.length ? <div className="record-list">{shifts.map(shift =>
          <button className="secondary" type="button" key={shift._id} onClick={() => select(shift)}>
            {staffName(staff, shift.staffId)} · {displayMinute(shift.from)}–{displayMinute(shift.to)}
          </button>)}</div> : <p>Chưa có ca làm.</p>}
      </section>;
    })}
  </div>;
}

function PastWorkSchedules({ records, staff, workDay }) {
  const past = records.filter(shift => shift.day < workDay)
    .sort((a, b) => b.day.localeCompare(a.day) || a.from - b.from || a.staffId.localeCompare(b.staffId));
  return <section className="work-schedule-history">
    <h3>Lịch làm việc đã qua</h3>
    {!past.length ? <p>Chưa có ca làm đã qua.</p> :
      <div className="admin-table-wrap appointments-table-wrap">
        <table className="admin-table appointments-table work-schedule-table">
          <thead><tr><th scope="col">Ngày làm</th><th scope="col">Nhân viên</th><th scope="col">Bắt đầu</th><th scope="col">Kết thúc</th><th scope="col">Dịch vụ đã hoàn thành</th></tr></thead>
          <tbody>{past.map(shift => <tr key={shift._id}>
            <th scope="row"><time dateTime={shift.day}>{shift.day.split('-').reverse().join('/')}</time></th>
            <td>{staffName(staff, shift.staffId)}</td><td>{displayMinute(shift.from)}</td><td>{displayMinute(shift.to)}</td>
            <td>{shift.completedServices ?? 0}</td>
          </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}

function Manage({ type, records, staff, services, run, reload }) {
  const [editing, setEditing] = useState(null);
  const record = editing || {};
  const [history, setHistory] = useState(null);
  const [workDay, setWorkDay] = useState(today);
  useEffect(() => {
    if (type !== 'schedules') return;
    const refresh = () => setWorkDay(today());
    const nextMidnight = Date.parse(workDay + 'T00:00:00+07:00') + 86400000;
    const timer = window.setTimeout(refresh, Math.max(0, nextMidnight - Date.now()));
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [type, workDay]);
  function select(item) {
    setEditing(item);
    setHistory(null);
  }
  function save(event) {
    event.preventDefault();
    const values = fields(event.currentTarget);
    if (record._id) values._id = record._id;
    if (type === 'services') {
      values.duration = Number(values.duration);
      values.price = Number(values.price);
      values.tiers = values.tiers.trim() ? values.tiers.split('/').map(value => Number(value.trim())) : [];
      for (const key of ['priceMax', 'packagePrice', 'sessions', 'bonus']) {
        if (values[key] === '') delete values[key];
        else values[key] = Number(values[key]);
      }
      values.active = values.active === 'on';
    }
    if (type === 'staff') {
      values.active = values.active === 'on';
      if (values.limitSkills === 'on') values.skills = new FormData(event.currentTarget).getAll('skills');
      else if (record.skills) values.skills = null;
      values.experienceYears = values.experienceYears === '' ? null : Number(values.experienceYears);
    }
    if (type === 'schedules') {
      values.from = minutes(values.from);
      values.to = minutes(values.to);
      const sameShift = record.staffId === values.staffId && record.day === values.day;
      values.breaks = sameShift ? (record.breaks || []).map(pause => ({
        from: Math.max(pause.from, values.from),
        to: Math.min(pause.to, values.to)
      })).filter(pause => pause.from < pause.to) : [];
    }
    if (type === 'customers') values._id = values.phone;
    run(async () => {
      await api('/manage/' + type, 'PUT', values);
      await reload();
      select(null);
    }, 'Đã lưu.');
  }
  return <>
    {type === 'schedules' ? <WorkScheduleGroups records={records} staff={staff} workDay={workDay} select={select} /> : <div className="record-list">
      {records.map(item => <button type="button" className="secondary" key={item._id} onClick={() => select(item)}>
        {item.name || (item.day + ' · ' + (staff.find(person => person._id === item.staffId)?.name || item.staffId))}
        {item.active === false ? ' (đã ẩn)' : ''}
        {type === 'staff' && (item.position || item.experienceYears != null) && <small className="staff-record-summary">
          {[item.position, item.experienceYears != null && item.experienceYears + ' năm kinh nghiệm'].filter(Boolean).join(' · ')}
        </small>}
      </button>)}
    </div>}
    <h3>{record._id ? 'Chỉnh sửa' : 'Thêm mới'}</h3>
    {record._id && <div className="actions">
      <button className="secondary" onClick={() => select(null)}>Tạo bản ghi mới</button>
      {type === 'staff' && <button className="danger" onClick={() => {
        if (!window.confirm('Xóa nhân viên ' + record.name + '? Ca làm sẽ bị xóa, tài khoản bị vô hiệu hóa và lịch sử lịch hẹn được giữ lại.')) return;
        run(async () => {
          await api('/manage/staff/' + encodeURIComponent(record._id), 'DELETE');
          select(null);
          await reload();
        }, 'Đã xóa nhân viên.');
      }}>Xóa nhân viên</button>}
    </div>}
    {type === 'customers' && record._id && <button type="button" onClick={() => run(async () => setHistory(await api('/manage-customers/' + record._id + '/history')))}>Xem lịch sử khách hàng</button>}
    {history && <><p>Đã sử dụng dịch vụ {history.filter(item => item.status === 'completed').length} lần.</p>
      <ul>{history.map(item => <li key={item._id}>{item.serviceName} · {item.day} · {statusLabel[item.status]}</li>)}</ul>
    </>}
    <form key={record._id || 'new'} className="details" onSubmit={save}>
      {type !== 'schedules' && <label>{type === 'services' ? 'Tên dịch vụ' : 'Họ và tên'}<input name="name" required defaultValue={record.name || ''} /></label>}
      {type === 'services' && <>
        <label>Danh mục<select name="category" defaultValue={record.category || catalog.find(group => group.items.some(item => item._id === record._id))?.id || ''}>
          <option value="">Danh mục hiện có / Dịch vụ khác</option>
          {catalog.map(group => <option key={group.id} value={group.id}>{group.label}</option>)}
        </select></label>
        <label>Ảnh dịch vụ (URL HTTPS)<input name="image" defaultValue={record.image || ''} /></label>
        <div className="form-row">{[['priceMax', 'Mức giá cao nhất'], ['packagePrice', 'Giá liệu trình'], ['sessions', 'Số buổi'], ['bonus', 'Buổi tặng']].map(([key, label]) =>
          <label key={key}>{label}<input type="number" min="0" name={key} defaultValue={record[key] ?? ''} /></label>)}</div>
        <label>Các mức giá (VNĐ, cách nhau bằng /)<input name="tiers" defaultValue={record.tiers?.join(" / ") || ''} /></label>
        <label>Ưu đãi<input name="offer" defaultValue={record.offer || ''} /></label>
        <label>Mô tả<textarea name="description" defaultValue={record.description || ''} /></label>
        <div className="form-row"><label>Thời lượng (phút)<input name="duration" type="number" required min="15" max="480" step="15" defaultValue={record.duration || 30} /></label>
        <label>Giá (VNĐ)<input name="price" type="number" required min="0" defaultValue={record.price ?? 0} /></label></div>
      </>}
      {type === 'staff' && <>
        <div className="form-row">
          <label>Số điện thoại<input type="tel" name="phone" maxLength={25} defaultValue={record.phone || ''} /></label>
          <label>Email<input type="email" name="email" maxLength={254} defaultValue={record.email || ''} /></label>
        </div>
        <div className="form-row">
          <label>Chức danh<input name="position" maxLength={120} defaultValue={record.position || ''} /></label>
          <label>Số năm kinh nghiệm<input type="number" name="experienceYears" min={0} max={80} step={1} defaultValue={record.experienceYears ?? ''} /></label>
        </div>
        <details><summary>Chuyên môn theo dịch vụ</summary>
          <label className="check"><input type="checkbox" name="limitSkills" defaultChecked={Boolean(record.skills)} />Giới hạn theo danh sách chọn</label>
          {services.map(item => <label className="check" key={item._id}><input type="checkbox" name="skills" value={item._id} defaultChecked={record.skills?.includes(item._id)} />{item.name}</label>)}
        </details>
        <label>Mô tả kinh nghiệm<textarea name="experience" maxLength={1500} rows={4} defaultValue={record.experience || ''} /></label>
      </>}
      {['services', 'staff'].includes(type) && <label className="check"><input type="checkbox" name="active" defaultChecked={record.active !== false} />Đang hoạt động</label>}
      {type === 'schedules' && <>
        <div className="form-row"><label>Nhân viên<select name="staffId" required defaultValue={record.staffId || ''}>
          <option value="">Chọn nhân viên</option>{staff.map(item => <option value={item._id} key={item._id}>{item.name}</option>)}
        </select></label><label>Ngày làm<input name="day" type="date" required defaultValue={record.day || workDay} /></label></div>
        <div className="form-row"><label>Bắt đầu<input name="from" required type="time" step="900" defaultValue={displayMinute(record.from ?? 540)} /></label>
        <label>Kết thúc<input name="to" required type="time" step="900" defaultValue={displayMinute(record.to ?? 1080)} /></label></div>
      </>}
      {type === 'customers' && <><label>Số điện thoại<input name="phone" type="tel" required readOnly={Boolean(record._id)} defaultValue={record._id || ''} /></label>
        <label>Ghi chú<textarea name="note" defaultValue={record.note || ''} /></label></>}
      <button>Lưu</button>
    </form>
    {type === 'schedules' && <PastWorkSchedules records={records} staff={staff} workDay={workDay} />}
  </>;
}

function Accounts({ staff, run }) {
  const [accounts, setAccounts] = useState(null);
  const [pending, setPending] = useState(false);
  async function load() {
    setAccounts(await api('/manage-accounts'));
  }
  useEffect(() => { run(load); }, []);

  async function changeAccount(operation, message) {
    setPending(true);
    try {
      await run(async () => {
        await operation();
        await load();
      }, message);
    } finally {
      setPending(false);
    }
  }

  return <>
    {accounts && <div className="cards">{accounts.map(account => {
      const employee = staff.find(item => item._id === account.staffId);
      return <article key={account.username}>
        <h3>{account.username}</h3>
        <p>{account.role === 'manager' ? 'Quản trị viên' : employee?.name || 'Nhân viên'}</p>
        <p>{account.active ? 'Đang hoạt động' : 'Đã khóa'}</p>
        {account.role === 'staff' && (account.active || employee) && <button type="button" className="secondary" disabled={pending}
          onClick={() => changeAccount(() => api('/manage-accounts/' + encodeURIComponent(account.username), 'PATCH', { active: !account.active }),
            account.active ? 'Đã khóa tài khoản nhân viên.' : 'Đã mở lại tài khoản nhân viên.')}>
          {account.active ? 'Khóa tài khoản' : 'Mở lại tài khoản'}
        </button>}
      </article>;
    })}</div>}
    <h3>Cấp tài khoản nhân viên</h3>
    <form className="details" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = fields(form);
      changeAccount(async () => { await api('/manage-accounts', 'POST', data); form.reset(); }, 'Đã cấp tài khoản nhân viên.');
    }}>
      <label>Nhân viên<select name="staffId" required><option value="">Chọn nhân viên</option>{staff.map(item => <option value={item._id} key={item._id}>{item.name}</option>)}</select></label>
      <label>Tên đăng nhập<input name="username" required /></label>
      <label>Mật khẩu cấp ban đầu<input name="password" type="password" required minLength={10} autoComplete="new-password" /></label>
      <button disabled={pending}>Cấp tài khoản</button>
    </form>
  </>;
}

function Profile({ user, setUser, googleId, run }) {
  const [link, setLink] = useState(false);
  const [password, setPassword] = useState('');
  const [showLinkPassword, setShowLinkPassword] = useState(false);
  return <>
    <form className="details" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = fields(form);
      run(async () => { await api('/auth/change-password', 'POST', data); form.reset(); }, 'Đã đổi mật khẩu.');
    }}>
      <label>Mật khẩu hiện tại<input name="current" type="password" required autoComplete="current-password" /></label>
      <label>Mật khẩu mới<input name="password" type="password" required minLength={10} autoComplete="new-password" /></label>
      <button>Đổi mật khẩu</button>
    </form>
    {googleId && <div className="details">
      <strong>{user.googleLinked ? 'Google đã liên kết' : 'Liên kết tài khoản Google'}</strong>
      <form className="form-row" onSubmit={event => {
        event.preventDefault();
        setPassword(fields(event.currentTarget).linkPassword);
        setLink(true);
      }}>
        <label>Mật khẩu tài khoản nội bộ<input name="linkPassword" type={showLinkPassword ? 'text' : 'password'} required autoComplete="current-password" onInput={() => { setLink(false); setPassword(''); }} /></label>
        <button type="submit">Tiếp tục</button>
      </form>
      <label className="check"><input type="checkbox" checked={showLinkPassword} onChange={event => setShowLinkPassword(event.target.checked)} />Hiện mật khẩu liên kết</label>
      {link && <GoogleButton clientId={googleId} onCredential={credential => run(async () => {
        setUser(await api('/auth/google/link', 'POST', { credential, password }));
        setPassword('');
        setLink(false);
      }, 'Đã liên kết tài khoản Google.')} />}
    </div>}
  </>;
}

function Stats({ run }) {
  const [rows, setRows] = useState(null);
  const [overview, setOverview] = useState(null);
  return <>
    <form className="form-row" onSubmit={event => {
      event.preventDefault();
      const params = new URLSearchParams(fields(event.currentTarget));
      run(async () => {
        const [counts, totals] = await Promise.all([api('/stats?' + params), api('/stats/overview?' + params)]);
        setRows(counts); setOverview(totals);
      });
    }}>
      <label>Từ ngày<input name="from" required type="date" defaultValue={today()} /></label>
      <label>Đến ngày<input name="to" required type="date" defaultValue={today()} /></label>
      <button>Xem thống kê</button>
    </form>
    {overview && <>
      <p>{overview.customers} khách hàng · {overview.staff} nhân viên · {overview.services} dịch vụ</p>
      <p>Doanh thu thực tế <strong>{money(overview.revenue)}</strong></p>
      <StatsBars title="Lịch hẹn theo ngày" rows={overview.daily} field="count" />
      <StatsBars title="Doanh thu theo ngày" rows={overview.payments} field="revenue" />
      <StatsBars title="Dịch vụ được đặt nhiều" rows={overview.popular} field="count" />
    </>}
    {rows && <><p>Tổng số lịch hẹn <strong>{rows.reduce((sum, item) => sum + item.count, 0)}</strong></p>
      <ul>{rows.map(item => <li key={item._id.service + ':' + item._id.status}>{item._id.service} · {statusLabel[item._id.status]} · {item.count} lịch</li>)}</ul></>}
  </>;
}

function StatsBars({ title, rows, field }) {
  const max = Math.max(1, ...rows.map(row => row[field]));
  return <section><h3>{title}</h3>{rows.length ? <ul>{rows.map(row => <li key={row._id}>
    {row._id} · {field === 'revenue' ? money(row[field]) : row[field]} <meter min="0" max={max} value={row[field]} />
  </li>)}</ul> : <p>Chưa có dữ liệu.</p>}</section>;
}

const calendarDay = date => date.toISOString().slice(0, 10);

function CalendarControls({ onSelect }) {
  return <form className="form-row" onSubmit={event => {
    event.preventDefault();
    const { date, mode } = fields(event.currentTarget);
    const first = new Date(date + 'T00:00:00Z');
    const last = new Date(first);
    if (mode === 'week') {
      first.setUTCDate(first.getUTCDate() - (first.getUTCDay() + 6) % 7);
      last.setTime(+first + 6 * 86400000);
    }
    if (mode === 'month') {
      first.setUTCDate(1);
      last.setUTCMonth(last.getUTCMonth() + 1, 0);
    }
    onSelect({ from: calendarDay(first), to: calendarDay(last) });
  }}>
    <label>Chế độ lịch<select name="mode" defaultValue="week"><option value="day">Ngày</option><option value="week">Tuần</option><option value="month">Tháng</option></select></label>
    <label>Mốc lịch<input name="date" type="date" defaultValue={today()} required /></label>
    <button>Xem lịch</button>
  </form>;
}

function CalendarRange({ from, to, rows, describe }) {
  const first = new Date(from + 'T00:00:00Z');
  const end = Date.parse(to + 'T00:00:00Z');
  const dates = [];
  for (let time = +first; time <= end && dates.length < 32; time += 86400000) dates.push(calendarDay(new Date(time)));
  return <div className="office-calendar" aria-label="Lịch theo ngày">
    {dates.map(day => <div key={day}>
      <strong>{day.split('-').reverse().join('/')}</strong>
      <ul>{rows.filter(item => item.day === day).map(item => <li key={item._id}>{describe(item)}</li>)}</ul>
    </div>)}
  </div>;
}

function PersonalSchedule({ run }) {
  const [rows, setRows] = useState(null);
  const [range, setRange] = useState({ from: today(), to: today() });
  function load(values) {
    setRange(values);
    return run(async () => setRows(await api('/staff/schedules?' + new URLSearchParams(values))));
  }
  useEffect(() => { load({ from: today(), to: today() }); }, []);
  return <>
    <CalendarControls onSelect={load} />
    {rows && <CalendarRange {...range} rows={rows} describe={row => displayMinute(row.from) + ' – ' + displayMinute(row.to)} />}
    {rows?.length === 0 && <p>Chưa có ca làm trong khoảng này.</p>}
  </>;
}

function SpaProfile({ run }) {
  const [item, setItem] = useState(null);
  const [messages, setMessages] = useState(null);
  useEffect(() => { run(async () => setItem(await api('/spa'))); }, []);
  if (!item) return <p>Đang tải thông tin Spa.</p>;
  return <><form className="details" onSubmit={event => {
    event.preventDefault();
    const data = fields(event.currentTarget);
    run(() => api('/spa', 'PUT', { ...data, open: data.open ? minutes(data.open) : null, close: data.close ? minutes(data.close) : null }), 'Đã cập nhật thông tin Spa.');
  }}>
    {[['name', 'Tên Spa'], ['address', 'Địa chỉ'], ['phone', 'Hotline'], ['mapLocation', 'Vị trí Google Maps (địa chỉ hoặc tọa độ)'], ['logo', 'Logo (URL HTTPS)'], ['image', 'Ảnh banner (URL HTTPS)']].map(([key, label]) =>
      <label key={key}>{label}<input name={key} defaultValue={item[key] || (key === 'name' ? 'Lan Anh Spa' : '')} required={['name', 'address', 'phone'].includes(key)} /></label>)}
    <label>Giới thiệu<textarea name="intro" maxLength={1500} defaultValue={item.intro || ''} /></label>
    <label>Phương châm hoạt động<textarea name="philosophy" maxLength={1500} defaultValue={item.philosophy || ''} /></label>
    <label>Giá trị hướng đến<textarea name="valuesText" maxLength={1500} defaultValue={item.valuesText || ''} /></label>
    <label>Giờ mở<input name="open" type="time" defaultValue={Number.isInteger(item.open) ? displayMinute(item.open) : ''} /></label>
    <label>Giờ đóng<input name="close" type="time" defaultValue={Number.isInteger(item.close) ? displayMinute(item.close) : ''} /></label>
    <button>Lưu thông tin Spa</button>
  </form>
  <section>
    <h3>Lời nhắn liên hệ</h3>
    <button type="button" className="secondary" onClick={() => run(async () => setMessages(await api('/contact-messages')))}>Tải lời nhắn gần đây</button>
    {messages?.length === 0 && <p>Chưa có lời nhắn.</p>}
    {messages?.map(item => <article key={item._id} className="details">
      <strong>{item.name} · {item.phone}</strong>
      <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</time>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.message}</p>
    </article>)}
  </section>
  </>;
}

function KnowledgeDocuments({ run }) {
  const [data, setData] = useState(null);
  const [item, setItem] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = async () => setData(await api('/knowledge-documents'));
  useEffect(() => { run(load); }, []);
  return <section>
    <h3>Tài liệu do Spa quản lý</h3><p>Chỉ mục Vector Search: {data?.index || 'Đang kiểm tra'}</p>
    <button className="secondary" type="button" onClick={() => setItem({})}>Thêm tài liệu</button>
    {data?.documents.map(doc => <button className="secondary" type="button" key={doc._id} onClick={() => setItem(doc)}>{doc.title} · {doc.chunks} đoạn</button>)}
    {item && <form className="details" key={item._id || 'new'} onSubmit={async event => {
      event.preventDefault();
      const values = fields(event.currentTarget);
      setBusy(true);
      try {
        await run(async () => {
          await api('/knowledge-documents', 'PUT', { ...values, _id: item._id });
          await load();
          setItem(null);
        }, 'Đã lưu tài liệu và vector.');
      } finally { setBusy(false); }
    }}>
      {[['title', 'Tiêu đề'], ['section', 'Danh mục'], ['source', 'Nguồn']].map(([key, label]) =>
        <label key={key}>{label}<input name={key} required defaultValue={item[key] || ''} /></label>)}
      <label>Nội dung<textarea required name="content" maxLength={30000} defaultValue={item.content || ''} /></label>
      <button disabled={busy}>{busy ? 'Đang tạo embedding…' : 'Lưu và tạo embedding'}</button>
      {item._id && <button type="button" className="secondary" disabled={busy} onClick={() => {
        if (window.confirm('Xóa tài liệu và toàn bộ đoạn tri thức?')) run(async () => {
          await api('/knowledge-documents/' + item._id, 'DELETE');
          await load(); setItem(null);
        }, 'Đã xóa tài liệu.');
      }}>Xóa tài liệu</button>}
    </form>}
  </section>;
}

function OfficeLogin({ googleId, signingIn, notice, signIn }) {
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  function submit(event) {
    event.preventDefault();
    const { username, password } = fields(event.currentTarget);
    const login = username.trim();
    if (!/^[a-z0-9-]{1,80}$/i.test(login) || !password) {
      setError('Vui lòng kiểm tra tên đăng nhập và mật khẩu.');
      return;
    }
    setError('');
    signIn('/auth/login', { username: login, password });
  }

  const feedback = error || notice?.text;
  return <section className="login-shell" aria-labelledby="office-login-title">
    <aside className="login-visual">
      <img className="login-photo" src="/spa/home-interior.webp" alt="Sảnh lễ tân Lan Anh Spa" width="583" height="198" />
      <div className="login-brand">
        <img src="/spa/home-logo.webp" alt="" width="100" height="58" />
        <strong>Lan Anh Spa</strong>
      </div>
      <div className="login-intro">
        <h2>Hệ thống quản lý Spa</h2>
        <p>Quản lý dịch vụ, lịch làm việc và lịch hẹn của khách hàng trong cùng một hệ thống.</p>
      </div>
    </aside>
    <div className="login">
      <a className="login-home" href="/"><span aria-hidden="true">←</span> Quay về trang chủ</a>
      <h1 id="office-login-title">Đăng nhập</h1>
      <p>Sử dụng tài khoản nội bộ được Spa cấp.</p>
      <form className="details" onSubmit={submit} aria-busy={signingIn}>
        <label>Tên đăng nhập<input name="username" required maxLength={80} autoComplete="username" autoCapitalize="none"
          spellCheck={false} placeholder="Nhập tên đăng nhập" readOnly={signingIn} /></label>
        <label htmlFor="office-password">Mật khẩu</label>
        <div className="login-password">
          <input id="office-password" name="password" type={visible ? 'text' : 'password'} required maxLength={128}
            autoComplete="current-password" placeholder="Nhập mật khẩu" readOnly={signingIn} />
          <button className="login-eye" type="button" aria-controls="office-password" aria-pressed={visible}
            aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setVisible(value => !value)}>
            <span aria-hidden="true" />
          </button>
        </div>
        {feedback && <p className="error login-error" role="alert">{feedback}</p>}
        <button className="login-submit" type="submit" disabled={signingIn}>
          {signingIn && <span className="login-spinner" aria-hidden="true" />}
          {signingIn ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
      </form>
      {googleId && <div className="login-google">
        <p className="login-divider"><span>Hoặc</span></p>
        <GoogleButton clientId={googleId} onCredential={credential => { setError(''); signIn('/auth/google', { credential }); }} />
      </div>}
    </div>
  </section>;
}

export function Office() {
  const [user, setUser] = useState(undefined);
  const [googleId, setGoogleId] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [selectedTab, setTab] = useState('overview');
  const [notice, setNotice] = useState(null);
  const [records, setRecords] = useState({});
  const [knowledge, setKnowledge] = useState([]);
  const manager = user?.role === 'manager';
  const tab = !manager && selectedTab === 'overview' ? 'appointments' : selectedTab;
  const select = key => { setTab(key); setNotice(null); };
  async function run(operation, success) {
    setNotice(null);
    try {
      await operation();
      if (success) setNotice({ text: success });
    } catch (error) { setNotice({ text: error.message, error: true }); }
  }
  useEffect(() => {
    const controller = new AbortController();
    api('/auth/me', 'GET', undefined, controller.signal).then(setUser).catch(() => { if (!controller.signal.aborted) setUser(null); });
    api('/config', 'GET', undefined, controller.signal).then(settings => setGoogleId(settings.googleClientId)).catch(() => {});
    return () => controller.abort();
  }, []);
  async function signIn(path, data) {
    if (signingIn) return;
    setSigningIn(true);
    try {
      await run(async () => {
        try {
          await api(path, 'POST', data);
        } catch (error) {
          if (path === '/auth/google' && error.status === 401 && error.message === 'Thông tin đăng nhập không hợp lệ.') {
            throw new Error('Google này chưa liên kết với tài khoản nội bộ đang hoạt động. Hãy đăng nhập bằng tài khoản spa, rồi vào Tài khoản cá nhân để liên kết Google.');
          }
          throw error;
        }
        try {
          setUser(await api('/auth/me'));
        } catch (error) {
          if (error.status !== 401) throw error;
          throw new Error('Trình duyệt không lưu phiên đăng nhập. Hãy cho phép cookie của trang rồi thử lại.');
        }
      });
    } finally {
      setSigningIn(false);
    }
  }
  async function reload() {
    const types = ['services','staff','schedules','customers'];
    const data = await Promise.all(types.map(type => api('/manage/' + type)));
    setRecords(Object.fromEntries(types.map((type, index) => [type, data[index]])));
  }
  useEffect(() => { if (manager) run(reload); }, [manager]);
  useEffect(() => {
    if (manager && tab === 'schedules') run(async () => {
      const schedules = await api('/manage/schedules');
      setRecords(previous => ({ ...previous, schedules }));
    });
  }, [manager, tab]);
  const loadKnowledge = async () => setKnowledge(await api('/manage-knowledge'));
  useEffect(() => { if (manager && tab === 'knowledge') run(loadKnowledge); }, [manager, tab]);
  return <main className={manager ? "office office-dashboard admin-dashboard" : user ? "office office-dashboard" : "office office-auth"}>
    {user && !manager && <div className="office-heading"><p>Lan Anh Spa</p><h1>Quản lý spa</h1></div>}
    {notice && user && !manager && <p className={notice.error ? 'error' : 'notice'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    {user === undefined ? <p className="office-session-loading" role="status">Đang kiểm tra phiên đăng nhập…</p> : !user ?
      <OfficeLogin googleId={googleId} signingIn={signingIn} notice={notice} signIn={signIn} /> : <>
      {!manager && <div className="office-user"><div><span className="office-avatar" aria-hidden="true">{user.username[0].toUpperCase()}</span><p><strong>{user.username}</strong><span>Nhân viên</span></p></div>
        <button className="secondary" onClick={() => run(async () => { await api('/auth/logout', 'POST'); setUser(null); setTab('overview'); setRecords({}); })}>Đăng xuất</button>
      </div>}
      <div className="office-layout">
        <aside className={manager ? 'admin-sidebar' : undefined}>
          {manager && <div className="admin-brand"><img src="/spa/home-logo.webp" alt="" width="45" height="26" /><div><strong>Lan Anh Spa</strong><span>Quản trị</span></div></div>}
          <div className="tabs" role="group" aria-label="Chức năng nội bộ">
            {(manager ? Object.keys(tabs).filter(key => key !== 'personalSchedule') : ['appointments', 'personalSchedule', 'profile']).map(key =>
              <button key={key} type="button" aria-pressed={tab === key} onClick={() => select(key)}>{tabs[key]}</button>)}
          </div>
          {manager && <a className="admin-back" href="#">← Trang khách hàng</a>}
        </aside>
        <section className="office-panel">
          {manager ? <header className="admin-page-heading">
            <h1>{tab === 'overview' ? 'Tổng quan hệ thống' : tabs[tab]}</h1>
            <div className="admin-user"><span className="office-avatar" aria-hidden="true">{user.username[0].toUpperCase()}</span><strong>{user.username}</strong>
              <button className="secondary" onClick={() => run(async () => { await api('/auth/logout', 'POST'); setUser(null); setTab('overview'); setRecords({}); })}>Đăng xuất</button>
            </div>
          </header> : <h2>{tabs[tab]}</h2>}
          {notice && manager && <p className={notice.error ? 'error' : 'notice'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
          {manager && tab === 'overview' && <AdminOverview select={select} />}
          {manager && tab === 'categories' && <AdminCategories select={select} run={run} />}
        {!manager && tab === 'personalSchedule' && <PersonalSchedule run={run} />}
        {manager && tab === 'spa' && <SpaProfile run={run} />}
        {tab === 'appointments' && <AppointmentList manager={manager} services={records.services || []} staff={records.staff || []} run={run} />}
        {manager && tab === 'customers' && <>
          <CustomerAppointmentHistory run={run} />
          <details className="customer-management"><summary>Quản lý hồ sơ khách hàng</summary>
            <Manage type="customers" records={records.customers || []} staff={records.staff || []}
              services={records.services || []} run={run} reload={reload} />
          </details>
        </>}
        {manager && ['services','staff','schedules'].includes(tab) && <Manage key={tab} type={tab} records={records[tab] || []}
          staff={records.staff || []} services={records.services || []} run={run} reload={reload} />}
        {manager && tab === 'accounts' && <Accounts staff={records.staff || []} run={run} />}
        {manager && tab === 'knowledge' && <>
          <KnowledgeDocuments run={run} />
          {!knowledge.length && <p>Chưa có dữ liệu giáo trình đã nhập.</p>}
          <div className="cards">{knowledge.map(item => <article key={item._id}><h3>{item.title}</h3><p>{item.source} · {item.section}</p>
            <button className="secondary" onClick={() => run(async () => {
              await api('/manage-knowledge/' + item._id, 'PATCH', { active: !item.active }); await loadKnowledge();
            }, 'Đã cập nhật trạng thái.')}>{item.active ? 'Ẩn nội dung' : 'Công bố lại'}</button>
          </article>)}</div>
        </>}
        {manager && tab === 'stats' && <Stats run={run} />}
        {tab === 'profile' && <Profile user={user} setUser={setUser} googleId={googleId} run={run} />}
      </section></div>
    </>}
  </main>;
}

