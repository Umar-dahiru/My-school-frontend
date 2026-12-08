// Nextech SMS uses the Cloudflare Worker API. Legacy school deployments
// sharing this branch continue using their isolated Render testing API.
const hostname = window.location.hostname.toLowerCase();
const isLegacySchoolHost =
  hostname.includes('ibno-abbas-testing') ||
  hostname.includes('ibnu-abbas') ||
  hostname.includes('ibnuabbasstaff') ||
  hostname.includes('smartschool') ||
  hostname.includes('elkanemi');

export const API_URL = isLegacySchoolHost
  ? "https://ibno-abbas-backend-testing.onrender.com/api"
  : "https://nextech-sms-api.umardahiru749.workers.dev/api";
