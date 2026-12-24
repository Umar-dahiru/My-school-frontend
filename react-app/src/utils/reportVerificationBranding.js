export const DEFAULT_VERIFICATION_BRAND_COLOR = '#065f46';

export function verificationBrandColor(value) {
  return /^#[0-9a-fA-F]{6}$/.test(value || '')
    ? value
    : DEFAULT_VERIFICATION_BRAND_COLOR;
}
