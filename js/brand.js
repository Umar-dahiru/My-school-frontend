import { get } from './api.js';

const KEY_PREFIX = 'ss_brand:';
export const DEFAULT_BRAND = { schoolName: 'Nextech SMS', shortName: 'Nextech SMS', logo: '' };

export function cachedBrand(schoolCode) {
  if (!schoolCode) return null;
  try {
    return JSON.parse(localStorage.getItem(KEY_PREFIX + schoolCode.trim().toUpperCase())) || null;
  } catch {
    return null;
  }
}

export async function fetchBrand(schoolCode) {
  const code = String(schoolCode || '').trim().toUpperCase();
  if (!code) throw new Error('Enter your school code to load school branding.');
  const brand = await get('/public/branding', { schoolCode: code });
  localStorage.setItem(KEY_PREFIX + code, JSON.stringify(brand));
  return brand;
}
