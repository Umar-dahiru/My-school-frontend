import {
  platformGet, platformPost, platformPatch, platformUser,
  platformToken, clearPlatformSession,
} from './platform-api.js';

const $ = (selector) => document.querySelector(selector);
const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const moneylessCount = (value) => Number(value || 0).toLocaleString();
const state = { schools: [], query: '', status: '' };

function showMessage(message, type = 'error') {
  const box = $('#notice');
  box.textContent = message;
  box.className = 'notice ' + type;
  box.hidden = false;
}
function hideMessage() { $('#notice').hidden = true; }

if (!platformToken() || !platformUser()?.isPlatformAdmin) {
  location.replace('platform-login.html');
} else {
  start();
}

async function start() {
  $('#admin-name').textContent = platformUser()?.name || 'Platform administrator';
  $('#logout').addEventListener('click', () => {
    clearPlatformSession();
    location.replace('platform-login.html');
  });
  $('#search').addEventListener('input', (event) => {
    state.query = event.target.value.trim();
    renderSchools();
  });
  $('#status-filter').addEventListener('change', (event) => {
    state.status = event.target.value;
    loadSchools();
  });
  $('#refresh').addEventListener('click', loadSchools);
  $('#create-school').addEventListener('click', () => {
    $('#provision-panel').hidden = false;
    $('#school-name').focus();
  });
  $('#cancel-provision').addEventListener('click', () => {
    $('#provision-form').reset();
    $('#provision-panel').hidden = true;
  });
  $('#provision-form').addEventListener('submit', provisionSchool);

  try {
    const session = await platformGet('/auth/me');
    if (!session.user?.isPlatformAdmin) throw new Error('Platform administrator access is required.');
    await loadSchools();
  } catch (error) {
    showMessage(error.message);
  }
}

async function loadSchools() {
  hideMessage();
  $('#school-list').innerHTML = '<p class="muted">Loading schools…</p>';
  try {
    const result = await platformGet('/platform/schools', {
      q: state.query,
      status: state.status,
      limit: 100,
    });
    state.schools = result.data || [];
    renderSchools();
  } catch (error) {
    showMessage(error.message);
    $('#school-list').innerHTML = '<p class="muted">School records could not be loaded.</p>';
  }
}

function renderSchools() {
  const rows = state.schools.filter((school) => {
    const q = state.query.toLowerCase();
    return !q || school.name.toLowerCase().includes(q) || school.schoolCode.toLowerCase().includes(q);
  });
  $('#total-schools').textContent = moneylessCount(state.schools.length);
  $('#active-schools').textContent = moneylessCount(state.schools.filter((s) => s.status === 'active').length);
  $('#suspended-schools').textContent = moneylessCount(state.schools.filter((s) => s.status === 'suspended').length);
  if (!rows.length) {
    $('#school-list').innerHTML = '<div class="empty-state"><h3>No schools found</h3><p>Register a school to start building your tenant directory.</p></div>';
    return;
  }
  $('#school-list').innerHTML = rows.map((school) => `
    <article class="school-row">
      <div class="school-main">
        <strong>${esc(school.name)}</strong>
        <span class="muted">${esc(school.schoolCode)} · Added ${school.createdAt ? new Date(school.createdAt).toLocaleDateString() : '—'}</span>
      </div>
      <span class="status ${esc(school.status)}">${esc(school.status)}</span>
      <button class="button button-secondary" type="button" data-school-status="${esc(school.id)}" data-next-status="${school.status === 'active' ? 'suspended' : 'active'}">
        ${school.status === 'active' ? 'Suspend' : 'Activate'}
      </button>
    </article>`).join('');
  $('#school-list').querySelectorAll('[data-school-status]').forEach((button) => {
    button.addEventListener('click', () => changeSchoolStatus(button));
  });
}

async function changeSchoolStatus(button) {
  const school = state.schools.find((item) => item.id === button.dataset.schoolStatus);
  if (!school) return;
  const reason = window.prompt(`Reason for changing ${school.name} to ${button.dataset.nextStatus}:`);
  if (!reason || reason.trim().length < 3) return;
  button.disabled = true;
  try {
    await platformPatch(`/platform/schools/${school.id}/status`, {
      status: button.dataset.nextStatus,
      reason: reason.trim(),
    });
    showMessage(`${school.name} is now ${button.dataset.nextStatus}.`, 'success');
    await loadSchools();
  } catch (error) {
    showMessage(error.message);
  } finally {
    button.disabled = false;
  }
}

async function provisionSchool(event) {
  event.preventDefault();
  hideMessage();
  const form = event.currentTarget;
  const submit = form.querySelector('[type="submit"]');
  const data = Object.fromEntries(new FormData(form).entries());
  data.name = data.name.trim();
  data.academicYear = data.academicYear.trim();
  data.address = data.address.trim();
  data.principal = data.principal.trim();
  data.adminName = data.adminName.trim();
  data.adminEmail = data.adminEmail.trim();
  submit.disabled = true;
  submit.textContent = 'Creating school…';
  try {
    const result = await platformPost('/platform/schools', data);
    form.reset();
    $('#provision-panel').hidden = true;
    $('#created-school').innerHTML = `
      <strong>School tenant created successfully</strong>
      <span>${esc(result.school.name)} · School code: <b>${esc(result.school.schoolCode)}</b></span>
      <span>Initial administrator: ${esc(result.administrator.email)}</span>
      <small>Next: register and verify the school's domain before school users can sign in. Deliver the administrator's initial password securely.</small>`;
    $('#created-school').hidden = false;
    await loadSchools();
  } catch (error) {
    showMessage(error.message);
  } finally {
    submit.disabled = false;
    submit.textContent = 'Create school';
  }
}
