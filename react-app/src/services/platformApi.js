import { API_URL, USES_REFRESH_SESSIONS } from '../../../js/config.js';

const TOKEN_KEY = 'nextech_platform_token';
const USER_KEY = 'nextech_platform_user';

export const platformUser = () => {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; }
};
export const platformToken = () => localStorage.getItem(TOKEN_KEY);
export function setPlatformSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}
export function clearPlatformSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}
let refreshInFlight = null;
async function refreshPlatformToken() {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const response = await fetch(new URL('auth/refresh', API_URL.endsWith('/') ? API_URL : API_URL + '/'), {
          method: 'POST',
          credentials: USES_REFRESH_SESSIONS ? 'include' : 'same-origin',
          headers: { 'X-Nextech-Refresh': '1', 'X-Nextech-Session-Type': 'platform_admin' },
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 409 && attempt < 3) {
          await new Promise(resolve => setTimeout(resolve, 1000));
          continue;
        }
        if (!response.ok || !data.token) {
          const error = new Error(data.error || 'Your platform session has expired.');
          error.name = response.status >= 500 || response.status === 429 || response.status === 409 ? 'RefreshUnavailableError' : 'SessionExpiredError';
          throw error;
        }
        setPlatformSession(data.token, platformUser());
        return data.token;
      }
      const error = new Error('Another tab is renewing this session. Retry shortly.');
      error.name = 'RefreshUnavailableError';
      throw error;
    })().finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

const isPlatformLoginRequest = (path) => {
  const normalizedPath = path.replace(/^\/+/, '').replace(/\/+$/, '');
  return normalizedPath === 'auth/platform-login';
};

export async function platformRequest(path, { method = 'GET', body } = {}) {
  let response;
  try {
    const url = new URL(path.replace(/^\//, ''), API_URL.endsWith('/') ? API_URL : API_URL + '/');
    const send = accessToken => fetch(url, {
      method,
      credentials: USES_REFRESH_SESSIONS ? 'include' : 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}), ...(path.endsWith('auth/logout') ? { 'X-Nextech-Refresh': '1', 'X-Nextech-Session-Type': 'platform_admin' } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    response = await send(platformToken());
    if (response.status === 401 && platformToken() && USES_REFRESH_SESSIONS && !isPlatformLoginRequest(path)) {
      try {
        response = await send(await refreshPlatformToken());
      } catch (error) {
        if (error?.name === 'RefreshUnavailableError') throw error;
        clearPlatformSession();
        const expired = new Error('Your platform session has expired. Please sign in again.');
        expired.name = 'SessionExpiredError';
        throw expired;
      }
    }
  } catch (error) {
    if (error?.name === 'AbortError' || error?.name === 'SessionExpiredError' || error?.name === 'RefreshUnavailableError') throw error;
    throw new Error('Unable to reach the Nextech API. Check your internet connection and try again. If the problem continues, the API may be temporarily unavailable.');
  }

  const result = await response.json().catch(() => ({}));
  if (response.status === 401) {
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
  setPlatformSession(result.token, result.user);
  return result.user;
}

export async function requestPlatformPasswordReset(email) {
  return platformRequest('/auth/forgot-platform-password', { method: 'POST', body: { email: email.trim() } });
}

export async function resetPlatformPassword(token, newPassword) {
  return platformRequest('/auth/reset-platform-password', { method: 'POST', body: { token, newPassword } });
}
