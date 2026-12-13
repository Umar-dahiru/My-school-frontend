import { API_URL } from '../../../js/config.js';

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

const isPlatformLoginRequest = (path) => {
  const normalizedPath = path.replace(/^\/+/, '').replace(/\/+$/, '');
  return normalizedPath === 'auth/platform-login';
};

export async function platformRequest(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(new URL(path.replace(/^\//, ''), API_URL.endsWith('/') ? API_URL : API_URL + '/'), {
      method,
      headers: { 'Content-Type': 'application/json', ...(platformToken() ? { Authorization: 'Bearer ' + platformToken() } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('Unable to reach the Nextech API. Check your internet connection and try again. If the problem continues, the API may be temporarily unavailable.');
  }

  const result = await response.json().catch(() => ({}));
  if (response.status === 401) {
    // A failed sign-in is an authentication error, not an expired session.
    // Preserve the API's message so users can distinguish invalid credentials
    // from a problem with an already-authenticated session.
    if (isPlatformLoginRequest(path)) {
      throw new Error(result.error || 'Invalid platform administrator credentials or inactive account.');
    }

    if (platformToken()) {
      clearPlatformSession();
      throw new Error(result.error || 'Your platform session has expired. Please sign in again.');
    }
    throw new Error(result.error || 'Sign in is required to continue.');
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

 
export async function requestPlatformPasswordReset(email) {
  return platformRequest('/auth/forgot-platform-password', { method: 'POST', body: { email: email.trim() } });
}

export async function resetPlatformPassword(token, newPassword) {
  return platformRequest('/auth/reset-platform-password', { method: 'POST', body: { token, newPassword } });
}
