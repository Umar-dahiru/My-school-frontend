import { API_URL } from '../../../js/config.js';

async function parentRequest(path, { method = 'GET', body } = {}) {
  let session;
  try { session = JSON.parse(sessionStorage.getItem('nextech_parent_session') || 'null'); } catch { session = null; }
  const response = await fetch(API_URL + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(session?.token ? { Authorization: 'Bearer ' + session.token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return data;
}
export const parentApi = {
  async createAccount(payload) { return parentRequest('/auth/parent-register', { method: 'POST', body: payload }); },
  async verifyAccount(email, code) { return parentRequest('/auth/parent-verify-email', { method: 'POST', body: { email, code } }); },
  async login(email, password) { return parentRequest('/auth/parent-login', { method: 'POST', body: { email, password } }); },
  async requestSchoolLink(payload) { return parentRequest('/auth/parent-school-link', { method: 'POST', body: payload }); },
  async getSchoolLinks() { return parentRequest('/auth/parent-school-links'); },
  async requestPasswordReset(email) { return parentRequest('/auth/forgot-parent-password', { method: 'POST', body: { email: email.trim() } }); },
  async resetPassword(token, newPassword) { return parentRequest('/auth/reset-parent-password', { method: 'POST', body: { token, newPassword } }); },
  async getLinkRequests() { const { get } = await import('../../../js/api.js'); return get('/parent-links/requests'); },
  async decideLinkRequest(id, decision, note = '') { const { patch } = await import('../../../js/api.js'); return patch('/parent-links/' + encodeURIComponent(id) + '/decision', { decision, note }); },
};
