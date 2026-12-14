import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Office } from './office.jsx';
import { CustomerChat } from './customer-chat.jsx';
import { BookingWizard } from './booking-wizard.jsx';
import { ContactPage } from './contact.jsx';
import { telephoneHref, displayTelephone, useSpaProfile } from './spa-profile.js';
import { ServiceGroups, ServiceGroupDetail } from './services.jsx';
import './style.css';
import './customer.css';
import { HistoryPage, CustomerReviews } from './customer-records.jsx';

const homeImage = name => '/spa/home-' + name + '.webp';

const customerNav = [
  { href: '/', label: 'Trang chủ' },
  { href: '/gioi-thieu', label: 'Giới thiệu' },
  { href: '/dich-vu', label: 'Dịch vụ' },
  { href: '/dat-lich', label: 'Đặt lịch ngay' },
  { href: '/lich-su', label: 'Lịch sử đặt lịch' },
  { href: '/lien-he', label: 'Liên hệ' }
];

function CustomerHeader({ spa, page = '/' }) {
  return <header className="customer-header">
    <div className="customer-top">
      <a className="customer-brand" href="/">
        <svg className="customer-monogram" viewBox="594 42 246 159" aria-hidden="true">
          <defs>
            <filter id="customer-monogram-ink" colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -3 0.4 0.4 0 1.5" result="inkMask" />
              <feFlood floodColor="#34533d" result="inkColor" />
              <feComposite in="inkColor" in2="inkMask" operator="in" />
            </filter>
          </defs>
          <image href={homeImage('interior-la')} width="1500" height="500" filter="url(#customer-monogram-ink)" />
        </svg>
        <strong>{spa.name || 'Lan Anh Spa'}</strong>
      </a>
    </div>
    <nav className="customer-nav" aria-label="Điều hướng chính">
      {customerNav.map(({ href, label }) => <a key={href} href={href}
        aria-current={page === href ? 'page' : undefined}>{label}</a>)}
    </nav>
  </header>;
}

function CustomerFooter({ spa }) {
  return <footer id="lien-he"><strong>{spa.name || 'Lan Anh Spa'}</strong>
    {spa.address && <p>{spa.address}</p>}
    {spa.phone && <p>Hotline: <a href={telephoneHref(spa.phone)}>{displayTelephone(spa.phone)}</a></p>}
    <a href="/admin">Nội bộ</a>
  </footer>;
}

function CustomerHistoryRoute() {
  const { spa } = useSpaProfile();
  useEffect(() => { document.title = 'Lịch sử đặt lịch | Lan Anh Spa'; }, []);
  return <div className="customer-site">
    <CustomerHeader spa={spa} page="/lich-su" />
    <HistoryPage hotline={spa.phone} />
    <CustomerFooter spa={spa} />
    <CustomerChat />
  </div>;
}

function CustomerContactRoute() {
  const { spa, error, loading } = useSpaProfile();
  useEffect(() => { document.title = 'Liên hệ | Lan Anh Spa'; }, []);
  return <div className="customer-site">
    <CustomerHeader spa={spa} page="/lien-he" />
    <ContactPage spa={spa} error={error} loading={loading} />
    <CustomerFooter spa={spa} />
    <CustomerChat />
  </div>;
}

function CustomerServicesRoute({ slug }) {
  const { spa } = useSpaProfile();
  const [chatContext, setChatContext] = useState(null);
  useEffect(() => { document.title = 'Dịch vụ | Lan Anh Spa'; }, []);
  return <div className="customer-site">
    <CustomerHeader spa={spa} page="/dich-vu" />
    {slug ? <ServiceGroupDetail key={slug} slug={slug} spa={spa} openChat={group => setChatContext({ group })} /> : <main><ServiceGroups /></main>}
    <CustomerFooter spa={spa} />
    <CustomerChat context={chatContext} />
  </div>;
}

function CustomerHero({ spa }) {
  return <section className="customer-hero">
    <img className="hero-stones" src={homeImage('stones')} alt="" />
    <img className="hero-portrait" src={spa.image || homeImage('portrait')} alt="" fetchPriority="high" />
    <svg className="hero-wave" viewBox="0 0 1440 150" preserveAspectRatio="none" aria-hidden="true">
      <path fill="#e1e9d4" d="M0 150h1440V0c-162 153-283 146-482 130-169-13-187-34-282-8-105 29-147-28-252-20-115 9-178 48-424 48Z" />
      <path fill="#cedbbd" fillOpacity=".73" d="M0 150h1440V53c-116 93-249 105-459 97H686c-101 0-145-41-235-38-83 3-114 35-217 38Z" />
    </svg>
    <div className="customer-hero-copy">
      <h1>{spa.name || 'Lan Anh Spa'}</h1>
      <svg className="hero-flourish" viewBox="0 0 300 44" aria-hidden="true">
        <path fill="currentColor" d="M0 36C52-20 124 5 174 19c51 14 103 19 126-12-17 39-80 43-135 27C105 17 53 2 0 36Z" />
      </svg>
      <a className="button spa-button" href="/dat-lich">Đặt lịch ngay <span aria-hidden="true">→</span></a>
    </div>
  </section>;
}

function CustomerIntro({ spa, heading: Heading = 'h2', title = 'Giới thiệu', loading, error, children }) {
  return <section className="customer-intro">
    <img className="spa-interior" src={homeImage('interior-la')} alt="Không gian lễ tân Lan Anh Spa" width="583" height="198" />
    <div>
      <Heading>{title}</Heading>
      {loading ? <p role="status">Đang tải nội dung giới thiệu…</p> :
        error ? <p role="alert">Chưa thể tải nội dung giới thiệu. Vui lòng thử lại sau.</p> :
        spa.intro && <p>{spa.intro}</p>}
      {children}
    </div>
  </section>;
}

function CustomerAboutRoute() {
  const profile = useSpaProfile();
  const { spa } = profile;
  useEffect(() => {
    document.title = 'Giới thiệu | Lan Anh Spa';
    const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'instant' });
    scrollToTop();
    window.addEventListener('pageshow', scrollToTop);
    return () => window.removeEventListener('pageshow', scrollToTop);
  }, []);
  return <div className="customer-site">
    <CustomerHeader spa={spa} page="/gioi-thieu" />
    <main className="customer-about">
      <CustomerIntro {...profile} heading="h1" title={'Giới thiệu về ' + (spa.name || 'Lan Anh Spa')}>
        <div className="customer-about-actions">
          <a className="spa-outline" href="/dich-vu">Khám phá dịch vụ</a>
          <a className="button spa-button" href="/dat-lich">Đặt lịch ngay</a>
        </div>
      </CustomerIntro>
      {(spa.philosophy || spa.valuesText) && <div className="customer-about-values">
        {spa.philosophy && <section><h2>Phương châm hoạt động</h2><p>{spa.philosophy}</p></section>}
        {spa.valuesText && <section><h2>Giá trị hướng đến</h2><p>{spa.valuesText}</p></section>}
      </div>}
    </main>
    <CustomerFooter spa={spa} />
    <CustomerChat />
  </div>;
}

function scrollToCustomerSection(hash, behavior = 'auto') {
  const section = document.getElementById(hash.slice(1));
  if (!section) return false;
  section.scrollIntoView({ behavior });
  if (window.location.hash) {
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, '', pathname + search);
  }
  return true;
}

function BookingPage() {
  const { spa } = useSpaProfile();
  useEffect(() => { document.title = 'Đặt lịch dịch vụ spa | Lan Anh Spa'; }, []);
  return <div className="customer-site">
    <CustomerHeader spa={spa} page="/dat-lich" />
    <BookingWizard />
    <CustomerFooter spa={spa} />
    <CustomerChat />
  </div>;
}

function InternalPage() {
  useEffect(() => { document.title = 'Nội bộ | Lan Anh Spa'; }, []);
  return <>
    <nav><div><a href="/">Trang khách hàng</a><a href="/admin" aria-current="page">Nội bộ</a></div></nav>
    <Office />
  </>;
}

function CustomerHome() {
  const { spa } = useSpaProfile();
  useEffect(() => {
    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    const returnHome = () => {
      if (!location.hash) window.scrollTo({ top: 0, behavior: 'instant' });
    };
    const restoreHome = event => { if (event.persisted) returnHome(); };
    if (performance.getEntriesByType('navigation')[0]?.type === 'back_forward') returnHome();
    window.addEventListener('pageshow', restoreHome);
    return () => {
      history.scrollRestoration = previousRestoration;
      window.removeEventListener('pageshow', restoreHome);
    };
  }, []);
  useEffect(() => {
    if (window.location.hash === '#bang-gia') location.replace('/dich-vu');
    else if (window.location.hash) scrollToCustomerSection(window.location.hash);
  }, []);
  return <div id="trang-chu" className="customer-site customer-home">
    <CustomerHeader spa={spa} />
    <main>
      <CustomerHero spa={spa} />
      <div className="customer-showcase">
        <CustomerIntro spa={spa}>
          <a className="spa-outline" href="/gioi-thieu">Xem chi tiết <span aria-hidden="true">→</span></a>
        </CustomerIntro>
        <ServiceGroups home />
      </div>
      <div className="public">
        <CustomerReviews />
      </div>
    </main>
    <CustomerFooter spa={spa} />
    <CustomerChat />
  </div>;
}

const pagePath = location.pathname.replace(/\/$/, '');
const detailSlug = pagePath.startsWith('/dich-vu/') ? pagePath.slice('/dich-vu/'.length) : '';
if (!pagePath && location.hash === '#noi-bo') location.replace('/admin');
else if (pagePath === '/bang-gia') location.replace('/dich-vu');
else createRoot(document.getElementById('root')).render(
  pagePath === '/admin' ? <InternalPage /> : pagePath === '/dat-lich' ? <BookingPage /> : pagePath === '/lich-su' ? <CustomerHistoryRoute /> :
    ['/gioi-thieu', '/gioi-thieu/chi-tiet'].includes(pagePath) ? <CustomerAboutRoute /> : pagePath === '/lien-he' ? <CustomerContactRoute /> : pagePath === '/dich-vu' || detailSlug ?
      <CustomerServicesRoute slug={detailSlug} /> : <CustomerHome />
);
