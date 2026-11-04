import en from './translations/en.js';
import ar from './translations/ar.js';

const LANGUAGE_KEY = 'ss_language';
const SUPPORTED = ['en', 'ar'];
const messages = { en, ar };

export function getLanguage() {
  const saved = localStorage.getItem(LANGUAGE_KEY);
  return SUPPORTED.includes(saved) ? saved : 'en';
}

export function t(key) {
  const language = getLanguage();
  return messages[language]?.[key] ?? messages.en[key] ?? key;
}

export function setLanguage(language) {
  if (!SUPPORTED.includes(language)) return false;
  localStorage.setItem(LANGUAGE_KEY, language);
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  return true;
}

export function initializeLanguage() {
  setLanguage(getLanguage());
}

export function toggleLanguage() {
  setLanguage(getLanguage() === 'en' ? 'ar' : 'en');
  location.reload();
}
