import en from './translations/en.js';
import ar from './translations/ar.js';
import { patch, token, savedUser, setSession } from './api.js';

const LANGUAGE_KEY = 'ss_language';
const SUPPORTED = ['en', 'ar'];
const messages = { en, ar };

function escapeRegExp(value) {
  return value.replace(/[\\^$.*+?()[\]{}|]/g, '\\const messages = { en, ar };
');
}

const dynamicTextPatterns = Object.keys(en)
  .filter((key) => key.startsWith('text.') && key.includes('{value}'))
  .map((key) => ({
    regex: new RegExp('^' + key.slice(5).split('{value}').map(escapeRegExp).join('(.+?)') + '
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

export async function toggleLanguage() {
  const next = getLanguage() === 'en' ? 'ar' : 'en';
  setLanguage(next);

  const account = savedUser();
  if (token() && account) {
    try {
      await patch('/auth/language', { preferredLanguage: next });
      setSession(token(), { ...account, preferredLanguage: next });
    } catch (error) {
      console.warn('Could not sync language preference:', error.message);
    }
  }

  location.reload();
}

export function translateText(value) {
  if (typeof value !== 'string') return value;
  const clean = value.trim();
  if (!clean) return value;

  const exact = t('text.' + clean);
  if (exact !== 'text.' + clean) return value.replace(clean, exact);

  for (const pattern of dynamicTextPatterns) {
    const match = clean.match(pattern.regex);
    if (!match) continue;
    let translated = pattern.translated;
    match.slice(1).forEach((part) => { translated = translated.replace('{value}', part); });
    return value.replace(clean, translated);
  }

  if (clean.startsWith('Welcome, ')) return value.replace('Welcome, ', 'مرحبًا، ');

  const recordCount = clean.match(/^(\d+) record\(s\)$/);
  if (recordCount) return value.replace(clean, recordCount[1] + ' سجل');

  return value;
}

const SAFE_DATA_LABELS = new Set([
  'Active', 'Inactive', 'Disabled', 'Enabled', 'Male', 'Female',
  'Present', 'Absent', 'Late', 'Excused', 'Pending', 'Approved',
  'Rejected', 'Submitted', 'Draft', 'admin', 'teacher',
]);

function shouldTranslateTextNode(node) {
  const parent = node?.parentElement;
  if (!parent || parent.closest('[data-no-translate], .rich, b, strong')) return false;

  if (parent.closest('td')) {
    const uiControl = parent.closest('button, a, .tag, .status');
    if (!uiControl && !SAFE_DATA_LABELS.has(node.nodeValue.trim())) return false;
  }
  return true;
}

function translateElement(element) {
  if (!element || element.nodeType !== Node.ELEMENT_NODE) return;
  if (element.closest('[data-no-translate], .rich')) return;

  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!shouldTranslateTextNode(node)) continue;
    const translated = translateText(node.nodeValue);
    if (translated !== node.nodeValue) node.nodeValue = translated;
  }

  ['placeholder', 'title', 'aria-label', 'data-label', 'data-busy'].forEach((attribute) => {
    if (!element.hasAttribute(attribute)) return;
    const original = element.getAttribute(attribute);
    const translated = translateText(original);
    if (translated !== original) element.setAttribute(attribute, translated);
  });
}

export function startDomTranslation(root = document.body) {
  if (getLanguage() !== 'ar' || !root) return null;

  translateElement(root);

  const observer = new MutationObserver((records) => {
    records.forEach((record) => {
      record.addedNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          if (!shouldTranslateTextNode(node)) return;
          const translated = translateText(node.nodeValue);
          if (translated !== node.nodeValue) node.nodeValue = translated;
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          translateElement(node);
        }
      });
    });
  });

  observer.observe(root, { childList: true, subtree: true });
  return observer;
}
),
    translated: ar[key],
  }));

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

export async function toggleLanguage() {
  const next = getLanguage() === 'en' ? 'ar' : 'en';
  setLanguage(next);

  const account = savedUser();
  if (token() && account) {
    try {
      await patch('/auth/language', { preferredLanguage: next });
      setSession(token(), { ...account, preferredLanguage: next });
    } catch (error) {
      console.warn('Could not sync language preference:', error.message);
    }
  }

  location.reload();
}

export function translateText(value) {
  if (typeof value !== 'string') return value;
  const clean = value.trim();
  if (!clean) return value;

  const exact = t('text.' + clean);
  if (exact !== 'text.' + clean) return value.replace(clean, exact);

  if (clean.startsWith('Welcome, ')) return value.replace('Welcome, ', 'مرحبًا، ');

  const recordCount = clean.match(/^(\d+) record\(s\)$/);
  if (recordCount) return value.replace(clean, recordCount[1] + ' سجل');

  return value;
}

const SAFE_DATA_LABELS = new Set([
  'Active', 'Inactive', 'Disabled', 'Enabled', 'Male', 'Female',
  'Present', 'Absent', 'Late', 'Excused', 'Pending', 'Approved',
  'Rejected', 'Submitted', 'Draft', 'admin', 'teacher',
]);

function shouldTranslateTextNode(node) {
  const parent = node?.parentElement;
  if (!parent || parent.closest('[data-no-translate], .rich, b, strong')) return false;

  if (parent.closest('td')) {
    const uiControl = parent.closest('button, a, .tag, .status');
    if (!uiControl && !SAFE_DATA_LABELS.has(node.nodeValue.trim())) return false;
  }
  return true;
}

function translateElement(element) {
  if (!element || element.nodeType !== Node.ELEMENT_NODE) return;
  if (element.closest('[data-no-translate], .rich')) return;

  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!shouldTranslateTextNode(node)) continue;
    const translated = translateText(node.nodeValue);
    if (translated !== node.nodeValue) node.nodeValue = translated;
  }

  ['placeholder', 'title', 'aria-label', 'data-label', 'data-busy'].forEach((attribute) => {
    if (!element.hasAttribute(attribute)) return;
    const original = element.getAttribute(attribute);
    const translated = translateText(original);
    if (translated !== original) element.setAttribute(attribute, translated);
  });
}

export function startDomTranslation(root = document.body) {
  if (getLanguage() !== 'ar' || !root) return null;

  translateElement(root);

  const observer = new MutationObserver((records) => {
    records.forEach((record) => {
      record.addedNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          if (!shouldTranslateTextNode(node)) return;
          const translated = translateText(node.nodeValue);
          if (translated !== node.nodeValue) node.nodeValue = translated;
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          translateElement(node);
        }
      });
    });
  });

  observer.observe(root, { childList: true, subtree: true });
  return observer;
}
