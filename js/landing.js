const token = localStorage.getItem('smartschool_token');
if (token) location.replace('pages/dashboard.html');

const header = document.getElementById('site-header');
const menuButton = document.getElementById('mobile-menu-toggle');
const navigation = document.getElementById('primary-navigation');
const year = document.getElementById('current-year');
const mobileBreakpoint = window.matchMedia('(max-width: 820px)');

if (year) year.textContent = new Date().getFullYear();

function updateHeader() {
  header?.classList.toggle('is-compact', window.scrollY > 10);
}

function setMenuOpen(open) {
  if (!menuButton || !navigation) return;
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  navigation.classList.toggle('is-open', open);
}

updateHeader();
window.addEventListener('scroll', updateHeader, { passive: true });

menuButton?.addEventListener('click', () => {
  const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
  setMenuOpen(!isOpen);
});

navigation?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => setMenuOpen(false));
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    setMenuOpen(false);
    menuButton?.focus();
  }
});

document.addEventListener('click', (event) => {
  if (!mobileBreakpoint.matches || !navigation?.classList.contains('is-open')) return;
  const target = event.target;
  if (target instanceof Node && !navigation.contains(target) && !menuButton?.contains(target)) {
    setMenuOpen(false);
  }
});

mobileBreakpoint.addEventListener('change', (event) => {
  if (!event.matches) setMenuOpen(false);
});
