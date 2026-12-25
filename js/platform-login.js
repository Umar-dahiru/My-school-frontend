import { API_URL, USES_REFRESH_SESSIONS } from './config.js';

const TOKEN_KEY = 'nextech_platform_token';
const USER_KEY = 'nextech_platform_user';
const form = document.querySelector('#login-form');
const errorBox = document.querySelector('#error');

if (localStorage.getItem(TOKEN_KEY)) location.replace('platform-dashboard.html');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorBox.textContent = '';
  const button = form.querySelector('button');
  button.disabled = true;
  button.textContent = 'Signing in…';
  const data = Object.fromEntries(new FormData(form));
  try {
    const response = await fetch(new URL(API_URL.replace(/\/$/, '') + '/auth/platform-login'), {
      method: 'POST',
      ...(USES_REFRESH_SESSIONS ? { credentials: 'include' } : {}),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Sign-in failed.');
    if (!result.user?.isPlatformAdmin || !result.token) throw new Error('The server did not return a valid platform session.');
    localStorage.setItem(TOKEN_KEY, result.token);
    localStorage.setItem(USER_KEY, JSON.stringify(result.user));
    location.replace('platform-dashboard.html');
  } catch (error) {
    errorBox.textContent = error.message || 'Unable to sign in.';
  } finally {
    button.disabled = false;
    button.textContent = 'Sign in securely';
  }
});