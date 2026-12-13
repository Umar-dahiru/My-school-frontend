// Parent Portal API boundary. These methods intentionally remain local/demo-only
// until parent registration, linking, notifications and messaging endpoints are agreed.
export const parentApi = {
  async createAccount(payload) {
    return { ok: true, ...payload, demo: true };
  },
  async verifyAccount(code) {
    return { ok: /^\d{6}$/.test(code), demo: true };
  },
  async requestSchoolLink(payload) {
    return { ok: true, status: 'pending', ...payload, demo: true };
  },
  async sendMessage(payload) {
    return { ok: true, ...payload, demo: true };
  },
};
