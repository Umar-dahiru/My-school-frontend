import { API_URL } from '../../../../js/config.js';

const TOKEN_KEY = 'nextech_platform_token';
const USER_KEY = 'nextech_platform_user';

export const platformUser = () => {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; }
};
export const platformToken = () => localStorage.getItem(TOKEN_KEY);
export function clearPlatformSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}
export async function platformRequest(path, { method = 'GET', body } = {}) {
  const response = await fetch(new URL(path.replace(/^\//, ''), API_URL.endsWith('/') ? API_URL : API_URL + '/'), {
    method,
    headers: { 'Content-Type': 'application/json', ...(platformToken() ? { Authorization: 'Bearer ' + platformToken() } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) {
    clearPlatformSession();
    throw new Error('Your platform session has expired. Please sign in again.');
  }
  if (!response.ok) throw new Error(result.error || 'The request could not be completed.');
  return result;
}
export async function platformSignIn(email, password) {
  const result = await platformRequest('/auth/platform-login', { method: 'POST', body: { email: email.trim(), password } });
  if (!result.user?.isPlatformAdmin || !result.token) throw new Error('The server did not return a valid platform administrator session.');
  localStorage.setItem(TOKEN_KEY, result.token);
  localStorage.setItem(USER_KEY, JSON.stringify(result.user));
  return result.user;
}
