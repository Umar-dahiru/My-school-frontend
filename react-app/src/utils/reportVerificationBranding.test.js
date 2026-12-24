import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VERIFICATION_BRAND_COLOR,
  verificationBrandColor,
} from './reportVerificationBranding.js';

test('verification page uses the issuing school accent when it is a valid hex colour', () => {
  assert.equal(verificationBrandColor('#123ABC'), '#123ABC');
});

test('verification page falls back to the app theme when school accent is missing or invalid', () => {
  assert.equal(verificationBrandColor(null), DEFAULT_VERIFICATION_BRAND_COLOR);
  assert.equal(verificationBrandColor(''), DEFAULT_VERIFICATION_BRAND_COLOR);
  assert.equal(verificationBrandColor('url(javascript:alert(1))'), DEFAULT_VERIFICATION_BRAND_COLOR);
});
