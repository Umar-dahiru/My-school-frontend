import { post } from '../../../js/api.js';

export const parentApi = {
  async createAccount(payload) {
    return post('/auth/parent-register', payload);
  },
  async verifyAccount(email, code) {
    return post('/auth/parent-verify-email', { email, code });
  },
  async login(email, password) {
    return post('/auth/parent-login', { email, password });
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
