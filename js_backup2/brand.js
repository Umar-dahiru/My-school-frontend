import { get } from './api.js';


const KEY = 'ss_brand';

export const DEFAULT_BRAND = {
  schoolName: 'Ibnu Abbas Center for Arabic and Islamic Education Yola',
  shortName: 'Ibnu Abbas',
  logo: '',
};


// Last known school name and logo, so pages show them instantly.
export function cachedBrand() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}


export async function fetchBrand() {
  const brand = await get('/public/branding');

  localStorage.setItem(KEY, JSON.stringify(brand));

  return brand;
}
