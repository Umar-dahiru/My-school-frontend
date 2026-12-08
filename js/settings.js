import { boot } from './app.js';
import { get, put, post } from './api.js';
import { esc, $, queryAll, toast, safe, field, select, LEVELS } from './utils.js';
import { ic } from './icons.js';


// Shrink a chosen logo to at most 256 pixels so it stays small and fast.
function resizeLogo(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);

    image.onload = () => {
      const scale = Math.min(1, 256 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');

      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);

      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file could not be read as an image.'));
    };

    image.src = url;
  });
}


boot('settings', ['admin'], async (main) => {
  const [settings, brand, grading] = await Promise.all([get('/settings'), get('/public/branding', { schoolCode: localStorage.getItem('ss_school_code') || '' }), get('/grading-config')]);
  let gradingLevels = grading.levels;

  // undefined = keep the current logo, '' = remove it, text = a new logo
  let logo;
  let currentLogo = brand.logo;

  main.innerHTML = `
    <div class="bar"><h2>School settings</h2></div>

    <section class="panel subscription-panel" id="subscription-panel">
      <div class="bar"><div><h3>School modules and subscription</h3><p class="mu small">Your basic dashboard is free. Choose optional modules below. Features activate after Nextech reviews and approves your payment.</p></div><span class="pill" id="subscription-period">Loading term…</span></div>
      <div id="module-status" class="mu small" aria-live="polite">Loading available modules…</div>
      <div id="module-catalog" class="module-catalog"></div>
      <div class="module-order-summary" id="module-order-summary" hidden>
        <div><span class="mu small">Selected modules · term total</span><strong id="module-total">₦0.00</strong></div>
        <button type="button" class="btn" id="save-module-order">Save module selection</button>
      </div>
      <div id="module-current-order" class="module-current-order" hidden></div>
      <form id="module-payment-form" class="module-payment-form" hidden>
        <h4>Submit payment for review</h4>
        <p class="mu small">Pay using the payment instructions supplied by Nextech. Enter your payment reference below. Payment is not activated until the platform administrator verifies it.</p>
        <div class="settings-grid">
          <div>${field("Payment reference", "modulePaymentReference", "")}</div>
          <div>${field("Amount paid (NGN)", "moduleAmountPaid", "", "number", "min=\\"0.01\\" step=\\"0.01\\"")} </div>
          <div class="full">${field("Payment evidence URL (optional)", "modulePaymentEvidenceUrl", "", "url")}</div>
        </div>
        <button class="btn" type="submit" id="submit-module-payment">Submit payment details</button>
      </form>
    </section>

    <div class="panel" style="margin-bottom:16px">
      <h3>${ic('school')} School profile</h3>

      <div class="logo-row">
        <div class="logo-preview" id="preview"></div>
        <div>
          <input type="file" id="logoFile" accept="image/png,image/jpeg">
          <p style="margin:8px 0 0">
            <button type="button" class="btn ghost sm" id="removeLogo">Remove logo</button>
          </p>
          <p class="mu small" style="margin:6px 0 0">PNG or JPEG. A square image looks best. It appears before the school name and on report cards.</p>
        </div>
      </div>

      <div class="settings-grid">
        <div class="full">${field('Full school name', 'schoolName', settings.schoolName)}</div>
        ${field('Short name (sidebar and login)', 'shortName', settings.shortName)}
        ${field('Principal', 'principal', settings.principal)}
        <div class="full">${field('Address', 'address', settings.address)}</div>
      </div>
    </div>

    <div class="panel" style="margin-bottom:16px">
      <h3>${ic('refresh')} Session and admission numbers</h3>

      <div class="settings-grid">
        ${field('Academic year', 'academicYear', settings.academicYear, 'text', 'placeholder="2026/2027"')}
        ${select('Current term', 'currentTerm', ['First Term', 'Second Term', 'Third Term'].map((t) => [t, t]), settings.currentTerm)}
        <div class="full">
          <p class="mu small" style="margin:0 0 8px">Keep the current admission-number format. Each section has its own prefix; the number part and existing student admission numbers are not changed.</p>
          <div class="settings-grid">
            ${LEVELS.map((level) => `
              <div>
                ${field(`${level} admission prefix`, `admissionPrefix_${level}`, settings.admissionSectionPrefixes?.[level] ?? settings.admissionPrefix ?? '', 'text', 'placeholder="2026/2027/"')}
                <p class="mu small" style="margin:-6px 0 0">Example: <b data-prefix-example="${level}"></b>0001</p>
              </div>`).join('')}
          </div>
        </div>
      </div>
    </div>

    <div class="panel" style="margin-bottom:16px">
      <h3>${ic('school')} Education section settings</h3>
      <p class="mu small">Choose which education sections offer elective courses. When disabled, students in that section will not be asked to select an elective. For enabled sections, electives are still selected class by class under Classes → Set offered subjects.</p>
      <div class="settings-grid">
        ${LEVELS.map((level) => `
          <div class="full">
            <label style="flex-direction:row;align-items:center;gap:10px">
              <input type="checkbox" id="electives_${level}" data-electives-level="${level}"${settings.educationSections?.[level]?.electivesEnabled ? ' checked' : ''}>
              <b>${esc(level)}</b> offers elective courses
            </label>
          </div>`).join('')}
      </div>
    </div>
    <div class="panel" style="margin-bottom:16px">
      <h3>${ic('settings')} Term dates, results and attendance rules</h3>

      <div class="settings-grid">
        <div class="full">
          <p class="mu small" style="margin:-6px 0 8px">The closing and resumption dates, next term's fees and the report card header are now set on the Report cards page.</p>
        </div>

        <div class="full">
          <label style="flex-direction:row;align-items:center;gap:10px">
            <input type="checkbox" name="requireApproval"${settings.requireApproval ? ' checked' : ''}>
            Report cards show only approved results
          </label>
          <p class="mu small" style="margin:-6px 0 8px">When on, scores submitted by teachers are reviewed under Results review before they appear on printed report cards. When off, submitted scores appear straight away.</p>
        </div>

        ${field('Teachers can edit attendance for the last (days)', 'attendanceEditDays', settings.attendanceEditDays ?? 3, 'number', 'min="0" max="60"')}
        <div class="full">
          <p class="mu small" style="margin:-6px 0 8px">Today and this many days before it. Older dates need your approval. Use 0 for today only.</p>
        </div>

        ${field('Promotion pass mark (average)', 'promotionPassMark', settings.promotionPassMark ?? 40, 'number', 'min="0" max="100"')}
        ${field('Minimum attendance for promotion (%)', 'promotionMinAttendance', settings.promotionMinAttendance ?? 0, 'number', 'min="0" max="100"')}
        <div class="full">
          <p class="mu small" style="margin:-6px 0 0">Used for the advice on the Promotion page: promote at or above the pass mark, review within 5 points below it, consider repeating below that. Use 0 to ignore attendance.</p>
        </div>
      </div>
    </div>

    <div class="panel" style="margin-bottom:16px">
      <h3>${ic('calculator')} Section grading configuration</h3>
      <p class="mu small">Each level has its own assessment structure. CA components can be enabled or disabled (up to three), and the enabled CA marks plus exam marks must total 100. These settings are stored separately from student assessment records.</p>
      <div class="settings-grid">
        <div><label>Education level<select id="gradeLevel"><option>Nursery</option><option>Primary</option><option>JSS</option><option>SSS</option></select></label></div>
        <div><label>Number of CA columns<select id="caCount"><option value="0">No CA</option><option value="1">1 CA</option><option value="2">2 CAs</option><option value="3">3 CAs</option></select></label></div>
        <div id="caMarkFields" class="full settings-grid"></div>
        <div id="examMarkField"></div>
        <div><label>Total maximum<input id="gradingTotal" type="number" readonly value="100"></label></div>
      </div>
      <h4 style="margin:18px 0 8px">Grade boundaries and remarks</h4>
      <div class="tw grading-table-wrap"><table class="grading-table"><thead><tr><th>Grade</th><th>Minimum mark</th><th>Remark</th></tr></thead><tbody id="gradeRows"></tbody></table></div>
      <div class="bar" style="margin-top:12px"><button type="button" class="btn" id="saveGrading" data-ic="save">Save this level's grading</button><button type="button" class="btn ghost" id="resetGrading">Restore default for this level</button><span class="mu small" id="gradingStatus"></span></div>
      <p class="mu small" style="margin-top:10px">New assessment sheets save a snapshot of the grading rules when first saved. Changes made here apply only to new sheets. Existing sheets keep their migration-assigned grading snapshot and are not regraded.</p>
    </div>

    <button class="btn" id="save" data-ic="save" data-busy="Saving...">Save settings</button>`;


  const moduleState = { period: null, features: [], order: null, selected: new Set(), dirty: false };
  const moduleMoney = (value, currency = 'NGN') => new Intl.NumberFormat('en-NG', {
    style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(Number(value || 0));

  async function loadModuleState() {
    const status = $('#module-status');
    try {
      const [catalog, current] = await Promise.all([
        get('/school-features/catalog'),
        get('/school-features/orders/current'),
      ]);
      moduleState.period = catalog.period;
      moduleState.features = catalog.data || [];
      moduleState.order = current.order;
      $('#subscription-period').textContent = `${catalog.period.academicYear} · ${catalog.period.term}`;
      const existingItems = current.order?.items || [];
      moduleState.selected = new Set(existingItems.map((item) => item.featureId));
      renderModuleCatalog();
      renderModuleOrder();
    } catch (error) {
      status.textContent = error.message || 'Could not load module subscriptions.';
    }
  }

  function renderModuleCatalog() {
    const catalog = $('#module-catalog');
    const status = $('#module-status');
    if (!moduleState.features.length) {
      status.textContent = 'No modules are available yet. Nextech will publish the module catalogue here.';
      catalog.innerHTML = '';
      $('#module-order-summary').hidden = true;
      return;
    }
    status.textContent = 'Select the modules your school needs. Prices are charged per term.';
    const orderLocked = ['pending_review', 'approved'].includes(moduleState.order?.status);
    catalog.innerHTML = moduleState.features.map((feature) => {
      const active = feature.subscriptionStatus === 'active';
      const checked = moduleState.selected.has(feature.id);
      return `
        <label class="module-option ${active ? 'module-active' : ''}">
          <input type="checkbox" data-module-id="${esc(feature.id)}" ${checked ? 'checked' : ''} ${orderLocked || active ? 'disabled' : ''}>
          <span class="module-option-copy"><strong>${esc(feature.name)}</strong><small>${esc(feature.description || 'Optional Nextech module')}</small>${active ? '<em>Active this term</em>' : ''}</span>
          <b>${moduleMoney(feature.pricePerTerm, feature.currency)}<small>per term</small></b>
        </label>`;
    }).join('');
    catalog.querySelectorAll('[data-module-id]').forEach((input) => {
      input.addEventListener('change', () => {
        if (input.checked) moduleState.selected.add(input.dataset.moduleId);
        else moduleState.selected.delete(input.dataset.moduleId);
        moduleState.dirty = true;
        renderModuleTotal();
        renderModuleOrder();
      });
    });
    $('#module-order-summary').hidden = orderLocked;
    renderModuleTotal();
  }

  function renderModuleTotal() {
    const selected = moduleState.features.filter((feature) => moduleState.selected.has(feature.id));
    const total = selected.reduce((sum, feature) => sum + Number(feature.pricePerTerm || 0), 0);
    $('#module-total').textContent = moduleMoney(total, selected[0]?.currency || 'NGN');
    $('[name=moduleAmountPaid]').value = total.toFixed(2);
    $('#save-module-order').disabled = selected.length === 0;
  }

  function renderModuleOrder() {
    const order = moduleState.order;
    const current = $('#module-current-order');
    const payment = $('#module-payment-form');
    if (!order) {
      current.hidden = true;
      payment.hidden = true;
      return;
    }
    current.hidden = false;
    current.innerHTML = `
      <strong>Current term order · ${esc(order.status.replace('_', ' '))}</strong>
      <span>${(order.items || []).map((item) => esc(item.featureName)).join(' · ')}</span>
      <b>${moduleMoney(order.total, order.currency)}</b>
      ${order.reviewNote ? `<small>Review note: ${esc(order.reviewNote)}</small>` : ''}`;
    payment.hidden = !['draft', 'rejected'].includes(order.status) || moduleState.dirty;
    if (moduleState.dirty) {
      $('#module-status').textContent = 'You have unsaved module changes. Save the selection before submitting payment.';
    }
    if (!payment.hidden) {
      $('[name=modulePaymentReference]').value = order.paymentReference || '';
      $('[name=moduleAmountPaid]').value = Number(order.total || 0).toFixed(2);
      $('[name=modulePaymentEvidenceUrl]').value = order.paymentEvidenceUrl || '';
    }
    if (order.status === 'pending_review') {
      $('#module-status').textContent = 'Payment details submitted. Module access remains locked until Nextech approves the payment.';
    } else if (order.status === 'approved') {
      $('#module-status').textContent = 'Your selected modules have been approved for this term.';
    } else if (order.status === 'rejected') {
      $('#module-status').textContent = 'Your previous payment submission was rejected. Review the note, update your selection if needed, and submit again.';
    }
  }

  $('#save-module-order').addEventListener('click', async () => {
    if (!moduleState.period || !moduleState.selected.size) return;
    const button = $('#save-module-order');
    button.disabled = true;
    try {
      moduleState.order = await put('/school-features/orders/current', {
        academicYear: moduleState.period.academicYear,
        term: moduleState.period.term,
        featureIds: [...moduleState.selected],
      });
      moduleState.dirty = false;
      renderModuleCatalog();
      renderModuleOrder();
      toast('Module selection saved. Submit payment details when ready.');
    } catch (error) {
      toast(error.message || 'Could not save module selection.');
    } finally {
      button.disabled = false;
    }
  });

  $('#module-payment-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!moduleState.order?.id) return;
    const button = $('#submit-module-payment');
    button.disabled = true;
    try {
      moduleState.order = await post(`/school-features/orders/${moduleState.order.id}/submit-payment`, {
        paymentReference: $('[name=modulePaymentReference]').value.trim(),
        amountPaid: Number($('[name=moduleAmountPaid]').value),
        paymentEvidenceUrl: $('[name=modulePaymentEvidenceUrl]').value.trim(),
      });
      renderModuleCatalog();
      renderModuleOrder();
      toast('Payment details submitted for Nextech review.');
    } catch (error) {
      toast(error.message || 'Could not submit payment details.');
    } finally {
      button.disabled = false;
    }
  });

  await loadModuleState();

  const formatFeatureMoney = (amount, currency = 'NGN') => {
    try {
      return new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(Number(amount || 0));
    } catch {
      return `${currency} ${Number(amount || 0).toLocaleString()}`;
    }
  };

  async function loadFeatureBilling() {
    const host = $('#feature-billing-content');
    host.innerHTML = '<p class="mu small">Loading available modules…</p>';
    try {
      const [catalogResult, currentResult, subscriptionResult] = await Promise.all([
        get('/school-features/catalog'),
        get('/school-features/orders/current'),
        get('/school-features/subscriptions'),
      ]);
      const features = catalogResult.data || [];
      const order = currentResult.order;
      const subscriptions = subscriptionResult.data || [];
      const activeKeys = new Set(subscriptions.filter((item) => item.status === 'active').map((item) => item.featureKey));
      const editableOrder = order && ['draft', 'rejected'].includes(order.status);
      const selectedIds = new Set(editableOrder ? order.items.map((item) => item.featureId) : []);
      const waitingForReview = order?.status === 'pending_review';

      if (!features.length) {
        host.innerHTML = '<p class="mu small">No optional modules are currently published. Please check again later or contact Nextech support.</p>';
        return;
      }

      const items = features.map((feature) => {
        const active = feature.subscriptionStatus === 'active' || activeKeys.has(feature.featureKey);
        const checked = selectedIds.has(feature.id);
        return `
          <label class="feature-choice" style="display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-bottom:1px solid var(--line)">
            <input type="checkbox" name="featureIds" value="${esc(feature.id)}" data-price="${Number(feature.pricePerTerm)}" data-currency="${esc(feature.currency)}" ${checked ? 'checked' : ''} ${active || waitingForReview ? 'disabled' : ''} style="width:auto;margin-top:4px">
            <span style="flex:1;min-width:0">
              <b>${esc(feature.name)}</b>
              <small style="display:block;color:var(--muted);font-size:12px">${esc(feature.description || '')}</small>
              ${active ? '<small style="display:block;color:#17643a;font-size:11px">Active for this term</small>' : ''}
            </span>
            <b style="white-space:nowrap">${formatFeatureMoney(feature.pricePerTerm, feature.currency)} <small style="font-weight:400;color:var(--muted)">/ term</small></b>
          </label>`;
      }).join('');

      const orderSummary = order ? `
        <div class="feature-order-summary" style="margin:16px 0;padding:13px;border-radius:10px;background:#f3f7fd">
          <b>Latest order · Revision ${order.revision}</b>
          <span style="display:block;font-size:12px;color:var(--muted)">${esc(order.academicYear)} · ${esc(order.term)} · Status: <b>${esc(order.status.replaceAll('_', ' '))}</b></span>
          <span style="display:block;margin-top:6px;font-weight:700">${formatFeatureMoney(order.total, order.currency)}</span>
          ${order.reviewNote ? `<small style="display:block;color:var(--muted)">Review note: ${esc(order.reviewNote)}</small>` : ''}
        </div>` : '';

      const paymentForm = order && ['draft', 'rejected'].includes(order.status) ? `
        <form id="feature-payment-form" style="display:grid;gap:10px;margin-top:16px">
          <h4 style="margin:0">Submit payment details</h4>
          <label>Payment reference<input name="paymentReference" required maxlength="160" placeholder="Bank transfer reference"></label>
          <label>Amount paid (${esc(order.currency)})<input name="amountPaid" type="number" min="0.01" step="0.01" required value="${Number(order.total).toFixed(2)}"></label>
          <label>Payment evidence URL (optional)<input name="paymentEvidenceUrl" type="url" maxlength="1000" placeholder="https://…"></label>
          <button class="btn" type="submit">Submit payment for review</button>
        </form>` : waitingForReview
          ? '<p class="mu small">Your payment details have been submitted and are awaiting Nextech review. The selected modules are not active yet.</p>'
          : '';

      host.innerHTML = `
        <p class="mu small">Billing period: <b>${esc(catalogResult.period.academicYear)} · ${esc(catalogResult.period.term)}</b></p>
        <div id="feature-choice-list">${items}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:14px">
          <b>Selected total: <span id="feature-selection-total">—</span></b>
          <button type="button" class="btn" id="save-feature-selection" ${waitingForReview ? 'disabled' : ''}>Save module selection</button>
        </div>
        ${orderSummary}
        ${paymentForm}
        <p class="mu small" style="margin:12px 0 0">Staff and student creation remains locked until the corresponding subscription modules are active. Your existing school data is not deleted if a module expires.</p>`;

      const updateTotal = () => {
        const selected = [...host.querySelectorAll('input[name="featureIds"]:checked')];
        const currencies = new Set(selected.map((input) => input.dataset.currency));
        const total = selected.reduce((sum, input) => sum + Number(input.dataset.price || 0), 0);
        $('#feature-selection-total').textContent = currencies.size > 1
          ? 'Select modules in one currency per order'
          : formatFeatureMoney(total, selected[0]?.dataset.currency || 'NGN');
      };
      host.querySelectorAll('input[name="featureIds"]').forEach((input) => input.addEventListener('change', updateTotal));
      updateTotal();

      $('#save-feature-selection').addEventListener('click', async () => {
        const selected = [...host.querySelectorAll('input[name="featureIds"]:checked')].map((input) => input.value);
        if (!selected.length) return toast('Select at least one module.');
        const selectedCurrencies = new Set([...host.querySelectorAll('input[name="featureIds"]:checked')].map((input) => input.dataset.currency));
        if (selectedCurrencies.size > 1) return toast('Modules in different currencies must be ordered separately.');
        const button = $('#save-feature-selection');
        button.disabled = true;
        try {
          await put('/school-features/orders/current', {
            academicYear: catalogResult.period.academicYear,
            term: catalogResult.period.term,
            featureIds: selected,
          });
          toast('Module selection saved. Submit payment details to request activation.');
          await loadFeatureBilling();
        } catch (error) {
          toast(error.message);
        } finally {
          button.disabled = false;
        }
      });

      const payment = $('#feature-payment-form');
      if (payment) payment.addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const button = form.querySelector('[type="submit"]');
        const data = new FormData(form);
        button.disabled = true;
        try {
          await post(`/school-features/orders/${order.id}/submit-payment`, {
            paymentReference: String(data.get('paymentReference') || '').trim(),
            amountPaid: Number(data.get('amountPaid')),
            paymentEvidenceUrl: String(data.get('paymentEvidenceUrl') || '').trim(),
          });
          toast('Payment submitted. Your selected modules will activate after Nextech approves it.');
          await loadFeatureBilling();
        } catch (error) {
          toast(error.message);
        } finally {
          button.disabled = false;
        }
      });
    } catch (error) {
      host.innerHTML = `<p class="mu small">${esc(error.message || 'Module subscriptions are temporarily unavailable.')}</p>`;
    }
  }

  loadFeatureBilling();

  const value = (name) => $(`[name=${name}]`).value.trim();

  const gradeDefaults = [
    { min: 80, grade: 'A', remark: 'Excellent' }, { min: 70, grade: 'B', remark: 'Very Good' },
    { min: 60, grade: 'C', remark: 'Good' }, { min: 50, grade: 'D', remark: 'Credit' },
    { min: 40, grade: 'E', remark: 'Pass' }, { min: 0, grade: 'F', remark: 'Fail' },
  ];
  let activeLevel = 'Nursery';
  let activeConfig = null;
  const defaultConfig = (level = activeLevel) => {
    const marks = level === 'Nursery' || level === 'Primary'
      ? { caMarks: [15, 15, 10], examMarks: 60 }
      : { caMarks: [10, 10, 10], examMarks: 70 };

    return {
      version: 1,
      caCount: 3,
      ...marks,
      grades: gradeDefaults.map((g) => ({ ...g })),
    };
  };
  function readGradeForm() {
    const caCount = Number($('#caCount').value);
    const caMarks = [1, 2, 3].map((n) => Number($(`#ca${n}Max`)?.value || 0));
    const examMarks = Number($('#examMax').value);
    const grades = queryAll('#gradeRows tr').map((tr) => ({
      grade: tr.dataset.grade,
      min: Number(tr.querySelector('[data-min]').value),
      remark: tr.querySelector('[data-remark]').value.trim(),
    }));
    return { version: 1, caCount, caMarks, examMarks, grades };
  }
  function renderGradeForm() {
    const c = activeConfig;
    $('#caCount').value = String(c.caCount);
    $('#caMarkFields').innerHTML = [1, 2, 3].map((n) => `<label>CA${n} maximum marks<input id="ca${n}Max" type="number" min="0" max="100" value="${c.caMarks[n - 1]}" ${n > c.caCount ? 'disabled' : ''}></label>`).join('');
    $('#examMarkField').innerHTML = `<label>Exam maximum marks<input id="examMax" type="number" min="1" max="100" value="${c.examMarks}"></label>`;
    $('#gradeRows').innerHTML = c.grades.map((g) => `<tr data-grade="${g.grade}"><td><b>${g.grade}</b></td><td><input data-min type="number" min="0" max="100" value="${g.min}"></td><td><input data-remark value="${esc(g.remark)}" maxlength="40"></td></tr>`).join('');
    updateGradingTotal();
  }
  function updateGradingTotal() {
    if (!$('#gradingTotal')) return;
    const count = Number($('#caCount').value);
    const ca = [1, 2, 3].slice(0, count).reduce((sum, n) => sum + Number($(`#ca${n}Max`)?.value || 0), 0);
    $('#gradingTotal').value = ca + Number($('#examMax')?.value || 0);
  }
  function loadLevel(level) {
    activeLevel = level;
    activeConfig = structuredClone(gradingLevels[level] || defaultConfig());
    renderGradeForm();
    $('#gradingStatus').textContent = `Editing ${level}`;
  }
  $('#gradeLevel').onchange = () => loadLevel($('#gradeLevel').value);
  $('#caCount').onchange = renderGradeForm;
  $('#caMarkFields').oninput = updateGradingTotal;
  $('#examMarkField').oninput = updateGradingTotal;
  $('#saveGrading').onclick = safe(async () => {
    const config = readGradeForm();
    const total = config.examMarks + config.caMarks.slice(0, config.caCount).reduce((a, b) => a + b, 0);
    if (total !== 100) throw new Error(`Maximum marks must total 100. Current total: ${total}.`);
    if (config.grades[0].min !== 80 || config.grades[5].min !== 0 || config.grades.some((g, i) => !g.remark || (i && config.grades[i - 1].min <= g.min))) throw new Error('Check grade boundaries and remarks. Minimums must descend from A (80) to F (0).');
    const saved = await put('/grading-config', { level: activeLevel, config });
    gradingLevels[activeLevel] = saved.config;
    activeConfig = structuredClone(saved.config);
    $('#gradingStatus').textContent = `${activeLevel} grading saved.`;
    toast(`${activeLevel} grading settings saved.`);
  });
  $('#resetGrading').onclick = safe(async () => {
    const config = defaultConfig();
    const saved = await put('/grading-config', { level: activeLevel, config });
    gradingLevels[activeLevel] = saved.config;
    activeConfig = structuredClone(saved.config);
    renderGradeForm();
    $('#gradingStatus').textContent = `${activeLevel} restored to default.`;
    toast(`${activeLevel} default restored.`);
  });
  loadLevel(activeLevel);

  function drawPreview() {
    $('#preview').innerHTML = currentLogo ? `<img src="${currentLogo}" alt="School logo">` : 'No logo';
  }

  function drawAdmissionExamples() {
    for (const level of LEVELS) {
      const preview = document.querySelector(`[data-prefix-example="${level}"]`);
      if (preview) preview.textContent = value(`admissionPrefix_${level}`);
    }
  }

  drawPreview();
  drawAdmissionExamples();

  for (const level of LEVELS) {
    $(`[name="admissionPrefix_${level}"]`).oninput = drawAdmissionExamples;
  }

  $('#logoFile').onchange = safe(async (event) => {
    const file = event.target.files[0];

    if (!file) return;

    logo = await resizeLogo(file);
    currentLogo = logo;
    drawPreview();
  });

  $('#removeLogo').onclick = () => {
    logo = '';
    currentLogo = '';
    $('#logoFile').value = '';
    drawPreview();
  };

  $('#save').onclick = safe(async () => {
    const body = {
      schoolName: value('schoolName'),
      shortName: value('shortName'),
      address: value('address'),
      principal: value('principal'),
      academicYear: value('academicYear'),
      currentTerm: value('currentTerm'),
      // Keep the legacy global value unchanged for compatibility. New admissions
      // use the selected section's separately configured prefix below.
      admissionPrefix: settings.admissionPrefix || '',
      admissionSectionPrefixes: Object.fromEntries(LEVELS.map((level) => [
        level, value(`admissionPrefix_${level}`),
      ])),
      requireApproval: $('[name=requireApproval]').checked,
      attendanceEditDays: Number(value('attendanceEditDays')),
      promotionPassMark: Number(value('promotionPassMark')),
      promotionMinAttendance: Number(value('promotionMinAttendance')),
      educationSections: Object.fromEntries(LEVELS.map((level) => [
        level, { electivesEnabled: $(`#electives_${level}`).checked },
      ])),
    };

    if (logo !== undefined) body.logo = logo;

    await put('/settings', body);

    // Update the saved school name and logo, then reload so the sidebar changes.
    localStorage.setItem('ss_brand', JSON.stringify({
      schoolName: body.schoolName,
      shortName: body.shortName,
      logo: currentLogo,
    }));

    toast('Settings saved.');
    setTimeout(() => location.reload(), 700);
  });
});
