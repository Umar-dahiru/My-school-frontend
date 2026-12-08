import { get } from './api.js';

export const DEFAULT_BRAND = { schoolName: 'Nextech SMS', shortName: 'Nextech SMS', logo: '' };

// Keep the existing dashboard import contract while resolving branding by the
// verified hostname instead of a user-entered school code.
let brandPromise;
let brandCache = null;

export function cachedBrand() {
  return brandCache;
}

export async function fetchBrand() {
  if (!brandPromise) {
    brandPromise = get('/public/branding')
      .then((brand) => {
        brandCache = brand;
        return brand;
      })
      .catch((error) => {
        brandPromise = null;
        throw error;
      });
  }
  return brandPromise;
}
