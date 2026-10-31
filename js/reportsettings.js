import { get, put } from './api.js';
import { esc, $, $$, toast, safe, field } from './utils.js';

// The database stores the senior level as "SSS".
const LEVELS = ['Nursery', 'Primary', 'JSS', 'SSS'];

const SECTION_OPTIONS = [
  ['header', 'School header'], ['studentInfo', 'Student information'],
  ['subjectResults', 'Subject results table'], ['subjectSummary', 'Subject performance summary'],
  ['attendanceSummary', 'Attendance summary'], ['gradeKey', 'Key to grades'],
  ['parentInfo', 'Parent / guardian information'],
  ['classTeacherComment', "Class teacher's comment"],
  ['assistantClassTeacherComment', "Assistant class teacher's comment and signature"],
  ['principalComment', "Principal's comment"],
  ['principalSignature', "Principal's signature"],
];

const LEVEL_NAMES = {
  Nursery: 'Nursery',
  Primary: 'Primary',
  JSS: 'JSS (Junior Secondary)',
  SSS: 'SS (Senior Secondary)',
};


// Shrink a chosen signature to fit 400 x 150 pixels. It stays a PNG so a transparent background is kept.
function resizeSignature(file) {
  return new Promise((resolve, reject) => {
    if (file.type !== 'image/png') {
      reject(new Error('The signature must be a PNG file.'));
      return;
    }

    const image = new Image();
    const url = URL.createObjectURL(file);

    image.onload = () => {
      const scale = Math.min(1, 400 / image.width, 150 / image.height);
      const canvas = document.createElement('canvas');

      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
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


/**
 * Report card settings for administrators:
 * header, closing / resumption dates, notice, next term fees per level,
 * principal's signature per level, and the grading key.
 *
 * box       - the element to fill
 * getPeriod - () => ({ year, term }) the session and term chosen on the Reports page
 */
export function setupReportSettings(box, getPeriod) {
  box.innerHTML = '<div class="empty">Loading report card settings...</div>';

  let data = null;

  // Signature changes not saved yet: level -> undefined (keep) | '' (remove) | PNG data URL
  const pending = {};


  function signatureRow(level) {
    const info = data.levels[level];
    const shown = pending[level] !== undefined ? pending[level] : info.signature;

    return `
      <div class="sig-row" data-level="${level}">
        <div class="sig-name">
          <b>${esc(LEVEL_NAMES[level])}</b>
          ${field("Principal's name", `sigName_${level}`, info.principalName, 'text', 'placeholder="Name printed under the signature"')}
        </div>
        <div class="sig-file">
          <div class="sig-preview">${shown ? `<img src="${shown}" alt="Signature">` : 'No signature'}</div>
          <input type="file" accept="image/png" data-sigfile="${level}">
          <div>
            <button type="button" class="btn ghost sm" data-sigremove="${level}">Remove</button>
            <button type="button" class="btn sm" data-sigsave="${level}" data-busy="Saving...">Save</button>
          </div>
        </div>
      </div>`;
  }


  function draw() {
    const { header, period, fees, gradeKeys } = data;

    box.innerHTML = `
      <details class="panel rs-panel">
        <summary><b>Report card settings</b>
          <span class="mu small">Header, closing and resumption dates, fees, signatures</span></summary>

        <div class="rs-section">
          <h4>1. Report card header</h4>
          <p class="mu small">The school name, address and logo come from Settings. Everything else on the header is set here.</p>
          <div class="settings-grid">
            ${field('Report card title', 'rs_title', header.title)}
            ${field('School motto (optional)', 'rs_motto', header.motto)}
            ${field('Phone number (optional)', 'rs_phone', header.phone)}
            ${field('Email address (optional)', 'rs_email', header.email)}
            <div class="full">
              <label style="flex-direction:row;align-items:center;gap:10px">
                <input type="checkbox" name="rs_showLogo"${header.showLogo ? ' checked' : ''}> Show the school logo
              </label>
            </div>
          </div>
          <button class="btn sm" id="rsHeaderSave" data-busy="Saving...">Save header</button>
        </div>

        <div class="rs-section">
          <h4>2. Dates, fees and notice for <span id="rsPeriodLabel">${esc(period.term)} ${esc(period.year)}</span></h4>
          <p class="mu small">These follow the session and term chosen above. The term dates also decide which days count towards attendance.</p>
          <div class="settings-grid">
            ${field('First day of this term', 'rs_termBegins', period.termBegins || '', 'date')}
            ${field('School closes on', 'rs_schoolCloses', period.schoolCloses || '', 'date')}
            ${field('School resumes (next term begins)', 'rs_nextTermBegins', period.nextTermBegins || '', 'date')}
          </div>
          <p class="mu small" style="margin:0 0 10px">Attendance % is counted from the first day of term to the closing day. Without a first day, attendance is left blank on report cards.</p>

          <b class="small">Next term school fees (they differ by level)</b>
          <div class="fee-grid">
            ${LEVELS.map((level) => `
              <div class="fee-row">
                <span class="fee-level">${esc(LEVEL_NAMES[level])}</span>
                ${field('Amount (NGN)', `rs_fee_${level}`, fees[level].amount ?? '', 'number', 'min="0" step="0.01" inputmode="decimal"')}
                ${field('Note (optional)', `rs_feenote_${level}`, fees[level].note)}
              </div>`).join('')}
          </div>

          <label>Notice to parents (optional)
            <textarea name="rs_notice" rows="3" maxlength="600" placeholder="For example: Parents should pay fees before resumption.">${esc(period.notice)}</textarea>
          </label>
          <button class="btn sm" id="rsPeriodSave" data-busy="Saving...">Save dates and fees</button>
        </div>

        <div class="rs-section">
          <h4>3. Principal's signature (one for each level)</h4>
          <p class="mu small">Upload a PNG image of the signature. A transparent background looks best. Each report card shows the signature for its pupil's level.</p>
          ${LEVELS.map(signatureRow).join('')}
        </div>

        <div class="rs-section">
          <h4>4. Report card sections by education level</h4>
          <p class="mu small">Choose which sections appear for each level. Disabled sections are removed and the remaining sections automatically rearrange to use the available space. Settings apply to printed PDFs independently for Nursery, Primary, JSS and SS.</p>
          ${LEVELS.map((level) => `
            <div class="rs-layout-level">
              <h5>${esc(LEVEL_NAMES[level])}</h5>
              <div class="rs-layout-grid">
                ${SECTION_OPTIONS.map(([key, label]) => `
                  <label class="rs-layout-option"><input type="checkbox" data-layout-level="${level}" data-layout-key="${key}"${data.layouts[level]?.[key] !== false ? ' checked' : ''}> ${esc(label)}</label>
                `).join('')}
              </div>
              <button type="button" class="btn sm" data-layout-save="${level}" data-busy="Saving...">Save ${esc(LEVEL_NAMES[level])} layout</button>
            </div>`).join('')}
        </div>

        <div class="rs-section">
          <h4>5. Grading keys by education level</h4>
          <p class="mu small">These are the current rules for new assessment sheets. Each report card uses the snapshot saved with its subject sheet; historical sheets without a snapshot receive the legacy baseline during migration.</p>
          ${LEVELS.map((level) => `
            <div class="rs-layout-level">
              <h5>${esc(LEVEL_NAMES[level])}</h5>
              <table class="rs-key">
                <thead><tr><th>Score</th><th>Grade</th><th>Meaning</th></tr></thead>
                <tbody>${(gradeKeys[level] || []).map((k) => `<tr><td>${esc(k.range)}</td><td><b>${esc(k.grade)}</b></td><td>${esc(k.remark)}</td></tr>`).join('')}</tbody>
              </table>
            </div>
          `).join('')}
        </div>
      </details>`;

    wire();
  }


  const val = (name) => $(`[name="${name}"]`, box).value.trim();


  function wire() {
    $('#rsHeaderSave', box).onclick = safe(async () => {
      await put('/report-settings/header', {
        title: val('rs_title'),
        motto: val('rs_motto'),
        phone: val('rs_phone'),
        email: val('rs_email'),
        showLogo: $('[name="rs_showLogo"]', box).checked,
      });

      toast('Report card header saved.');
    });

    $('#rsPeriodSave', box).onclick = safe(async () => {
      const { year, term } = getPeriod();
      const fees = {};

      LEVELS.forEach((level) => {
        const amount = val(`rs_fee_${level}`);

        fees[level] = { amount: amount === '' ? null : Number(amount), note: val(`rs_feenote_${level}`) };
      });

      await put('/report-settings/period', {
        year,
        term,
        termBegins: val('rs_termBegins') || null,
        schoolCloses: val('rs_schoolCloses') || null,
        nextTermBegins: val('rs_nextTermBegins') || null,
        notice: val('rs_notice'),
        fees,
      });

      toast(`Saved for ${term} ${year}.`);
    });

    $$('[data-layout-save]', box).forEach((button) => {
      button.onclick = safe(async () => {
        const level = button.dataset.layoutSave;
        const sections = {};
        $$(`[data-layout-level="${level}"]`, box).forEach((input) => {
          sections[input.dataset.layoutKey] = input.checked;
        });
        const saved = await put(`/report-settings/layout/${level}`, sections);
        data.layouts[level] = saved.sections;
        toast(`${LEVEL_NAMES[level]} report card layout saved.`);
      });
    });

    $$('[data-sigfile]', box).forEach((input) => {
      input.onchange = safe(async () => {
        const file = input.files[0];

        if (!file) return;

        const level = input.dataset.sigfile;

        pending[level] = await resizeSignature(file);
        $(`.sig-row[data-level="${level}"] .sig-preview`, box).innerHTML = `<img src="${pending[level]}" alt="Signature">`;
      });
    });

    $$('[data-sigremove]', box).forEach((button) => {
      button.onclick = () => {
        const level = button.dataset.sigremove;

        pending[level] = '';
        $(`[data-sigfile="${level}"]`, box).value = '';
        $(`.sig-row[data-level="${level}"] .sig-preview`, box).textContent = 'No signature';
      };
    });

    $$('[data-sigsave]', box).forEach((button) => {
      button.onclick = safe(async () => {
        const level = button.dataset.sigsave;
        const body = { principalName: val(`sigName_${level}`) };

        if (pending[level] !== undefined) body.signature = pending[level];

        const saved = await put(`/report-settings/signature/${level}`, body);

        data.levels[level] = { principalName: saved.principalName, signature: saved.signature };
        delete pending[level];

        toast(`${LEVEL_NAMES[level]} signature saved.`);
      });
    });
  }


  // Load (or reload) everything for the chosen session and term.
  async function load() {
    const wasOpen = $('details', box)?.open;

    const [reportSettings, gradingSettings] = await Promise.all([
      get('/report-settings', getPeriod()),
      get('/grading-config'),
    ]);

    // Convert each level's saved minimum-grade configuration into the
    // score ranges displayed in the report settings table.
    reportSettings.gradeKeys = Object.fromEntries(LEVELS.map((level) => {
      const grades = gradingSettings.levels?.[level]?.grades || [];

      return [level, grades.map((grade, index) => ({
        range: `${grade.min}-${index === 0 ? 100 : grades[index - 1].min - 1}`,
        grade: grade.grade,
        remark: grade.remark,
      }))];
    }));

    data = reportSettings;
    draw();

    if (wasOpen) $('details', box).open = true;
  }

  const reload = safe(load);

  load().catch((error) => {
    box.innerHTML = `<div class="empty">${esc(error.message)}</div>`;
  });

  // The Reports page calls this when the year or term changes.
  return reload;
}
