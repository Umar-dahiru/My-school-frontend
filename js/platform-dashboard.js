import {
  platformGet, platformPatch, platformPost, platformUser,
  platformToken, clearPlatformSession,
} from './platform-api.js';

const $ = (selector) => document.querySelector(selector);
const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const moneylessCount = (value) => Number(value || 0).toLocaleString();
const state = { schools: [], query: '', status: '', applications: [], applicationQuery: '', applicationStatus: 'pending', features: [], paymentOrders: [] };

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
  $('#refresh-applications').addEventListener('click', loadApplications);
  $('#refresh-features').addEventListener('click', loadFeatures);
  $('#refresh-payment-queue').addEventListener('click', loadPaymentQueue);
  $('#feature-form').addEventListener('submit', saveFeature);
  $('#cancel-feature-edit').addEventListener('click', resetFeatureForm);
  $('#refresh-features').addEventListener('click', loadFeatures);
  $('#feature-form').addEventListener('submit', createFeature);
  $('#application-search').addEventListener('input', (event) => {
    state.applicationQuery = event.target.value.trim();
    loadApplications();
  });
  $('#application-status').addEventListener('change', (event) => {
    state.applicationStatus = event.target.value;
    loadApplications();
  });
  try {
    const session = await platformGet('/auth/me');
    if (!session.user?.isPlatformAdmin) throw new Error('Platform administrator access is required.');
    await Promise.all([loadSchools(), loadApplications(), loadFeatures()]);
    await loadPaymentQueue();
  } catch (error) {
    showMessage(error.message);
  }
}

async function loadPaymentQueue() {
  const list = $('#payment-queue');
  list.innerHTML = '<p class="muted">Loading payment submissions…</p>';
  try {
    if (!state.schools.length) {
      const schools = await platformGet('/platform/schools', { limit: 100 });
      state.schools = schools.data || [];
    }
    const results = await Promise.all(state.schools.map(async (school) => {
      const response = await platformGet(`/platform/schools/${school.id}/feature-orders`);
      return (response.data || [])
        .filter((order) => order.status === 'pending_review')
        .map((order) => ({ ...order, schoolId: school.id, schoolName: school.name }));
    }));
    state.paymentOrders = results.flat();
    renderPaymentQueue();
  } catch (error) {
    list.innerHTML = '<p class="muted">Payment submissions could not be loaded.</p>';
    showMessage(error.message);
  }
}

function renderPaymentQueue() {
  const list = $('#payment-queue');
  if (!state.paymentOrders.length) {
    list.innerHTML = '<div class="empty-state"><h3>No payments awaiting review</h3><p>School module payment submissions will appear here.</p></div>';
    return;
  }
  list.innerHTML = state.paymentOrders.map((order) => `
    <article class="payment-row">
      <div class="payment-main">
        <strong>${esc(order.schoolName)}</strong>
        <span class="muted">${esc(order.academicYear)} · ${esc(order.term)} · Revision ${esc(order.revision)}</span>
        <span>${(order.items || []).map((item) => esc(item.featureName)).join(' · ')}</span>
        <span class="muted">Reference: ${esc(order.paymentReference || 'Not supplied')}</span>
        ${order.paymentEvidenceUrl ? `<a href="${esc(order.paymentEvidenceUrl)}" target="_blank" rel="noopener noreferrer">Open payment evidence</a>` : '<small class="muted">No evidence link supplied</small>'}
      </div>
      <div class="payment-total">${esc(order.currency)} ${Number(order.amountPaid || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
      <button class="button button-primary" type="button" data-payment-decision="approve" data-school-id="${esc(order.schoolId)}" data-order-id="${esc(order.id)}">Approve</button>
      <button class="button button-secondary" type="button" data-payment-decision="reject" data-school-id="${esc(order.schoolId)}" data-order-id="${esc(order.id)}">Reject</button>
    </article>`).join('');
  list.querySelectorAll('[data-payment-decision]').forEach((button) => {
    button.addEventListener('click', () => decidePayment(button));
  });
}

async function decidePayment(button) {
  const order = state.paymentOrders.find((item) => item.id === button.dataset.orderId);
  if (!order) return;
  const decision = button.dataset.paymentDecision;
  let note = '';
  let expiresAt;
  if (decision === 'approve') {
    const expiry = window.prompt(
      'Enter the final date of this module access (YYYY-MM-DD). Access expires after this date:',
      ''
    );
    if (expiry === null) return;
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(expiry) || Number.isNaN(Date.parse(expiry))) {
      showMessage('Enter the expiry date in YYYY-MM-DD format.');
      return;
    }
    expiresAt = expiry;
    note = window.prompt('Optional approval note:', '') || '';
  } else {
    note = window.prompt('Reason for rejecting this payment:') || '';
    if (note.trim().length < 3) return;
  }
  button.disabled = true;
  try {
    await platformPost(`/platform/schools/${order.schoolId}/feature-orders/${order.id}/decision`, {
      decision,
      note: note.trim(),
      ...(expiresAt ? { expiresAt } : {}),
    });
    showMessage(
      decision === 'approve'
        ? `Payment approved. Modules are now active for ${order.schoolName}.`
        : `Payment rejected for ${order.schoolName}.`,
      'success'
    );
    await Promise.all([loadPaymentQueue(), loadSchools()]);
  } catch (error) {
    showMessage(error.message);
  } finally {
    button.disabled = false;
  }
}

async function loadFeatures() {
  const list = $('#feature-list');
  list.innerHTML = '<p class="muted">Loading feature catalogue…</p>';
  try {
    const result = await platformGet('/platform/features');
    state.features = result.data || [];
    renderFeatures();
  } catch (error) {
    list.innerHTML = '<p class="muted">Feature catalogue could not be loaded.</p>';
    showMessage(error.message);
  }
}

function renderFeatures() {
  const list = $('#feature-list');
  if (!state.features.length) {
    list.innerHTML = '<div class="empty-state"><h3>No modules configured</h3><p>Add the modules schools will be able to purchase. No prices are preconfigured.</p></div>';
    return;
  }
  list.innerHTML = state.features.map((feature) => `
    <article class="feature-row">
      <div class="feature-row-main">
        <strong>${esc(feature.name)}</strong>
        <code>${esc(feature.featureKey)}</code>
        <span class="muted">${esc(feature.description || 'No description')}</span>
      </div>
      <div class="feature-row-price">₦${Number(feature.pricePerTerm || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}<small>per term</small></div>
      <span class="status ${feature.isActive ? 'active' : 'archived'}">${feature.isActive ? 'active' : 'inactive'}</span>
      <button class="button button-secondary" type="button" data-feature-edit="${esc(feature.id)}">Edit</button>
    </article>`).join('');
  list.querySelectorAll('[data-feature-edit]').forEach((button) => {
    button.addEventListener('click', () => editFeature(button));
  });
}

async function createFeature(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const payload = {
    featureKey: data.featureKey.trim(),
    name: data.name.trim(),
    description: data.description.trim(),
    pricePerTerm: Number(data.pricePerTerm),
    currency: 'NGN',
    isActive: true,
  };
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    await platformPost('/platform/features', payload);
    form.reset();
    form.elements.pricePerTerm.value = '0';
    showMessage('Feature added to the catalogue.', 'success');
    await loadFeatures();
  } catch (error) {
    showMessage(error.message);
  } finally {
    button.disabled = false;
  }
}

async function editFeature(button) {
  const feature = state.features.find((item) => item.id === button.dataset.featureEdit);
  if (!feature) return;
  const priceInput = window.prompt(`Price per term in NGN for ${feature.name}:`, String(feature.pricePerTerm));
  if (priceInput === null) return;
  const price = Number(priceInput);
  if (!Number.isFinite(price) || price < 0 || Math.round(price * 100) !== price * 100) {
    showMessage('Enter a valid NGN price with no more than two decimal places.');
    return;
  }
  const statusInput = window.prompt('Set catalogue status to active or inactive:', feature.isActive ? 'active' : 'inactive');
  if (statusInput === null) return;
  const normalizedStatus = statusInput.trim().toLowerCase();
  if (!['active', 'inactive'].includes(normalizedStatus)) {
    showMessage('Enter either active or inactive.');
    return;
  }
  const isActive = normalizedStatus === 'active';
  button.disabled = true;
  try {
    await platformPatch(`/platform/features/${feature.id}`, {
      featureKey: feature.featureKey,
      name: feature.name,
      description: feature.description || '',
      pricePerTerm: price,
      currency: feature.currency || 'NGN',
      isActive,
    });
    showMessage('Feature catalogue entry updated.', 'success');
    await loadFeatures();
  } catch (error) {
    showMessage(error.message);
  } finally {
    button.disabled = false;
  }
}

async function loadFeatures() {
  const list = $('#feature-catalog-list');
  list.innerHTML = '<p class="muted">Loading feature catalogue…</p>';
  try {
    const result = await platformGet('/platform/features');
    state.features = result.data || [];
    renderFeatures();
  } catch (error) {
    list.innerHTML = '<p class="muted">Feature catalogue could not be loaded.</p>';
    showMessage(error.message);
  }
}

function renderFeatures() {
  const list = $('#feature-catalog-list');
  if (!state.features.length) {
    list.innerHTML = '<div class="empty-state"><h3>No modules configured</h3><p>Create a module and set its term price before publishing it to schools.</p></div>';
    return;
  }
  list.innerHTML = state.features.map((feature) => `
    <article class="school-row">
      <div class="school-main">
        <strong>${esc(feature.name)}</strong>
        <span class="muted">${esc(feature.featureKey)} · ${esc(feature.description || 'No description')}</span>
        <span class="muted">${esc(feature.currency)} ${Number(feature.pricePerTerm || 0).toLocaleString()} per term</span>
      </div>
      <span class="status ${feature.isActive ? 'active' : 'suspended'}">${feature.isActive ? 'Published' : 'Unpublished'}</span>
      <button class="button button-secondary" type="button" data-edit-feature="${esc(feature.id)}">Edit</button>
    </article>`).join('');
  list.querySelectorAll('[data-edit-feature]').forEach((button) => {
    button.addEventListener('click', () => editFeature(button.dataset.editFeature));
  });
}

function editFeature(featureId) {
  const feature = state.features.find((item) => item.id === featureId);
  if (!feature) return;
  const form = $('#feature-form');
  form.elements.featureId.value = feature.id;
  form.elements.featureKey.value = feature.featureKey;
  form.elements.featureKey.disabled = true;
  form.elements.name.value = feature.name;
  form.elements.description.value = feature.description || '';
  form.elements.pricePerTerm.value = feature.pricePerTerm;
  form.elements.currency.value = feature.currency;
  form.elements.isActive.checked = Boolean(feature.isActive);
  $('#feature-form-title').textContent = 'Editing ' + feature.name;
  $('#save-feature').textContent = 'Save module';
  $('#cancel-feature-edit').hidden = false;
  form.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetFeatureForm() {
  const form = $('#feature-form');
  form.reset();
  form.elements.featureId.value = '';
  form.elements.featureKey.disabled = false;
  form.elements.currency.value = 'NGN';
  form.elements.isActive.checked = false;
  $('#feature-form-title').textContent = 'Add a module';
  $('#save-feature').textContent = 'Add module';
  $('#cancel-feature-edit').hidden = true;
}

async function saveFeature(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const featureId = form.elements.featureId.value;
  const body = {
    featureKey: form.elements.featureKey.value.trim(),
    name: form.elements.name.value.trim(),
    description: form.elements.description.value.trim(),
    pricePerTerm: Number(form.elements.pricePerTerm.value),
    currency: form.elements.currency.value.trim().toUpperCase(),
    isActive: form.elements.isActive.checked,
  };
  const button = $('#save-feature');
  button.disabled = true;
  try {
    if (featureId) await platformPut(`/platform/features/${featureId}`, body);
    else await platformPost('/platform/features', body);
    resetFeatureForm();
    showMessage(featureId ? 'Module updated.' : 'Module added.', 'success');
    await loadFeatures();
  } catch (error) {
    showMessage(error.message);
  } finally {
    button.disabled = false;
  }
}

async function loadApplications() {
  const list = $('#application-list');
  list.innerHTML = '<p class="muted">Loading applications…</p>';
  try {
    const result = await platformGet('/platform/school-applications', {
      status: state.applicationStatus,
      q: state.applicationQuery,
    });
    state.applications = result.data || [];
    renderApplications();
  } catch (error) {
    list.innerHTML = '<p class="muted">Applications could not be loaded.</p>';
    showMessage(error.message);
  }
}

function renderApplications() {
  const list = $('#application-list');
  if (!state.applications.length) {
    list.innerHTML = '<div class="empty-state"><h3>No applications found</h3><p>New school registrations will appear here for review.</p></div>';
    return;
  }
  list.innerHTML = state.applications.map((application) => `
    <article class="school-row">
      <div class="school-main">
        <strong>${esc(application.schoolName)}</strong>
        <span class="muted">${esc(application.applicantName)} · ${esc(application.applicantEmail)} · ${esc(application.applicantPhone || 'No phone')}</span>
        <span class="muted">Academic year: ${esc(application.academicYear)} · Submitted ${application.createdAt ? new Date(application.createdAt).toLocaleDateString() : '—'}</span>
        ${application.reviewNote ? `<span class="muted">Review note: ${esc(application.reviewNote)}</span>` : ''}
      </div>
      <span class="status ${esc(application.status)}">${esc(application.status)}</span>
      ${application.status === 'pending' ? `
        <button class="button button-primary" type="button" data-application-decision="approve" data-application-id="${esc(application.id)}">Approve</button>
        <button class="button button-secondary" type="button" data-application-decision="reject" data-application-id="${esc(application.id)}">Reject</button>
      ` : ''}
    </article>`).join('');
  list.querySelectorAll('[data-application-decision]').forEach((button) => {
    button.addEventListener('click', () => decideApplication(button));
  });
}

async function decideApplication(button) {
  const application = state.applications.find((item) => item.id === button.dataset.applicationId);
  if (!application) return;
  const decision = button.dataset.applicationDecision;
  let note = '';
  if (decision === 'reject') {
    const reason = window.prompt(`Reason for rejecting ${application.schoolName}:`);
    if (reason === null || reason.trim().length < 3) return;
    note = reason.trim();
  } else if (!window.confirm(`Approve ${application.schoolName}? This creates its tenant, school code and initial school administrator.`)) {
    return;
  }
  button.disabled = true;
  try {
    const result = await platformPatch(`/platform/school-applications/${application.id}/decision`, {
      decision,
      note,
    });
    if (decision === 'approve' && result.school) {
      $('#created-school').innerHTML = `
        <strong>School tenant created successfully</strong>
        <span>${esc(result.school.name)} · School code: <b>${esc(result.school.schoolCode)}</b></span>
        <span>School administrator: ${esc(result.administrator.email)}</span>
        <small>The applicant's registration password is now the school administrator's login password. The school can sign in using its school code.</small>`;
      $('#created-school').hidden = false;
    }
    showMessage(decision === 'approve' ? 'Application approved and school tenant created.' : 'Application rejected.', 'success');
    await Promise.all([loadApplications(), loadSchools()]);
  } catch (error) {
    showMessage(error.message);
  } finally {
    button.disabled = false;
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

