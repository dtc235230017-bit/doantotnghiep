import React, { useEffect, useState } from 'react';
import { api, money } from './api.js';
import { telephoneHref, displayTelephone } from './spa-profile.js';
import './services.css';

export const servicePrice = item => item.tiers?.length ? item.tiers.map(money).join(' / ')
  : item.priceMax ? money(item.price) + ' – ' + money(item.priceMax) : money(item.price);

export function ServiceGroups({ home = false }) {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api('/service-groups', 'GET', undefined, controller.signal).then(setGroups).catch(err => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, [retry]);
  return <section id={home ? 'dich-vu' : undefined} className="services-section" aria-labelledby="service-list-title">
    <h2 id="service-list-title">Dịch vụ của chúng tôi</h2>
    <img className="services-lotus" src="/spa/home-lotus.webp" alt="" width="24" height="20" />
    {error ? <><p className="error" role="alert">{error}</p><button type="button" className="secondary" onClick={() => { setError(''); setRetry(n => n + 1); }}>Tải lại danh mục</button></>
      : groups === null ? <p role="status">Đang tải dịch vụ…</p>
      : !groups.length ? <p>Hiện chưa có nhóm dịch vụ.</p>
      : <div className="service-group-grid">
        {groups.map(group => <article className="service-group-card" key={group.id}>
          <img src={group.image} alt="" width="320" height="180" loading="lazy" />
          <div><h3>{group.label}</h3><p>{group.description}</p>
            <a className="button" href={'/dich-vu/' + group.id} aria-label={'Xem chi tiết ' + group.label}>Xem chi tiết <span aria-hidden="true">→</span></a>
          </div>
        </article>)}
      </div>}
  </section>;
}

function PriceTable({ title, items, packageTable = false }) {
  if (!items.length) return null;
  const offers = packageTable || items.some(item => item.offer);
  return <table className="group-price-table">
    <caption>{title}</caption>
    <thead><tr><th scope="col">Dịch vụ</th><th scope="col">Giá niêm yết</th>{offers && <th scope="col">Ưu đãi</th>}</tr></thead>
    <tbody>{items.map(item => {
      const packageNote = (item.sessions || 10) + ' buổi' + ((item.bonus ?? 5) > 0 ? ' · Tặng ' + (item.bonus ?? 5) + ' buổi' : '');
      return <tr key={item._id}>
        <th scope="row">{item.name}
          {item.bookable && <a href={'/dat-lich?dich-vu=' + encodeURIComponent(item._id) + (packageTable ? '&hinh-thuc=lieu-trinh' : '')}>Đặt lịch</a>}
        </th>
        <td>{packageTable ? money(item.packagePrice) : servicePrice(item)}</td>
        {offers && <td>{packageTable ? packageNote : item.sessions > 0 || item.bonus > 0
          ? [item.sessions > 0 && item.sessions + ' buổi', item.bonus > 0 && 'Tặng ' + item.bonus + ' buổi', item.offer].filter(Boolean).join(' · ')
          : item.offer || '—'}</td>}
      </tr>;
    })}</tbody>
  </table>;
}

const tableTitles = {
  'goi-dau': 'Bảng giá gội đầu · Buổi lẻ', 'combo-goi-dau': 'Combo gội đầu',
  'cham-soc-da': 'Bảng giá chăm sóc da', 'peel-da': 'Bảng giá peel da',
  'lieu-trinh-da': 'Bảng giá liệu trình da', 'triet-long': 'Bảng giá triệt lông · Buổi lẻ'
};

export function ServiceGroupDetail({ slug, spa, openChat }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api('/service-groups/' + encodeURIComponent(slug), 'GET', undefined, controller.signal)
      .then(setData).catch(err => { if (!controller.signal.aborted) setError(err); });
    return () => controller.abort();
  }, [slug, retry]);
  const group = data?.group;
  const packages = data?.tables.flatMap(table => table.id === 'triet-long' ? table.items.filter(item => item.packagePrice > 0) : []);
  return <main className="service-detail-page">
    <div className="service-breadcrumb"><a href="/">Trang chủ</a><span> / </span><a href="/dich-vu">Dịch vụ</a>{group && <span> / {group.label}</span>}</div>
    <a className="service-back" href="/dich-vu">← Quay lại danh mục dịch vụ</a>
    {error ? <div role="alert" className="error">{error.message}{error.status !== 404 && <button type="button" className="secondary" onClick={() => {
      setError(null);
      setRetry(n => n + 1);
    }}>Thử lại</button>}</div> : !data ? <p role="status">Đang tải bảng giá…</p> : <>
      <h1>{group.label}</h1>
      <nav className="service-group-tabs" aria-label="Nhóm dịch vụ">
        {data.groups.map(item => <a href={'/dich-vu/' + item.id} key={item.id} aria-current={item.id === group.id ? 'page' : undefined}>{item.label}</a>)}
      </nav>
      {!data.tables.some(table => table.items.length) && <p>Nhóm này hiện chưa có dịch vụ đang cung cấp.</p>}
      {data.tables.map(table => <PriceTable key={table.id} title={tableTitles[table.id] || table.label} items={table.items} />)}
      <PriceTable title="Bảng giá liệu trình triệt lông" items={packages} packageTable />
      <section className="service-group-actions">
        <h2>Lựa chọn dịch vụ phù hợp với bạn</h2>
        <div>
          <a className="button" href={'/dat-lich?nhom=' + group.id}>Đặt lịch ngay</a>
          <button type="button" className="secondary" onClick={() => openChat(group)}>Tư vấn cùng AI</button>
        </div>
        {spa.phone && <p>Hotline hỗ trợ: <a href={telephoneHref(spa.phone)}>{displayTelephone(spa.phone)}</a></p>}
      </section>
    </>}
  </main>;
}
