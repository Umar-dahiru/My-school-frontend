import { API_URL } from './config.js';

const form = document.querySelector('#school-registration-form');
const message = document.querySelector('#registration-message');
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
      message.className = 'registration-message success';
      message.textContent = 'Application submitted successfully. Nextech will review your school details. No tenant or school code has been created yet.';
      message.hidden = false;
      message.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (error) {
      message.className = 'registration-message error';
      message.textContent = error.message;
      message.hidden = false;
    } finally {
      submit.disabled = false;
      submit.innerHTML = 'Submit application <span aria-hidden="true">→</span>';
    }
  });
}