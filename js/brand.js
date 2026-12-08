import { get } from './api.js';

export const DEFAULT_BRAND = { schoolName: 'Nextech SMS', shortName: 'Nextech SMS', logo: '' };

// Public branding is resolved by the verified hostname in the browser Origin.
// Do not cache by school code: the school domain is the tenant identifier.
let brandPromise;
export async function fetchBrand() {
  if (!brandPromise) {
    brandPromise = get('/public/branding').catch((error) => {
      brandPromise = null;
      throw error;
    });
  }
  return brandPromise;
}
