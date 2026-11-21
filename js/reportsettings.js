import { get, put } from './api.js';
import { esc, $, queryAll, toast, safe, field } from './utils.js';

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
  ['classTeacherComment', "Class Teacher's comment and signature"],
  ['headTeacherComment', "Head Teacher's comment and signature"],
  ['formMasterComment', "Form Master's comment and signature"],
  ['formMistressComment', "Form Mistress's comment and signature"],
  ['principalComment', "Principal's comment"],
  ['principalSignature', "Principal's signature"],
];

const LEVEL_NAMES = {
  Nursery: 'Nursery',
  Primary: 'Primary',
  JSS: 'JSS (Junior Secondary)',
  SSS: 'SSS (Senior Secondary)',
};

// Age-appropriate ready-made trait libraries for faster section setup.
const DEVELOPMENT_TRAIT_PRESETS = {
  Nursery: {
    affectiveTraits: [['sharing','Sharing'],['listening','Listening'],['follows_instructions','Following instructions'],['cleanliness','Cleanliness'],['kindness','Kindness'],['confidence','Confidence'],['participation','Class participation'],['patience','Patience'],['care_of_materials','Care of learning materials'],['independence','Independence'],['respect','Respect'],['punctuality','Punctuality']],
    psychomotorTraits: [['pencil_control','Pencil control'],['colouring','Colouring'],['drawing','Drawing'],['cutting_pasting','Cutting and pasting'],['threading_beads','Threading beads'],['clay_modelling','Clay modelling'],['blocks_construction','Building with blocks'],['movement','Body movement'],['balancing','Balancing'],['hand_eye_coordination','Hand-eye coordination'],['rhythm_music','Rhythm and music']],
  },
  Primary: {
    affectiveTraits: [['punctuality','Punctuality'],['neatness','Neatness'],['honesty','Honesty'],['obedience','Obedience'],['attentiveness','Attentiveness'],['perseverance','Perseverance'],['cooperation','Cooperation'],['self_control','Self-control'],['responsibility','Responsibility'],['respect','Respect'],['confidence','Confidence'],['leadership','Leadership'],['initiative','Initiative'],['regularity','Regularity']],
    psychomotorTraits: [['handwriting','Handwriting'],['drawing_painting','Drawing and painting'],['colouring','Colouring'],['cutting_pasting','Cutting and pasting'],['sports','Sports'],['handwork','Handwork'],['practical_skills','Practical skills'],['verbal_expression','Verbal expression'],['coordination','Physical coordination'],['music_rhythm','Music and rhythm'],['use_of_tools','Use of tools']],
  },
  JSS: {
    affectiveTraits: [['discipline','Discipline'],['punctuality','Punctuality'],['integrity','Integrity'],['teamwork','Teamwork'],['initiative','Initiative'],['critical_thinking','Critical thinking'],['responsibility','Responsibility'],['respect','Respect'],['self_management','Self-management'],['leadership','Leadership'],['communication','Communication'],['problem_solving','Problem solving']],
    psychomotorTraits: [['handwriting','Handwriting'],['technical_drawing','Technical drawing'],['laboratory_skills','Laboratory skills'],['sports','Sports'],['computer_skills','Computer skills'],['practical_work','Practical work'],['oral_presentation','Oral presentation'],['coordination','Physical coordination'],['tool_handling','Handling tools and equipment'],['creative_arts','Creative arts']],
  },
  SSS: {
    affectiveTraits: [['punctuality','Punctuality'],['integrity','Integrity'],['self_discipline','Self-discipline'],['leadership','Leadership'],['collaboration','Collaboration'],['initiative','Initiative'],['time_management','Time management'],['responsibility','Responsibility'],['communication','Communication'],['critical_thinking','Critical thinking'],['problem_solving','Problem solving'],['professionalism','Professionalism'],['independent_learning','Independent learning']],
    psychomotorTraits: [['laboratory_techniques','Laboratory techniques'],['technical_drawing','Technical drawing'],['computer_applications','Computer applications'],['practical_projects','Practical projects'],['sports_fitness','Sports and physical fitness'],['public_speaking','Public speaking'],['research_skills','Research skills'],['tool_handling','Handling tools and equipment'],['creative_design','Creative design'],['presentation_skills','Presentation skills']],
  },
};

function traitPicker(level, group, title, selected) {
  const options = DEVELOPMENT_TRAIT_PRESETS[level]?.[group] || [];
  const selectedIds = new Set((selected || []).map((item) => item.id));
  return `
    <div class="rs-trait-picker">
      <div class="rs-trait-picker-head"><b>${title}</b><span class="mu small">Choose traits for this level.</span></div>
      <div class="rs-trait-actions">
        <button type="button" class="btn ghost sm" data-trait-action="all" data-trait-level="${level}" data-trait-group="${group}">Select all</button>
        <button type="button" class="btn ghost sm" data-trait-action="clear" data-trait-level="${level}" data-trait-group="${group}">Clear</button>
      </div>
      <div class="rs-trait-options">${options.map(([id,label]) => `<label><input type="checkbox" data-trait-pick="${level}" data-trait-group="${group}" value="${id}"${selectedIds.has(id) ? ' checked' : ''}> ${esc(label)}</label>`).join('')}</div>
      <div class="rs-custom-trait-row"><input type="text" data-custom-trait-input="${level}" data-trait-group="${group}" maxlength="60" placeholder="Add a school-specific trait"><button type="button" class="btn ghost sm" data-trait-add="${level}" data-trait-group="${group}">Add trait</button></div>
    </div>`;
}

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
              <p class="mu small">Select each report-card section to display. Class Teacher, Head Teacher, Form Master and Form Mistress can be enabled independently, including more than one at a time. Form Master and Form Mistress currently use the existing class-teacher comment and name details.</p>
              <div class="rs-layout-grid">
                ${SECTION_OPTIONS.map(([key, label]) => `
                  <label class="rs-layout-option"><input type="checkbox" data-layout-level="${level}" data-layout-key="${key}"${data.layouts?.[level]?.[key] !== false ? " checked" : ""}> ${esc(label)}</label>
                `).join("")}
              </div>
              <h6>Development assessment configuration</h6>
              <p class="mu small">Choose age-appropriate ready-made traits with checkboxes, select all or clear a group, and add school-specific traits. You can still edit the selected lists directly.</p>

              <div class="rs-trait-presets">
                ${traitPicker(level, "affectiveTraits", "Affective / behavioural trait library", data.development?.[level]?.settings?.affectiveTraits || [])}
                ${traitPicker(level, "psychomotorTraits", "Psychomotor / practical trait library", data.development?.[level]?.settings?.psychomotorTraits || [])}
              </div>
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

  function syncTraitTextarea(level, group) {
    const area = $(`[data-${group}="${level}"]`, box);
    const checked = queryAll(`[data-trait-pick="${level}"][data-trait-group="${group}"]:checked`, box);
    const options = DEVELOPMENT_TRAIT_PRESETS[level]?.[group] || [];
    const presetIds = new Set(options.map(([id]) => id));
    const custom = parseTraitLines(area.value).filter((item) => !presetIds.has(item.id));
    const chosen = checked.map((input) => {
      const item = options.find(([id]) => id === input.value);
      return item ? { id: item[0], label: item[1] } : null;
    }).filter(Boolean);
    area.value = [...chosen, ...custom].map((item) => `${item.id} | ${item.label}`).join("\n");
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

    queryAll("[data-level-save]", box).forEach((button) => {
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
          queryAll(`[data-layout-level="${level}"]`, box).forEach((input) => { sections[input.dataset.layoutKey] = input.checked; });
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

    queryAll('[data-trait-pick]', box).forEach((input) => {
      input.onchange = () => syncTraitTextarea(input.dataset.traitPick, input.dataset.traitGroup);
    });

    queryAll('[data-trait-action]', box).forEach((button) => {
      button.onclick = () => {
        const level = button.dataset.traitLevel;
        const group = button.dataset.traitGroup;
        const picks = queryAll(`[data-trait-pick="${level}"][data-trait-group="${group}"]`, box);
        picks.forEach((input) => { input.checked = button.dataset.traitAction === 'all'; });
        if (button.dataset.traitAction === 'clear') $(`[data-${group}="${level}"]`, box).value = '';
        else syncTraitTextarea(level, group);
      };
    });

    queryAll('[data-trait-add]', box).forEach((button) => {
      button.onclick = () => {
        const level = button.dataset.traitAdd;
        const group = button.dataset.traitGroup;
        const input = $(`[data-custom-trait-input="${level}"][data-trait-group="${group}"]`, box);
        const label = input.value.trim();
        if (!label) return toast('Enter a trait name first.');
        const area = $(`[data-${group}="${level}"]`, box);
        const current = parseTraitLines(area.value);
        const id = label.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
        if (!id) return toast('Use a trait name containing letters or numbers.');
        if (current.some((item) => item.id === id)) return toast('That trait is already in the list.');
        if (current.length >= 20) return toast('A maximum of 20 traits is allowed in each group.');
        current.push({ id, label });
        area.value = current.map((item) => `${item.id} | ${item.label}`).join("\n");
        input.value = '';
      };
    });
    box.addEventListener('input', (event) => {
      if (!event.target.matches('[data-custom-fields]')) return;
      const level = event.target.dataset.customFields;
      const preview = $(`[data-preview-fields]`, event.target.parentElement);
      if (preview) preview.textContent = event.target.value.split(/\r?\n/).filter(Boolean).join(' · ');
    });

    queryAll("[data-sigfile]", box).forEach((input) => {
      input.onchange = safe(async () => {
        const file = input.files[0];
        if (!file) return;
        const level = input.dataset.sigfile;
        pending[level] = await resizeSignature(file);
        $(`.sig-row[data-level="${level}"] .sig-preview`, box).innerHTML = `<img src="${pending[level]}" alt="Signature">`;
      });
    });

    queryAll("[data-sigremove]", box).forEach((button) => {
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
