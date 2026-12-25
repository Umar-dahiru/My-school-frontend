// Nextech SMS uses the Cloudflare Worker API. Existing client-school
// deployments sharing this repository remain isolated on their Render API.
const hostname = window.location.hostname.toLowerCase();
const isLegacySchoolHost =
  hostname === 'localhost' ||
  hostname === '127.0.0.1' ||
  hostname.includes('ibno-abbas-testing') ||
  hostname.includes('ibnu-abbas') ||
  hostname.includes('ibnuabbasstaff') ||
  hostname.includes('smartschool') ||
  hostname.includes('elkanemi');

export const API_URL = isLegacySchoolHost
  ? "https://my-school-backend-q6cg.onrender.com/api"
  : "https://nextech-sms-api.umardahiru749.workers.dev/api";
export const USES_REFRESH_SESSIONS = !isLegacySchoolHost;
