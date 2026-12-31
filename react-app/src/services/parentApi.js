import { API_URL, USES_REFRESH_SESSIONS } from '../../../js/config.js';

let refreshInFlight = null;
async function refreshParentToken(session) {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const response = await fetch(API_URL + '/auth/refresh', {
          method: 'POST',
          credentials: USES_REFRESH_SESSIONS ? 'include' : 'same-origin',
          headers: { 'X-Nextech-Refresh': '1', 'X-Nextech-Session-Type': 'parent' },
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 409 && attempt < 3) {
          await new Promise(resolve => setTimeout(resolve, 1000));
          continue;
        }
        if (!response.ok || !data.token) {
          const error = new Error(data.error || 'Your Parent Portal session has expired.');
          error.name = response.status >= 500 || response.status === 429 || response.status === 409 ? 'RefreshUnavailableError' : 'SessionExpiredError';
          throw error;
        }
        const next = { ...session, token: data.token };
        sessionStorage.setItem('nextech_parent_session', JSON.stringify(next));
        return data.token;
      }
      const error = new Error('Another tab is renewing this session. Retry shortly.');
      error.name = 'RefreshUnavailableError';
      throw error;
    })().finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

async function parentRequest(path, { method = 'GET', body } = {}) {
  let session;
  try { session = JSON.parse(sessionStorage.getItem('nextech_parent_session') || 'null'); } catch { session = null; }
  const send = accessToken => fetch(API_URL + path, {
    method,
    credentials: USES_REFRESH_SESSIONS ? 'include' : 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}), ...(path.startsWith('/auth/logout') ? { 'X-Nextech-Refresh': '1', 'X-Nextech-Session-Type': 'parent' } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let response = await send(session?.token);
  const publicAuthPath = ['/auth/parent-register','/auth/parent-verify-email','/auth/parent-resend-verification','/auth/parent-login','/auth/forgot-parent-password','/auth/reset-parent-password'];
  const isPublicAuth = publicAuthPath.some(prefix => path.startsWith(prefix));
  if (response.status === 401 && session?.token && USES_REFRESH_SESSIONS && !isPublicAuth) {
    try {
      response = await send(await refreshParentToken(session));
    } catch (error) {
      if (error?.name === 'RefreshUnavailableError') throw error;
      sessionStorage.removeItem('nextech_parent_session');
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('nextech:parent-session-expired'));
      throw new Error(error.message || 'Your Parent Portal session has expired. Sign in again.');
    }
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && session?.token && !isPublicAuth) {
    sessionStorage.removeItem('nextech_parent_session');
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('nextech:parent-session-expired'));
    const error = new Error('Your Parent Portal session has expired. Sign in again.');
    error.name = 'SessionExpiredError';
    throw error;
  }
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return data;
}
export const parentApi = {
  async createAccount(payload) { return parentRequest('/auth/parent-register', { method: 'POST', body: payload }); },
  async verifyAccount(email, code) { return parentRequest('/auth/parent-verify-email', { method: 'POST', body: { email, code } }); },
  async resendVerification(email) { return parentRequest('/auth/parent-resend-verification', { method: 'POST', body: { email } }); },
  async login(email, password) { return parentRequest('/auth/parent-login', { method: 'POST', body: { email, password } }); },
  async requestSchoolLink(payload) { return parentRequest('/auth/parent-school-link', { method: 'POST', body: payload }); },
  async getSchoolLinks() { return parentRequest('/auth/parent-school-links'); },
  async getChildren(schoolId) { return parentRequest('/auth/parent-students?schoolId=' + encodeURIComponent(schoolId)); },
  async getStudentNotices(schoolId, studentId) { return parentRequest('/auth/parent-students/' + encodeURIComponent(studentId) + '/notices?schoolId=' + encodeURIComponent(schoolId)); },
  async getStudentAttendance(schoolId, studentId) { return parentRequest('/auth/parent-students/' + encodeURIComponent(studentId) + '/attendance?schoolId=' + encodeURIComponent(schoolId)); },
  async getStudentResultPeriods(schoolId, studentId) { return parentRequest('/auth/parent-students/' + encodeURIComponent(studentId) + '/results/periods?schoolId=' + encodeURIComponent(schoolId)); },
  async getStudentResult(schoolId, studentId, classId, year, term) { const params = new URLSearchParams({ schoolId, classId, year, term }); return parentRequest('/auth/parent-students/' + encodeURIComponent(studentId) + '/results?' + params.toString()); },
  async getSchoolInfo(schoolId) { return parentRequest('/auth/parent-school-info?schoolId=' + encodeURIComponent(schoolId)); },
  async getStudentPhoto(schoolId, studentId) { return parentRequest('/auth/parent-students/' + encodeURIComponent(studentId) + '/photo?schoolId=' + encodeURIComponent(schoolId)); },
  async uploadStudentPhoto(schoolId, studentId, dataUrl) { return parentRequest('/auth/parent-students/' + encodeURIComponent(studentId) + '/photo', { method: 'POST', body: { schoolId, dataUrl } }); },
  async getProfilePhoto(schoolId) { return parentRequest('/auth/parent-profile-photo?schoolId=' + encodeURIComponent(schoolId)); },
  async uploadProfilePhoto(schoolId, dataUrl) { return parentRequest('/auth/parent-profile-photo', { method: 'POST', body: { schoolId, dataUrl } }); },
  async removeProfilePhoto(schoolId) { return parentRequest('/auth/parent-profile-photo?schoolId=' + encodeURIComponent(schoolId), { method: 'DELETE' }); },
  async requestPasswordReset(email) { return parentRequest('/auth/forgot-parent-password', { method: 'POST', body: { email: email.trim() } }); },
  async resetPassword(token, newPassword) { return parentRequest('/auth/reset-parent-password', { method: 'POST', body: { token, newPassword } }); },
  async logout() { return parentRequest('/auth/logout', { method: 'POST' }); },
  async changePassword(currentPassword, newPassword) { return parentRequest('/auth/parent-change-password', { method: 'POST', body: { currentPassword, newPassword } }); },
  async updatePhone(currentPassword, phone) { return parentRequest('/auth/parent-update-phone', { method: 'POST', body: { currentPassword, phone } }); },
  async requestEmailChange(currentPassword, newEmail) { return parentRequest('/auth/parent-request-email-change', { method: 'POST', body: { currentPassword, newEmail } }); },
  async confirmEmailChange(code) { return parentRequest('/auth/parent-confirm-email-change', { method: 'POST', body: { code } }); },
  async getChatConversations(schoolId) { return parentRequest('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations'); },
  async startChatConversation(schoolId, studentId, recipientKind) { return parentRequest('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations', { method: 'POST', body: { studentId, recipientKind } }); },
  async getChatMessages(schoolId, conversationId, afterId) { return parentRequest('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/messages' + (afterId ? '?afterId=' + encodeURIComponent(afterId) : '')); },
  async getChatRealtimeToken(schoolId, conversationId) { return parentRequest('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/realtime-token', { method: 'POST' }); },
  async sendChatMessage(schoolId, conversationId, body) { return parentRequest('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/messages', { method: 'POST', body: { body } }); },
  async markChatRead(schoolId, conversationId) { const result = await parentRequest('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/read', { method: 'POST' }); if (typeof window !== 'undefined') window.dispatchEvent(new Event('nextech:parent-chat-read')); return result; },
  async blockChatConversation(schoolId, conversationId) { return parentRequest('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/block', { method: 'POST' }); },
  async unblockChatConversation(schoolId, conversationId) { return parentRequest('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/unblock', { method: 'POST' }); },
  async reportChatMessage(schoolId, conversationId, messageId, reason, details = '') { return parentRequest('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/reports', { method: 'POST', body: { messageId, reason, details } }); },
  async getChatPreferences(schoolId) { return parentRequest('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/preferences'); },
  async saveChatPreferences(schoolId, preferences) { return parentRequest('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/preferences', { method: 'PUT', body: preferences }); },
  async getLinkRequests() { return get('/parent-links/requests'); },
  async decideLinkRequest(id, decision, note = '') { return patch('/parent-links/' + encodeURIComponent(id) + '/decision', { decision, note }); },
};
