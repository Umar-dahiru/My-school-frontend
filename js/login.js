import { login, user } from './auth.js';
import { $, startBusy } from './utils.js';
import { fetchBrand, DEFAULT_BRAND } from './brand.js';
import { t, initializeLanguage, toggleLanguage, startDomTranslation, setLanguage, getLanguage } from './i18n.js';

initializeLanguage();
document.documentElement.dataset.theme = localStorage.getItem('ss_theme') || 'light';
if (user()) location.replace('dashboard.html');

$('#language').textContent = t('action.language');
$('#language').onclick = toggleLanguage;
$('#email-label').textContent = t('auth.email');
$('#password-label').textContent = t('auth.password');
$('#eye').textContent = t('auth.show');
$('#sign-in').textContent = t('auth.signIn');
$('#login-help').textContent = 'Sign in with the email address and password provided by your school administrator.';
$('#email').placeholder = t('text.you@example.com');
$('#pw').placeholder = t('text.Your password');
document.title = t('auth.signIn');
startDomTranslation(document.body);
document.documentElement.lang = localStorage.getItem('ss_language') === 'ar' ? 'ar' : 'en';

function showBrand(brand = DEFAULT_BRAND) {
  $('#name').textContent = brand.shortName || brand.schoolName || DEFAULT_BRAND.shortName;
  $('#full').textContent = brand.schoolName || DEFAULT_BRAND.schoolName;
  document.title = `${brand.shortName || DEFAULT_BRAND.shortName} - ${t('auth.signIn')}`;
  if (brand.logo) {
    $('#logo').src = brand.logo;
    $('#logo').hidden = false;
  } else {
    $('#logo').removeAttribute('src');
    $('#logo').hidden = true;
  }
}

showBrand();
fetchBrand().then(showBrand).catch(() => showBrand(DEFAULT_BRAND));

$('#eye').onclick = () => {
  const field = $('#pw');
  const hidden = field.type === 'password';
  field.type = hidden ? 'text' : 'password';
  $('#eye').textContent = hidden ? t('auth.hide') : t('auth.show');
};

$('#f').onsubmit = async (event) => {
  event.preventDefault();
  const email = $('#email').value.trim();
  const password = $('#pw').value;
  $('#e1').textContent = !email ? t('auth.enterEmail') : !/^\\S+@\\S+\\.\\S+$/.test(email) ? t('auth.invalidEmail') : '';
  $('#e2').textContent = password ? '' : t('auth.enterPassword');
  $('#e3').hidden = true;
  if ($('#e1').textContent || $('#e2').textContent) return;

  const done = startBusy(event.target.querySelector('button.wide'), t('auth.signingIn'));
  try {
    const account = await login(email, password);
    setLanguage(account.preferredLanguage || getLanguage());
    location.href = 'dashboard.html';
  } catch (error) {
    $('#e3').textContent = error.message;
    $('#e3').hidden = false;
  } finally {
    done();
  }
};
