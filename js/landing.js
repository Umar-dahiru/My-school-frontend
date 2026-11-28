import { token } from './api.js';
import { cachedBrand, fetchBrand, DEFAULT_BRAND } from './brand.js';

if (token()) {
  location.replace('pages/dashboard.html');
} else {
  const $ = (id) => document.getElementById(id);

  function applyBrand(data) {
    const brand = {
      schoolName: String(data?.schoolName || DEFAULT_BRAND.schoolName),
      shortName: String(data?.shortName || data?.schoolName || DEFAULT_BRAND.shortName),
      logo: typeof data?.logo === 'string' ? data.logo : '',
    };

    document.title = `Welcome to ${brand.shortName} | School Portal`;
    $('brand-full').textContent = brand.schoolName;
    $('brand-short').textContent = brand.shortName;
    $('footer-name').textContent = brand.shortName;

    if (brand.logo) {
      for (const [imageId, markId] of [['brand-logo', 'brand-mark'], ['footer-logo', 'footer-mark']]) {
        const image = $(imageId);
        image.onload = () => { image.hidden = false; $(markId).hidden = true; };
        image.onerror = () => { image.hidden = true; $(markId).hidden = false; };
        image.src = brand.logo;
      }
    }
  }

  // Use the last known DB branding immediately, then refresh it from this deployment's API.
  applyBrand(cachedBrand() || DEFAULT_BRAND);
  fetchBrand().then(applyBrand).catch(() => {
    // Keep the cached/default school identity if the public branding endpoint is unavailable.
  });
}
