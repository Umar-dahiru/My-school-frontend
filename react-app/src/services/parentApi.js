import { post } from '../../../js/api.js';

// Parent recovery is connected to the API. Signup, OTP verification, linking,
// messaging and dashboard data remain demo-only pending the parent identity rollout.
export const parentApi = {
  async createAccount(payload) {
    return { ok: true, ...payload, demo: true };
  },
  async verifyAccount(code) {
    return { ok: /^\\d{6}$/.test(code), demo: true };
  },
  async requestSchoolLink(payload) {
    return { ok: true, status: 'pending', ...payload, demo: true };
  },
  async sendMessage(payload) {
    return { ok: true, ...payload, demo: true };
  },
  async requestPasswordReset(email) {
    return post('/auth/forgot-parent-password', { email: email.trim() });
  },
  async resetPassword(token, newPassword) {
    return post('/auth/reset-parent-password', { token, newPassword });
  },
};
