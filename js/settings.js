import { boot } from './app.js';
import { get, put } from './api.js';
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
  const [settings, brand, grading] = await Promise.all([get('/settings'), get('/public/branding'), get('/grading-config')]);
  let gradingLevels = grading.levels;

  // undefined = keep the current logo, '' = remove it, text = a new logo
  let logo;
  let currentLogo = brand.logo;

  main.innerHTML = `
    <div class="bar"><h2>School settings</h2></div>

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
