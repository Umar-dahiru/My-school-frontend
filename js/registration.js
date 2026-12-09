import { API_URL } from './config.js';

const form = document.querySelector('#school-registration-form');
const message = document.querySelector('#registration-message');
const summary = document.getElementById('registration-selection');
const year = document.getElementById('register-year');
if (year) year.textContent = new Date().getFullYear();

if (summary) {
  try {
    const items = JSON.parse(sessionStorage.getItem('nextech_selected_modules') || '[]');
    if (Array.isArray(items) && items.length) {
      const total = items.reduce((sum, item) => sum + Number(item.pricePerTerm || 0), 0);
      const currency = items[0].currency || 'NGN';
      let amount = currency + ' ' + total.toLocaleString('en-NG', { maximumFractionDigits: 2 });
      try { amount = new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(total); } catch {}
      const heading = document.createElement('strong');
      heading.textContent = 'Your saved module estimate';
      const detail = document.createElement('span');
      detail.textContent = items.map((item) => String(item.name || 'Selected module')).join(', ') +
        ' · ' + amount + ' per term. This is a planning estimate only. You will request and activate modules from your school dashboard after approval.';
      summary.replaceChildren(heading, detail);
      summary.hidden = false;
    }
  } catch {}
}

if (form && message) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    message.hidden = true;
    const submit = form.querySelector('[type="submit"]');
    const data = Object.fromEntries(new FormData(form).entries());
    for (const key of Object.keys(data)) data[key] = String(data[key]).trim();
    submit.disabled = true;
    submit.textContent = 'Submitting application…';
    try {
      const response = await fetch(API_URL + '/public/school-applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Your application could not be submitted. Please try again.');
      form.reset();
      try { sessionStorage.removeItem('nextech_selected_modules'); } catch {}
      if (summary) summary.hidden = true;
      message.className = 'registration-message success';
      message.textContent = 'Application submitted successfully. Nextech will review your school details. Your school workspace and school code will be created after approval.';
      message.hidden = false;
      message.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (error) {
      message.className = 'registration-message error';
      message.textContent = error.message;
      message.hidden = false;
    } finally {
      submit.disabled = false;
      submit.innerHTML = 'Submit school application <span>→</span>';
    }
  });
}
