// Reuse the established Nextech API client and session storage.
// This keeps the Cloudflare API base URL, bearer-token behaviour and error handling consistent.
import { get, post, setSession } from '../../../js/api.js';

export async function fetchSchoolBrand(schoolCode) {
  return get('/public/branding', { schoolCode: schoolCode.trim().toUpperCase() });
}

export async function signInToSchool({ identifier, password }) {
  const result = await post('/auth/login', {
    identifier: identifier.trim(),
    password,
  });
  if (result.token && result.user) setSession(result.token, result.user);
  return result;
}

export async function chooseSchool(challengeToken, membershipId) {
  const result = await post('/auth/choose-school', { challengeToken, membershipId });
  if (result.token && result.user) setSession(result.token, result.user);
  return result.user;
}

export async function requestSchoolPasswordReset(identifier) {
  return post('/auth/forgot-school-password', { identifier: identifier.trim() });
}

export async function resetSchoolPassword(token, newPassword) {
  return post('/auth/reset-school-password', { token, newPassword });
}
