import { get, put } from './api.js';
import { esc, $, $$, toast, safe, field } from './utils.js';

// The database stores the senior level as "SSS".
const LEVELS = ['Nursery', 'Primary', 'JSS', 'SSS'];

const SECTION_OPTIONS = [
  ['header', 'School header'], ['studentInfo', 'Student information'],
  ['subjectResults', 'Subject results table'], ['subjectSummary', 'Subject performance summary'],
  ['attendanceSummary', 'Attendance summary'], ['gradeKey', 'Key to grades'],
  ['affectiveAssessment', 'Affective / behavioural assessment'],
  ['psychomotorAssessment', 'Psychomotor / practical skills assessment'],
  ['developmentComment', 'Development teacher comment'],
  ['schoolSummary', 'School summary (closing date, resumption, fees and notice)'],
  ['classTeacherComment', 'Form Master / Class Teacher comment and signature'],
  ['headTeacherComment', "Head Teacher's comment and signature"],
  ['principalComment', "Principal's comment"],
  ['principalSignature', "Principal's signature"],
];

const LEVEL_NAMES = {
  Nursery: 'Nursery',
  Primary: 'Primary',
  JSS: 'JSS (Junior Secondary)',
  SSS: 'SSS (Senior Secondary)',
};


// Shrink a chosen signature to fit 400 x 150 pixels. It stays a PNG so a transparent background is kept.
export function resizeSignature(file) {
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
    const info = data.levels?.[level] || { principalName: '', signature: '' };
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
          </div>
        </div>
      </div>`;
  }


  function draw() {
    const header = data.header || { title: 'STUDENT REPORT CARD', motto: '', phone: '', email: '', showLogo: true };
    const period = data.period || getPeriod();
    const fees = data.fees || {};
    const gradeKeys = data.gradeKeys || {};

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

          <label>Notice to parents (optional)
            <textarea name="rs_notice" rows="3" maxlength="600" placeholder="For example: Parents should pay fees before resumption.">${esc(period.notice)}</textarea>
          </label>
          <button class="btn sm" id="rsGeneralSave" data-busy="Saving...">Save general settings</button>
        </div>

        <div class="rs-section">
          <h4>3. Settings by education level</h4>
          <p class="mu small">Each level has its own next-term fees, principal name and signature, and report-card section visibility. Save all settings for that level together.</p>
          ${LEVELS.map((level) => `
            <div class="rs-layout-level">
              <h5>${esc(LEVEL_NAMES[level])}</h5>
              <div class="fee-grid">
                <div class="fee-row">
                  ${field("Next-term school fees (NGN)", `rs_fee_${level}`, (fees[level] || {}).amount ?? "", "number", 'min="0" step="0.01" inputmode="decimal"')}
                  ${field("Fee note (optional)", `rs_feenote_${level}`, (fees[level] || {}).note || "")}
                </div>
              </div>
              ${signatureRow(level)}
              <h6>Report-card sections</h6>
              <p class="mu small">Select the sections that should appear on this level's report card. The staff designation is available when the Form Master / Class Teacher comment section is enabled.</p>
              <div class="rs-layout-grid">
                ${SECTION_OPTIONS.map(([key, label]) => `
                  <label class="rs-layout-option"><input type="checkbox" data-layout-level="${level}" data-layout-key="${key}"${data.layouts?.[level]?.[key] !== false ? " checked" : ""}> ${esc(label)}</label>
                `).join("")}
              </div>
              <div class="rs-staff-designation" data-staff-title-wrap="${level}"${data.layouts?.[level]?.classTeacherComment === false ? " hidden" : ""}>
                <label>Staff designation printed on the report card
                  <select data-staff-title="${level}">
                    ${["Class Teacher", "Form Master", "Form Mistress", "Head Teacher"].map((title) => `<option value="${title}"${(data.layouts?.[level]?.staffTitle || "Class Teacher") === title ? " selected" : ""}>${title}</option>`).join("")}
                  </select>
                </label>
              </div>
              <h6>Development assessment configuration</h6>
              <p class="mu small">Configure the rating scale and assessment traits for this education level. Use one item per line in the format shown.</p>

              <div class="rs-development-grid">
                <label>Custom rating scale <textarea rows="5" data-rating-scale="${level}" placeholder="5 | Excellent">${esc((data.development?.[level]?.settings?.ratingScale || []).map((item) => `${item.score} | ${item.label}`).join("\n"))}</textarea></label>
                <label>Affective / behavioural traits <textarea rows="6" data-affective-traits="${level}" placeholder="punctuality | Punctuality">${esc((data.development?.[level]?.settings?.affectiveTraits || []).map((item) => `${item.id} | ${item.label}`).join("\n"))}</textarea></label>
                <label>Psychomotor / practical traits <textarea rows="5" data-psychomotor-traits="${level}" placeholder="handwriting | Handwriting">${esc((data.development?.[level]?.settings?.psychomotorTraits || []).map((item) => `${item.id} | ${item.label}`).join("\n"))}</textarea></label>
              </div>
              <h6>Additional report-card information</h6>
              <p class="mu small">Configure up to 8 extra items such as tuition, examination fee, PTA levy, development levy, books/materials or a school notice. Leave the value blank to omit it.</p>
              <textarea class="rs-custom-fields" rows="5" maxlength="2500" data-custom-fields="${level}" placeholder="One item per line: Label | Value">${esc((data.layouts?.[level]?.customFields || []).map((item) => `${item.label} | ${item.value}`).join("\n"))}</textarea>
              <div class="rs-live-preview"><b>Live layout preview</b><div class="rs-live-preview-card"><strong>STUDENT REPORT CARD</strong><hr>Student details · Subject results · Summary<hr>Additional information and staff comment/signature are shown when enabled.<div data-preview-fields style="margin-top:6px"></div></div></div>
              <button type="button" class="btn sm" data-level-save="${level}" data-busy="Saving...">Save ${esc(LEVEL_NAMES[level])} settings</button>
            </div>`).join("")}
        </div>
        <div class="rs-section">
          <h4>4. Grading keys by education level (read-only)</h4>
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

  function parseTraitLines(value) {
    return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
      const parts = line.split('|');
      const first = (parts.shift() || '').trim();
      const label = parts.join('|').trim() || first;
      const id = (parts.length ? first : first.toLowerCase())
        .normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
      return { id, label };
    }).filter((item) => item.id && item.label);
  }

  function parseRatingLines(value) {
    return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
      const [scoreText, ...labelParts] = line.split('|');
      return { score: Number(scoreText.trim()), label: labelParts.join('|').trim() };
    });
  }


  function wire() {
    $("#rsGeneralSave", box).onclick = safe(async () => {
      const { year, term } = getPeriod();
      await put("/report-settings/header", {
        title: val("rs_title"), motto: val("rs_motto"), phone: val("rs_phone"),
        email: val("rs_email"), showLogo: $(`[name="rs_showLogo"]`, box).checked,
      });
      await put("/report-settings/period", {
        year, term, termBegins: val("rs_termBegins") || null,
        schoolCloses: val("rs_schoolCloses") || null,
        nextTermBegins: val("rs_nextTermBegins") || null, notice: val("rs_notice"),
      });
      data.header = { title: val("rs_title"), motto: val("rs_motto"), phone: val("rs_phone"), email: val("rs_email"), showLogo: $(`[name="rs_showLogo"]`, box).checked };
      data.period = { ...(data.period || {}), year, term, termBegins: val("rs_termBegins"), schoolCloses: val("rs_schoolCloses"), nextTermBegins: val("rs_nextTermBegins"), notice: val("rs_notice") };
      toast(`General settings saved for ${term} ${year}.`);
    });

    $$("[data-level-save]", box).forEach((button) => {
      button.onclick = safe(async () => {
        const level = button.dataset.levelSave;
        const { year, term } = getPeriod();
        const amount = val(`rs_fee_${level}`);
        const fees = { [level]: { amount: amount === "" ? null : Number(amount), note: val(`rs_feenote_${level}`) } };
        const savedPeriod = data.period || getPeriod();
        let completed = "fees";
        await put("/report-settings/period", { year, term, termBegins: savedPeriod.termBegins || null, schoolCloses: savedPeriod.schoolCloses || null, nextTermBegins: savedPeriod.nextTermBegins || null, notice: savedPeriod.notice || "", fees });
        try {
          completed = "principal details and signature";
          const body = { principalName: val(`sigName_${level}`) };
          if (pending[level] !== undefined) body.signature = pending[level];
          const savedSignature = await put(`/report-settings/signature/${level}`, body);
          completed = "report-card layout";
          const sections = {};
          $$(`[data-layout-level="${level}"]`, box).forEach((input) => { sections[input.dataset.layoutKey] = input.checked; });
          sections.staffTitle = $(`[data-staff-title="${level}"]`, box).value;
          sections.customFields = $(`[data-custom-fields="${level}"]`, box).value.split(/\r?\n/).map((line, index) => { const parts = line.split("|"); return { id: `${level.toLowerCase()}-${index + 1}`, label: (parts.shift() || "").trim(), value: parts.join("|").trim(), visible: true }; }).filter((item) => item.label);
          if (sections.customFields.length > 8) throw new Error("A maximum of 8 additional fields is allowed.");
          const savedLayout = await put(`/report-settings/layout/${level}`, sections);
          completed = "development assessment configuration";
          const developmentSettings = {
            ratingScale: parseRatingLines($(`[data-rating-scale="${level}"]`, box).value),
            affectiveTraits: parseTraitLines($(`[data-affective-traits="${level}"]`, box).value),
            psychomotorTraits: parseTraitLines($(`[data-psychomotor-traits="${level}"]`, box).value),
          };
          if (developmentSettings.ratingScale.length < 2) throw new Error("Add at least two rating levels.");
          const savedDevelopment = await put(`/report-settings/development/${level}`, developmentSettings);
          data.fees = { ...(data.fees || {}), [level]: fees[level] };
          data.levels[level] = { principalName: savedSignature.principalName, signature: savedSignature.signature };
          data.layouts[level] = savedLayout.sections;
          data.development[level] = { version: savedDevelopment.version, settings: savedDevelopment.settings };
          delete pending[level];
          toast(`${LEVEL_NAMES[level]} settings saved.`);
        } catch (error) {
          throw new Error(`${LEVEL_NAMES[level]} fees were saved, but ${completed} could not be saved: ${error.message}`);
        }
      });
    });

    box.addEventListener('change', (event) => {
      if (!event.target.matches('[data-layout-key="classTeacherComment"]')) return;
      const level = event.target.dataset.layoutLevel;
      const wrap = box.querySelector(`[data-staff-title-wrap="${level}"]`);
      if (wrap) wrap.hidden = !event.target.checked;
    });

    box.addEventListener('input', (event) => {
      if (!event.target.matches('[data-custom-fields]')) return;
      const level = event.target.dataset.customFields;
      const preview = $(`[data-preview-fields]`, event.target.parentElement);
      if (preview) preview.textContent = event.target.value.split(/\r?\n/).filter(Boolean).join(' · ');
    });

    $$("[data-sigfile]", box).forEach((input) => {
      input.onchange = safe(async () => {
        const file = input.files[0];
        if (!file) return;
        const level = input.dataset.sigfile;
        pending[level] = await resizeSignature(file);
        $(`.sig-row[data-level="${level}"] .sig-preview`, box).innerHTML = `<img src="${pending[level]}" alt="Signature">`;
      });
    });

    $$("[data-sigremove]", box).forEach((button) => {
      button.onclick = () => {
        const level = button.dataset.sigremove;
        pending[level] = "";
        $(`[data-sigfile="${level}"]`, box).value = "";
        $(`.sig-row[data-level="${level}"] .sig-preview`, box).textContent = "No signature (will be removed on save)";
      };
    });
  }

  // Load (or reload) everything for the chosen session and term.
  async function load() {
    const wasOpen = $('details', box)?.open;

    data = await get('/report-settings', getPeriod());
    const developmentRows = await Promise.all(LEVELS.map((level) => get(`/report-settings/development/${level}`)));
    data.development = Object.fromEntries(developmentRows.map((row) => [row.level, row]));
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
