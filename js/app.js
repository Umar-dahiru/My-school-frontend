import { guard, logout } from './auth.js';
import { get, post } from './api.js';
import { $, esc, modal, field, toast } from './utils.js';
import { ic } from './icons.js';
import { cachedBrand, fetchBrand, DEFAULT_BRAND } from './brand.js';
import { t, initializeLanguage, toggleLanguage, startDomTranslation } from './i18n.js';


const ALL = ['admin', 'teacher'];

// [page file, label, roles allowed to see it]
const NAV_GROUPS = [
  ['Overview', [
    ['dashboard', 'Dashboard', ALL],
    ['overview', 'Needs attention', ['admin']],
  ]],
  ['People and classes', [
    ['students', 'Students', ALL],
    ['teachers', 'Teachers', ['admin']],
    ['classes', 'Classes', ['admin']],
    ['subjects', 'Subjects', ['admin']],
    ['promotions', 'Promotion', ['admin']],
  ]],
  ['Teaching and learning', [
    ['assessments', 'Assessments', ALL],
    ['review', 'Results review', ['admin']],
    ['attendance', 'Attendance', ALL],
    ['exams', 'Exam questions', ALL],
    ['reports', 'Results', ALL],
  ]],
  ['Communication', [
    ['announcements', 'Announcements', ALL],
    ['sms', 'SMS', ['admin']],
  ]],
  ['Administration', [
    ['activity', 'Activity log', ALL],
    ['admins', 'Administrators', ['admin']],
    ['settings', 'Settings', ['admin']],
  ]],
];

const isPhone = () => window.innerWidth <= 900;


// Logo (if any) and the short school name shown at the top of the sidebar.
function brandHtml(brand) {
  const logo = brand.logo
    ? `<img class="brand-logo" src="${brand.logo}" alt="">`
    : ic('school', 26);

  return `${logo}<span title="${esc(brand.schoolName)}">${esc(brand.shortName)}</span>`;
}


/**
 * Any element with data-ic="name" gets that icon in front of its text.
 * Add data-iconly to show only the icon (the text becomes the tooltip).
 */
function decorateIcons() {
  document.querySelectorAll('[data-ic]:not([data-done])').forEach((el) => {
    const label = el.textContent.trim();

    el.dataset.done = '1';

    if (el.hasAttribute('data-iconly')) {
      el.setAttribute('aria-label', label);
      el.title = label;
      el.innerHTML = ic(el.dataset.ic);
    } else {
      el.innerHTML = ic(el.dataset.ic) + (label ? ` <span>${esc(label)}</span>` : '');
    }
  });
}


export function boot(page, roles, render) {
  initializeLanguage();
  const user = guard(roles);

  if (!user) return;

  document.documentElement.dataset.theme = localStorage.getItem('ss_theme') || 'light';

  const pageTitle = NAV_GROUPS.flatMap((group) => group[1]).find((item) => item[0] === page) ? t('page.' + page) : DEFAULT_BRAND.shortName;
  const schoolCode = localStorage.getItem('ss_school_code') || user.schoolCode || '';
  const brand = cachedBrand(schoolCode) || DEFAULT_BRAND;

  document.title = `${brand.shortName} - ${pageTitle}`;

  let savedGroups = [];
  try { savedGroups = JSON.parse(localStorage.getItem('ss_nav_groups') || '[]'); } catch {}

  const links = NAV_GROUPS.map(([group, items]) => {
    const visible = items.filter((item) => item[2].includes(user.role));
    if (!visible.length) return '';
    const expanded = visible.some((item) => item[0] === page) || savedGroups.includes(group);
    const groupLinks = visible.map(([file, label]) =>
      '<a href="' + file + '.html" class="' + (file === page ? 'on' : '') + '">' +
        ic(file === 'reports' ? 'reports' : file) + '<span>' + t('page.' + file) + '</span></a>'
    ).join('');
    return '<details class="sb-group" data-group="' + esc(group) + '"' + (expanded ? ' open' : '') + '>' +
      '<summary>' + esc(t(({Overview:'nav.overview','People and classes':'nav.people','Teaching and learning':'nav.learning',Communication:'nav.communication',Administration:'nav.administration'})[group] || group)) + '</summary><div class="sb-group-links">' + groupLinks + '</div></details>';
  }).join('');

  document.body.innerHTML = `
    <aside class="sidebar" id="sidebar">
      <div class="sb-head">
        <div class="brand">${brandHtml(brand)}</div>
        <button class="icon-btn" id="sb-close" aria-label="${t('action.closeSidebar')}" title="${t('action.closeSidebar')}">${ic('close')}</button>
      </div>

      <nav class="sb-nav">${links}</nav>

      <div class="sb-foot">
        <div class="sb-user"><b>${esc(user.name)}</b><span>${esc(user.role)}</span></div>
        <button class="sb-link" id="pw">${ic('key')}<span>${t('action.changePassword')}</span></button>
        <button class="sb-link logout" id="out">${ic('logout')}<span>${t('action.logout')}</span></button>
      </div>
    </aside>

    <div class="backdrop" id="backdrop"></div>

    <div class="shell">
      <header class="topbar">
        <button class="icon-btn" id="menu" aria-label="${t('action.menu')}" title="${t('action.menu')}">${ic('menu')}</button>
        <h1 class="page-title">${pageTitle}</h1>
        <span class="sp"></span>
        <button id="language" class="icon-btn language-btn" type="button" aria-label="Change language" title="Change language">${t('action.language')}</button>
        <button class="icon-btn" id="theme" aria-label="${t('action.switchTheme')}" title="${t('action.switchTheme')}">${ic('moon')}</button>
      </header>
      <main id="main"></main>
    </div>

    <div id="toasts"></div>`;

  // Sidebar: open by default on desktop, closed on phones.
  const savedState = localStorage.getItem('ss_sidebar');
  const startClosed = isPhone() || savedState === 'closed';

  document.body.classList.toggle('sb-closed', startClosed);

  $('#menu').setAttribute('aria-controls', 'sidebar');
  $('#menu').setAttribute('aria-expanded', String(!startClosed));
  $('#sidebar').setAttribute('aria-hidden', String(startClosed));

  const setSidebar = (open) => {
    document.body.classList.toggle('sb-closed', !open);
    $('#menu').setAttribute('aria-expanded', String(open));
    $('#sidebar').setAttribute('aria-hidden', String(!open));

    if (!isPhone()) {
      localStorage.setItem('ss_sidebar', open ? 'open' : 'closed');
    } else if (open) {
      $('#sidebar .sb-nav a')?.focus();
    } else {
      $('#menu').focus();
    }
  };

  $('#menu').onclick = () => setSidebar(document.body.classList.contains('sb-closed'));
  $('#sb-close').onclick = () => setSidebar(false);
  $('#backdrop').onclick = () => setSidebar(false);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.body.classList.contains('sb-closed')) {
      setSidebar(false);
    }
  });

  document.querySelectorAll('.sb-group').forEach((group) => {
    group.addEventListener('toggle', () => {
      const opened = [...document.querySelectorAll('.sb-group[open]')].map((item) => item.dataset.group);
      localStorage.setItem('ss_nav_groups', JSON.stringify(opened));
    });
  });

  $('.sb-nav').onclick = (event) => {
    if (event.target.closest('a') && isPhone()) setSidebar(false);
  };

  $('#language').onclick = toggleLanguage;

  $('#theme').onclick = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';

    document.documentElement.dataset.theme = next;
    localStorage.setItem('ss_theme', next);
  };

  $('#out').onclick = logout;

  $('#pw').onclick = () => modal(
    'Change password',
    field('Current password', 'currentPassword', '', 'password') +
      field('New password (at least 8 characters)', 'newPassword', '', 'password') +
      field('Repeat new password', 'repeat', '', 'password'),
    async (data) => {
      if (data.newPassword !== data.repeat) {
        throw new Error('The new passwords do not match.');
      }

      await post('/auth/change-password', {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      });

      toast('Password changed.');
    }
  );

  // Add icons to any button marked with data-ic, including ones created later.
  new MutationObserver(decorateIcons).observe(document.body, { childList: true, subtree: true });

  // Refresh the logo and name in the background (they are cached for fast loading).
  if (schoolCode) fetchBrand(schoolCode)
    .then((fresh) => {
      $('.brand').innerHTML = brandHtml(fresh);
      document.title = `${fresh.shortName} - ${pageTitle}`;
    })
    .catch(() => {});

  // Unread announcement count next to the menu item
  get('/announcements/unread-count')
    .then(({ count }) => {
      const link = document.querySelector('.sb-nav a[href="announcements.html"]');

      if (count > 0 && link) {
        link.insertAdjacentHTML(
          'beforeend',
          `<b class="nav-unread-count" aria-label="${count} unread announcements">${count}</b>`
        );
      }
    })
    .catch(() => {});

  startDomTranslation(document.body);

  const main = $('#main');

  const renderPage = async () => {
    main.setAttribute('aria-busy', 'true');
    main.innerHTML = `<div class="empty" role="status" aria-live="polite">${ic('refresh')} ${esc(t('state.loading'))}</div>`;

    try {
      await render(main, user);
      main.removeAttribute('aria-busy');
    } catch (error) {
      main.removeAttribute('aria-busy');
      main.innerHTML = `
        <section class="empty page-error" role="alert">
          <h2>We couldn't load this page</h2>
          <p class="mu">Check your connection and try again. If the problem continues, contact your school administrator.</p>
          <button class="btn" id="retry-page" type="button">${ic('refresh')} Try again</button>
        </section>`;
      $('#retry-page').onclick = renderPage;
    }
  };

  renderPage();
}
