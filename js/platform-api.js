import { API_URL } from './config.js';

const TOKEN_KEY = 'nextech_platform_token';
const USER_KEY = 'nextech_platform_user';

export const platformToken = () => localStorage.getItem(TOKEN_KEY);
export const platformUser = () => {
  try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; }
};
export function savePlatformSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}
export function clearPlatformSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function platformApi(path, { method = 'GET', body, params } = {}) {
  const url = new URL(API_URL + path);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== '' && value != null) url.searchParams.set(key, value);
    }
  }
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(platformToken() ? { Authorization: 'Bearer ' + platformToken() } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Unable to reach Nextech SMS. Check your connection and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    clearPlatformSession();
    if (!location.pathname.endsWith('platform-login.html')) {
      location.replace('platform-login.html');
    }
    throw new Error(data.error || 'Your platform session has expired. Sign in again.');
  }
  if (!response.ok) {
    const details = Array.isArray(data.details)
      ? ' ' + data.details.map((item) => item.message).join('; ')
      : '';
    throw new Error((data.error || 'The request could not be completed.') + details);
  }
  return data;
}

export const platformGet = (path, params) => platformApi(path, { params });
export const platformPost = (path, body) => platformApi(path, { method: 'POST', body });
export const platformPatch = (path, body) => platformApi(path, { method: 'PATCH', body });

export const platformPut = (path, body) => platformApi(path, { method: 'PUT', body });
