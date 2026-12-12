// Reuse the established Nextech API client and session storage.
// This keeps the Cloudflare API base URL, bearer-token behaviour and error handling consistent.
import { get, post, setSession } from '../../../js/api.js';

export async function fetchSchoolBrand(schoolCode) {
  return get('/public/branding', { schoolCode: schoolCode.trim().toUpperCase() });
}

export async function signInToSchool({ schoolCode, email, password }) {
  const result = await post('/auth/login', {
    schoolCode: schoolCode.trim().toUpperCase(),
    email: email.trim(),
    password,
  });
  setSession(result.token, result.user);
  return result.user;
}
