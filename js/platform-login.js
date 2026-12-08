import { platformPost, savePlatformSession, platformToken } from './platform-api.js';

const form = document.querySelector('#platform-login-form');
const errorBox = document.querySelector('#login-error');
const submit = document.querySelector('#sign-in');

if (platformToken()) location.replace('platform-dashboard.html');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorBox.hidden = true;
  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;
  if (!email || !password) {
    errorBox.textContent = 'Enter your email address and password.';
    errorBox.hidden = false;
    return;
  }
  submit.disabled = true;
  submit.textContent = 'Signing in…';
  try {
    const result = await platformPost('/auth/platform-login', { email, password });
    if (!result.user?.isPlatformAdmin) throw new Error('This account is not authorized for platform administration.');
    savePlatformSession(result.token, result.user);
    location.replace('platform-dashboard.html');
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  } finally {
    submit.disabled = false;
    submit.textContent = 'Sign in';
  }
});
