import { token } from './api.js';
import { fetchBrand, DEFAULT_BRAND } from './brand.js';

// Check again in the module in case a session was created before this script ran.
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
        image.src = brand.logo;
        image.alt = `${brand.schoolName} logo`;
        image.hidden = false;
        $(markId).hidden = true;
      }
    }
  }

  // Render a safe default immediately, then load the identity from this school's DB.
  applyBrand(DEFAULT_BRAND);
  fetchBrand().then(applyBrand).catch(() => {
    // Keep the SmartSchool fallback if public branding is temporarily unavailable.
  });
}
