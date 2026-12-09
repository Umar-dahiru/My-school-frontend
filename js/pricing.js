import { API_URL } from './config.js';

const list = document.getElementById('module-list');
const status = document.getElementById('catalogue-status');
const countEl = document.getElementById('selection-count');
const estimateCount = document.getElementById('estimate-count');
const totalEl = document.getElementById('estimate-total');
const cta = document.getElementById('estimate-register');
const selected = new Map();
let catalogue = [];

function money(amount, currency) {
  const value = Number(amount || 0);
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return currency + ' ' + value.toLocaleString('en-NG', { maximumFractionDigits: 2 });
  }
}

function renderEstimate() {
  const items = [...selected.values()];
  if (countEl) countEl.textContent = items.length + (items.length === 1 ? ' selected' : ' selected');
  if (estimateCount) estimateCount.textContent = String(items.length);
  if (!items.length) {
    if (totalEl) totalEl.textContent = '—';
    const period = document.getElementById('estimate-period');
    if (period) period.textContent = 'Select modules to see your term estimate';
    return;
  }
  const currency = items[0].currency;
  const total = items.reduce((sum, item) => sum + Number(item.pricePerTerm || 0), 0);
  if (totalEl) totalEl.textContent = money(total, currency);
  const period = document.getElementById('estimate-period');
  if (period) period.textContent = 'Per academic term · ' + currency;
}

function saveSelection() {
  const items = [...selected.values()];
  try {
    sessionStorage.setItem('nextech_selected_modules', JSON.stringify(items));
  } catch {}
  renderEstimate();
}

function renderCatalogue(features) {
  catalogue = features.filter((item) => item && item.featureKey && item.name && item.currency);
  if (!catalogue.length) {
    status.textContent = 'No optional modules have been published yet. The core school workspace remains available after approval.';
    return;
  }
  status.textContent = 'Select the optional modules your school may need. Prices are set by Nextech and shown per term.';
  list.innerHTML = '';
  for (const feature of catalogue) {
    const label = document.createElement('label');
    label.className = 'module-option';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = feature.featureKey;
    input.setAttribute('aria-label', 'Select ' + feature.name);
    const copy = document.createElement('span');
    copy.className = 'module-copy';
    const name = document.createElement('strong');
    name.textContent = feature.name;
    const description = document.createElement('small');
    description.textContent = feature.description || 'Optional school module';
    const price = document.createElement('span');
    price.className = 'module-price';
    price.textContent = Number(feature.pricePerTerm) === 0 ? 'Included' : money(feature.pricePerTerm, feature.currency);
    const period = document.createElement('small');
    period.textContent = Number(feature.pricePerTerm) === 0 ? '' : ' / term';
    price.append(period);
    copy.append(name, description, price);
    label.append(input, copy);
    input.addEventListener('change', () => {
      if (input.checked) {
        const currentCurrency = selected.size ? [...selected.values()][0].currency : feature.currency;
        if (currentCurrency !== feature.currency) {
          input.checked = false;
          status.classList.add('error');
          status.textContent = 'Selected modules must use the same currency. Clear your current selection before choosing a module priced in ' + feature.currency + '.';
          return;
        }
        selected.set(feature.featureKey, feature);
        label.classList.add('is-selected');
      } else {
        selected.delete(feature.featureKey);
        label.classList.remove('is-selected');
      }
      status.classList.remove('error');
      status.textContent = 'Select the optional modules your school may need. Prices are set by Nextech and shown per term.';
      saveSelection();
    });
    list.append(label);
  }
}

async function loadCatalogue() {
  if (!list || !status) return;
  try {
    const response = await fetch(API_URL + '/public/features', { headers: { Accept: 'application/json' } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'Pricing catalogue is not available right now.');
    renderCatalogue(Array.isArray(payload.data) ? payload.data : []);
    renderEstimate();
  } catch (error) {
    status.classList.add('error');
    status.textContent = 'We could not load live module prices. You can still register your school; current module prices will be available in the school dashboard after approval.';
  }
}

cta?.addEventListener('click', () => {
  saveSelection();
});
loadCatalogue();
