import { boot } from './app.js';
import { get, put, post } from './api.js';
import { esc, $, $$, toast, TERMS, years, table, pager, fmt, safe, modal, xlsx, confirmBox, field } from './utils.js';
import { statusTag, progress, when } from './workflow.js';


const SCORE_FIELDS = ['ca1', 'ca2', 'ca3', 'exam'];
const CA_FIELDS = ['ca1', 'ca2', 'ca3'];


boot('assessments', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';
  let gradingConfig = null;
  let gradingLevels = null;
  let FIELDS = [...SCORE_FIELDS];
  let MAX = { ca1: 10, ca2: 10, ca3: 10, exam: 70 };

  function applyGradingConfig(config) {
    gradingConfig = config;
    FIELDS = [...CA_FIELDS.slice(0, config.caCount), 'exam'];
    MAX = {
      ca1: config.caCount >= 1 ? config.caMarks[0] : 0,
      ca2: config.caCount >= 2 ? config.caMarks[1] : 0,
      ca3: config.caCount >= 3 ? config.caMarks[2] : 0,
      exam: config.examMarks
    };
  }

  async function loadGradingConfig(classId) {
    const selectedClass = classes.find((item) => String(item.id) === String(classId));

    if (!selectedClass?.level) {
      throw new Error('Could not determine the education level of the selected class.');
    }

    // Load saved settings from the database once, then select by class level.
    if (!gradingLevels) {
      const result = await get('/grading-config');
      gradingLevels = result.levels || {};
    }

    const config = gradingLevels[selectedClass.level];

    if (!config) {
      throw new Error(`No grading configuration found for ${selectedClass.level}.`);
    }

    applyGradingConfig(config);
  }

  function gradeForTotal(total) {
    const found = gradingConfig?.grades?.find((item) => total >= item.min);
    return found ? { g: found.grade, remark: found.remark } : { g: '', remark: '' };
  }

  const [settings, classResult] = await Promise.all([get('/settings'), get('/classes')]);
  const classes = classResult.data;

  const mine = isAdmin ? [] : (await get('/assignments/mine')).data;
  const teachers = isAdmin ? (await get('/teachers')).data : [];

  let browsing = false;
  let page = 1;
  let sheetRows = [];      // students shown in the current score sheet
  let sheetInfo = null;    // where this sheet stands: draft, submitted, approved ...
  let correcting = false;  // admin is correcting an approved or submitted sheet

  const submitLabel = isAdmin || !settings.requireApproval ? 'Submit results' : 'Submit for approval';
  let autoAdvance = localStorage.getItem('ss_assessment_auto_advance') !== 'off';
  let advanceMode = localStorage.getItem('ss_assessment_advance_mode') || 'vertical';
  let activeLocalDraftKey = null;
  let recoveredLocalDraft = false;

  function localDraftKey(pick) {
    const owner = user.id || user.email || user.name || 'user';
    return 'ss_assessment_unsaved:' + encodeURIComponent(owner) + ':' +
      [pick.year, pick.term, pick.classId, pick.subjectId].map(encodeURIComponent).join(':');
  }

  function saveLocalDraft() {
    if (!activeLocalDraftKey) return;
    try {
      const { records } = readRows();
      localStorage.setItem(activeLocalDraftKey, JSON.stringify({ savedAt: new Date().toISOString(), records }));
    } catch {
      toast('Could not save the local recovery copy. Check available device storage.', true);
    }
  }

  function clearLocalDraft() {
    if (activeLocalDraftKey) localStorage.removeItem(activeLocalDraftKey);
    recoveredLocalDraft = false;
  }

  function advanceFocus(input) {
    if (!autoAdvance || !input?.dataset?.f) return;
    const rows = $$('#sheet tbody tr');
    const row = input.closest('tr');
    const rowIndex = rows.indexOf(row);
    const fieldIndex = FIELDS.indexOf(input.dataset.f);
    let next = null;

    if (advanceMode === 'horizontal') {
      next = row.querySelector('[data-f="' + FIELDS[fieldIndex + 1] + '"]') || null;
      if (!next && rows[rowIndex + 1]) next = rows[rowIndex + 1].querySelector('[data-f="' + FIELDS[0] + '"]');
    } else if (rows[rowIndex + 1]) {
      next = rows[rowIndex + 1].querySelector('[data-f="' + input.dataset.f + '"]');
    }

    if (next) {
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }


  // ---------- Helpers ----------
  const options = (list) => list.map(([value, label]) => `<option value="${value}">${esc(label)}</option>`).join('');
  const selected = (id) => $('#' + id).options[$('#' + id).selectedIndex]?.text || '';

  const choice = () => ({ year: $('#y').value, term: $('#t').value, classId: $('#c').value, subjectId: $('#s').value });

  async function subjectsFor(classId) {
    if (!isAdmin) {
      return mine.filter((a) => a.classId === classId).map((a) => ({ id: a.subjectId, name: a.subjectName }));
    }

    const offered = await get(`/classes/${classId}`);
    return offered.subjects;
  }

  async function loadSubjects() {
    const subjects = $('#c').value ? await subjectsFor($('#c').value) : [];

    $('#s').innerHTML = options([['', 'Select subject'], ...subjects.map((s) => [s.id, `${s.name}${s.type === 'elective' ? ' (Elective)' : ' (General)'}`])]);
  }


  main.innerHTML = `
    <div class="bar">
      <h2>Assessments</h2>
      <span class="sp"></span>
      ${isAdmin ? '<a class="btn ghost" href="review.html" data-ic="assessments">Results review</a><button class="btn ghost" id="mode">Browse all records</button>' : ''}
    </div>

    <div class="filters">
      <select id="y" aria-label="Academic year">${years(settings.academicYear).map((y) => `<option${y === settings.academicYear ? ' selected' : ''}>${y}</option>`).join('')}</select>
      <select id="t" aria-label="Term">${TERMS.map((t) => `<option${t === settings.currentTerm ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <select id="c" aria-label="Class">${options([['', 'Select class'], ...classes.map((c) => [c.id, c.name])])}</select>
      <select id="s" aria-label="Subject"><option value="">Select subject</option></select>
      <select id="tc" aria-label="Teacher" hidden><option value="">All teachers</option>${options(teachers.map((t) => [t.id, t.name]))}</select>
    </div>

    <div class="assessment-entry-options">
      <label class="assessment-auto-option"><input type="checkbox" id="autoAdvance" ${autoAdvance ? 'checked' : ''}> Automatically move to the next score</label>
      <label class="assessment-direction">Movement
        <select id="advanceMode">
          <option value="vertical" ${advanceMode === 'vertical' ? 'selected' : ''}>Vertical — next student</option>
          <option value="horizontal" ${advanceMode === 'horizontal' ? 'selected' : ''}>Horizontal — next score</option>
        </select>
      </label>
    </div>
    <p class="mu small" id="autoAdvanceHint" style="margin:-4px 0 12px;display:${autoAdvance ? 'block' : 'none'}">Fast entry tip: every score field accepts two digits. For a single-digit score, type a leading zero (for example, 05). The cursor moves automatically as soon as you enter the second digit.</p>
    <p class="mu small" style="margin:-4px 0 12px">Recovery is automatic on this device: unfinished score entries are saved in this browser and restored after a refresh or when you reopen this sheet. Use Save draft or Submit to store them on the school server.</p>
    <div id="mine"></div>
    <div id="sheet"></div>`;


  // ---------- Row calculations ----------
  function calculate(row) {
    const values = FIELDS.map((f) => row.querySelector(`[data-f=${f}]`).value);
    const hasAny = values.some((v) => v !== '');

    FIELDS.forEach((f, index) => {
      const number = Number(values[index]);
      const invalid = values[index] !== '' && (!Number.isInteger(number) || number < 0 || number > MAX[f]);

      row.querySelector(`[data-f=${f}]`).classList.toggle('bad', invalid);
    });

    const total = values.reduce((sum, v) => sum + (Number(v) || 0), 0);
    const complete = values.every((v) => v !== '');
    const result = complete ? gradeForTotal(total) : { g: '', remark: '' };

    row.querySelector('.tot').textContent = complete ? total : '';
    row.querySelector('.gr').textContent = result.g;
    row.querySelector('.rm').textContent = result.remark;
    row.classList.toggle('incomplete', !complete);
    row.dataset.any = hasAny ? '1' : '';
  }

  function updateCount() {
    const rows = $$('#sheet tbody tr');
    const done = rows.filter((row) => !row.classList.contains('incomplete')).length;
    const label = $('#count');

    if (label) label.textContent = `${done} of ${rows.length} students complete`;

    const summary = $('#missingSummary');
    if (summary) {
      const missingRows = rows.map((row) => {
        const missing = FIELDS.filter((field) => row.querySelector(`[data-f=${field}]`).value === '');
        if (!missing.length) return null;
        const studentName = row.children[1].firstChild.textContent.trim();
        return { studentName, missing };
      }).filter(Boolean);

      summary.hidden = missingRows.length === 0;
      summary.innerHTML = missingRows.length
        ? `<b>Students with missing scores (${missingRows.length}):</b><ul>${missingRows.map((item) => `<li>${esc(item.studentName)} — ${item.missing.map((field) => field.toUpperCase()).join(', ')}</li>`).join('')}</ul><span class="mu small">Missing components will appear as - on approved results.</span>`
        : '';
    }
  }


  // ---------- Where this sheet stands ----------
  function statusBanner(sheet) {
    const submitted = sheet.submittedAt ? ` on ${esc(when(sheet.submittedAt))}` : '';
    const reviewed = sheet.reviewedAt ? ` on ${esc(when(sheet.reviewedAt))}` : '';

    if (correcting) {
      return `<div class="banner bad">
        <p><b>Correction mode.</b> Change the scores that are wrong, then press <b>Save correction</b>. You will be asked for a reason, and every change is recorded (old score, new score, who and why).</p>
      </div>`;
    }

    switch (sheet.status) {
      case 'draft':
        return `<div class="banner"><p><b>Draft.</b> Your scores are saved but not submitted yet. Nothing reaches report cards until you submit. Blank boxes are fine in a draft.</p></div>`;

      case 'returned':
        return `<div class="banner warn">
          <p><b>Returned for correction.</b>${sheet.reviewNote ? ` Note: ${esc(sheet.reviewNote)}` : ''}</p>
          <p>Fix the scores, then submit again.</p>
        </div>`;

      case 'submitted':
        return `<div class="banner warn">
          <p><b>Submitted${submitted}.</b> These scores are locked while they wait for approval.</p>
          ${isAdmin ? `<div class="bar">
            <button class="btn" id="approve" data-ic="save" data-busy="Approving...">Approve</button>
            <button class="btn ghost" id="returnSheet">Return to teacher</button>
            <button class="btn ghost" id="correct">Correct scores</button>
          </div>` : '<p>An administrator will review them. You can change them only if they are returned to you.</p>'}
        </div>`;

      case 'approved':
        return `<div class="banner ok">
          <p><b>Approved${reviewed}.</b> These results are final and appear on report cards.</p>
          ${isAdmin ? `<div class="bar">
            <button class="btn ghost" id="correct">Correct scores</button>
            <button class="btn ghost" id="returnSheet">Return to teacher</button>
          </div>` : '<p>They are locked. Ask an administrator if something must be corrected.</p>'}
        </div>`;

      default:
        return '';
    }
  }


  // ---------- Draw the page ----------
  const draw = safe(async () => {
    const pick = choice();
    const box = $('#sheet');

    // Browse mode (admin): read-only list of everything saved
    if (browsing) {
      $('#mine').innerHTML = '';

      const result = await get('/assessments', { ...pick, year: pick.year, term: pick.term, teacherId: $('#tc').value, page, limit: 20 });

      box.innerHTML =
        table(
          [
            ['Student', (a) => esc(a.studentName)],
            ['Class', (a) => esc(a.className)],
            ['Subject', (a) => esc(a.subjectName)],
            ['Teacher', (a) => esc(a.teacherName || '-')],
            ['CA1', (a) => a.ca1], ['CA2', (a) => a.ca2], ['CA3', (a) => a.ca3], ['Exam', (a) => a.exam],
            ['Total', (a) => a.total], ['Grade', (a) => a.grade],
            ['Status', (a) => (a.sheetStatus ? statusTag(a.sheetStatus) : '-')],
            ['Updated', (a) => fmt(a.updatedAt)],
          ],
          result.data,
          'No assessments match these filters.'
        ) + pager(result.total, page, 20);

      return;
    }

    loadMine();

    if (!pick.classId || !pick.subjectId) {
      box.innerHTML = '<div class="empty">Choose a class and subject to enter scores.</div>';
      return;
    }

    // Use the database grading settings for the selected class level.
    await loadGradingConfig(pick.classId);

    const { data, sheet } = await get('/assessments/sheet', pick);

    sheetRows = data;
    sheetInfo = sheet || { status: 'not_started', canEdit: true };

    if (data.length === 0) {
      box.innerHTML = '<div class="empty">This class has no active students.</div>';
      return;
    }

    const open = sheetInfo.canEdit && !correcting;       // normal entry: draft and submit
    const editable = open || (isAdmin && correcting);    // boxes can be typed in
    activeLocalDraftKey = editable ? localDraftKey(pick) : null;
    let localDraft = null;
    if (activeLocalDraftKey) {
      try { localDraft = JSON.parse(localStorage.getItem(activeLocalDraftKey) || 'null'); } catch {}
    }
    recoveredLocalDraft = Boolean(editable && Array.isArray(localDraft?.records));
    if (recoveredLocalDraft) {
      const saved = new Map(localDraft.records.map((record) => [record.studentId, record]));
      data.forEach((student) => {
        const local = saved.get(student.studentId);
        if (local) SCORE_FIELDS.forEach((field) => {
          if (FIELDS.includes(field) && Object.prototype.hasOwnProperty.call(local, field)) student[field] = local[field];
        });
      });
    }
    const localDraftBanner = recoveredLocalDraft
      ? '<div class="banner warn"><p><b>Recovered unsaved entries.</b> Scores typed on this device have been restored. Save a draft or submit them to keep the work on the server.</p><button class="btn ghost sm" id="discardLocalDraft">Discard recovered entries</button></div>'
      : '';

    box.innerHTML = `
      ${statusBanner(sheetInfo)}
      ${localDraftBanner}

      ${editable ? `<div class="bar">
        <button class="btn ghost" id="tpl" data-ic="download">Download Excel template</button>
        <button class="btn ghost" id="upl" data-ic="upload">Upload filled template</button>
        <input type="file" id="file" accept=".xlsx,.xls,.csv" hidden>
      </div>` : ''}

      <div class="tw sc">
        <table>
          <thead>
            <tr><th>S/N</th><th>Student</th>${FIELDS.map((f) => '<th>' + f.toUpperCase() + ' /' + MAX[f] + '</th>').join('')}<th>Total</th><th>Grade</th><th>Remark</th></tr>
          </thead>
          <tbody>
            ${data.map((s, index) => `
              <tr data-sid="${s.studentId}" data-adm="${esc(s.admissionNo)}">
                <td>${index + 1}</td>
                <td>${esc(s.name)}${s.isDraft ? ' <span class="tag info">draft</span>' : ''}<br><span class="mu small">${esc(s.admissionNo)}</span></td>
                ${FIELDS.map((f) => `<td><input type="text" inputmode="numeric" pattern="[0-9]{1,2}" maxlength="2" autocomplete="off" min="0" max="${MAX[f]}" data-f="${f}" value="${s[f] ?? ''}"${editable ? '' : ' disabled'}></td>`).join('')}
                <td class="tot"></td><td class="gr"></td><td class="rm"></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>

      <div class="sheet-actions">
        ${open ? `
          <button class="btn ghost" id="saveDraft" data-ic="save" data-busy="Saving draft...">Save draft</button>
          <button class="btn assessment-submit" id="submit" data-busy="Submitting...">${submitLabel}</button>` : ''}
        ${correcting ? `
          <button class="btn ghost" id="clearCorrection">Clear scores</button>
          <button class="btn" id="saveCorrection" data-ic="save">Save correction</button>
          <button class="btn ghost" id="cancelCorrect">Cancel</button>` : ''}
        <span class="mu small" id="count"></span>
      </div>
      <div id="missingSummary" class="banner warn" hidden></div>
      ${open ? '<p class="mu small">You may submit with missing score components. The administrator can review the missing entries before approval; approved results show - for each missing component.</p>' : ''}`;

    $$('#sheet tbody tr').forEach(calculate);
    updateCount();
  });


  // ---------- Teacher's list of sheets and their status ----------
  const loadMine = async () => {
    if (isAdmin) return;

    try {
      const result = await get('/results/status', { year: $('#y').value, term: $('#t').value });

      if (result.data.length === 0) {
        $('#mine').innerHTML = '';
        return;
      }

      const s = result.summary;

      $('#mine').innerHTML = `
        <div class="panel" style="margin-bottom:14px">
          <h3>Submission status: ${esc(result.term)}, ${esc(result.year)}</h3>
          <p class="mu small" style="margin-top:0">
            ${s.approved} approved &middot; ${s.submitted} awaiting approval &middot;
            ${s.returned} returned &middot; ${s.draft} draft &middot; ${s.notStarted} not started
          </p>
          ${table(
            [
              ['Class', (r) => esc(r.className)],
              ['Subject', (r) => esc(r.subjectName)],
              ['Scores', (r) => progress(Math.max(r.entered, r.drafted), r.students)],
              ['Status', (r) => `${statusTag(r.status)}${r.status === 'returned' && r.reviewNote ? `<br><span class="mu small">${esc(r.reviewNote)}</span>` : ''}`],
              ['', (r) => `<button class="btn ghost sm" data-open="${r.classId}|${r.subjectId}">Open</button>`],
            ],
            result.data
          )}
        </div>`;
    } catch {
      $('#mine').innerHTML = ''; // the status list is a convenience; the sheet itself still works
    }
  };


  // ---------- Reading the boxes ----------
  function readRows() {
    const records = [];
    const bad = [];
    const incomplete = [];
    const missingDetails = [];

    $('#sheet tbody tr').forEach((row) => {
      const name = row.children[1].firstChild.textContent.trim();
      const numbers = FIELDS.map((f) => {
        const text = row.querySelector(`[data-f=${f}]`).value;
        return text === '' ? null : Number(text);
      });

      if (numbers.some((n, i) => n !== null && (!Number.isInteger(n) || n < 0 || n > MAX[FIELDS[i]]))) bad.push(name);
      if (numbers.some((n) => n === null)) {
        incomplete.push(name);
        missingDetails.push({
          name,
          fields: FIELDS.filter((field) => row.querySelector(`[data-f=${field}]`).value === ''),
        });
      }

      const scores = Object.fromEntries(SCORE_FIELDS.map((f) => {
        if (!FIELDS.includes(f)) return [f, 0];
        const value = row.querySelector(`[data-f=${f}]`).value;
        return [f, value === '' ? null : Number(value)];
      }));
      records.push({ studentId: row.dataset.sid, ...scores });
    });

    return { records, bad, incomplete, missingDetails };
  }

  const names = (list) => `${list.slice(0, 3).join(', ')}${list.length > 3 ? ` (+${list.length - 3} more)` : ''}`;

  function assertValid(bad) {
    if (bad.length > 0) {
      const ranges = FIELDS.map((f) => f.toUpperCase() + ' 0-' + MAX[f]).join(', ');
      throw new Error(`Fix the scores for: ${names(bad)}. Allowed ranges: ${ranges}; whole numbers only.`);
    }
  }


  // ---------- Save draft ----------
  async function saveDraft() {
    const pick = choice();
    const { records, bad } = readRows();

    assertValid(bad);

    const result = await put('/results/draft', { ...pick, records });

    clearLocalDraft();
    toast(`Draft saved (${result.saved} student(s) with scores).`);
    draw();
  }


  // ---------- Submit ----------
  async function submitSheet() {
    const pick = choice();
    const { records, bad, incomplete } = readRows();

    assertValid(bad);

    const note = incomplete.length
      ? `${incomplete.length} student(s) have missing score components. An administrator can review them; approved results will show - for each missing component.`
      : (isAdmin || !settings.requireApproval
        ? 'The results will be final.'
        : 'The scores will be locked until an administrator approves them.');

    if (!(await confirmBox(`Submit scores for ${records.length} student(s)? ${note}`))) return;

    const result = await post('/results/submit', { ...pick, records });
    clearLocalDraft();

    toast(result.status === 'approved' ? 'Results submitted and approved.' : 'Scores submitted. They are waiting for approval.');
    draw();
  }


  // ---------- Clear scores during correction ----------
  async function clearCorrectionScores() {
    if (!isAdmin || !correcting) return;

    if (!(await confirmBox('Clear every score currently shown in this correction sheet? This only clears the unsaved screen entries. The saved results will remain unchanged unless you submit a correction.'))) return;

    $('#sheet tbody tr').forEach((row) => {
      FIELDS.forEach((field) => {
        const input = row.querySelector(`[data-f=${field}]`);
        if (input) input.value = '';
      });
      calculate(row);
    });

    // Remove any recovery copy of the pre-clear edits. The server copy is untouched.
    clearLocalDraft();
    updateCount();
    toast('Scores cleared from this correction sheet. Saved results have not changed.');
  }


  // ---------- Administrator actions ----------
  const approve = async () => {
    await post('/results/review', { ...choice(), decision: 'approve' });
    toast('Results approved.');
    draw();
  };

  function askReturn() {
    modal(
      'Return to the teacher',
      `<div><p class="mu small">The teacher will see your note and can fix and resubmit. Until then these results are left out of printed report cards.</p>
        <label>What should be fixed?<textarea name="note" rows="3" style="width:100%"></textarea></label></div>`,
      async (data) => {
        await post('/results/review', { ...choice(), decision: 'return', note: data.note || '' });
        toast('Returned to the teacher.');
        draw();
      },
      { ok: 'Return' }
    );
  }

  async function saveCorrection() {
    const { records, bad, incomplete } = readRows();

    assertValid(bad);

    if (incomplete.length > 0) {
      throw new Error(`Scores are missing for: ${names(incomplete)}. A corrected sheet must have every enabled score component for each student.`);
    }

    modal(
      'Reason for the correction',
      `<div><p class="mu small">This is saved with the old and new scores.</p>
        <label>Reason<textarea name="reason" rows="3" style="width:100%" placeholder="For example: Exam score was entered wrongly"></textarea></label></div>`,
      async (data) => {
        const result = await post('/results/correct', { ...choice(), reason: data.reason || '', records });

        clearLocalDraft();
        toast(`Correction saved (${result.corrected} score set(s) changed).`);
        correcting = false;
        draw();
      },
      { ok: 'Save correction' }
    );
  }


  // ---------- Excel template (download) ----------
  function downloadTemplate() {
    const X = xlsx();

    if (!X) return;

    const pick = choice();
    const className = selected('c');
    const subjectName = selected('s');

    const header = ['S/N', 'Admission No', 'Student name', ...FIELDS.map((f) => f.toUpperCase() + ' (' + MAX[f] + ')')];
    const body = sheetRows.map((s, index) => [index + 1, s.admissionNo, s.name, ...FIELDS.map((f) => s[f] ?? '')]);

    const scores = X.utils.aoa_to_sheet([header, ...body]);
    scores['!cols'] = [{ wch: 6 }, { wch: 24 }, { wch: 34 }, ...FIELDS.map(() => ({ wch: 12 }))];

    const info = X.utils.aoa_to_sheet([
      ['Class', className],
      ['Subject', subjectName],
      ['Term', pick.term],
      ['Academic year', pick.year],
      ['How to fill', 'Enter ' + FIELDS.map((f) => f.toUpperCase() + ' (0 to ' + MAX[f] + ')').join(', ') + ' as whole numbers. Do not change the Admission No column or the header row.'],
    ]);

    const book = X.utils.book_new();

    X.utils.book_append_sheet(book, scores, 'Scores');
    X.utils.book_append_sheet(book, info, 'Info');
    X.writeFile(book, `Scores - ${className} - ${subjectName} - ${pick.term}.xlsx`.replace(/[\\/:*?"<>|]/g, '-'));
  }


  // ---------- Excel template (upload) ----------
  // Fills the on-screen sheet so the teacher can check it, then save a draft or submit.
  // Blank cells are left as they are, so a partly filled file is fine.
  async function readTemplate(file) {
    const X = xlsx();

    if (!X) return;

    const book = X.read(await file.arrayBuffer(), { type: 'array' });
    const sheet = book.Sheets.Scores || book.Sheets[book.SheetNames[0]];
    const records = X.utils.sheet_to_json(sheet, { defval: '' });

    // Find a column whatever its exact heading ("CA1 (20)", "ca1" ...)
    const cell = (record, name) => {
      const key = Object.keys(record).find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, '').startsWith(name));

      return key === undefined ? '' : record[key];
    };

    const problems = [];
    let filled = 0;

    records.forEach((record, index) => {
      const admission = String(cell(record, 'admissionno')).trim();

      if (!admission) return;

      const row = $$('#sheet tbody tr').find((tr) => tr.dataset.adm === admission);
      const rowNumber = index + 2; // row 1 is the header

      if (!row) {
        problems.push(`Row ${rowNumber}: ${admission} is not in this class.`);
        return;
      }

      const values = FIELDS.map((f) => cell(record, f));

      if (values.every((v) => String(v).trim() === '')) return; // nothing entered for this student

      const bad = FIELDS.filter((f, i) => {
        const text = String(values[i]).trim();
        const number = Number(values[i]);

        return text !== '' && (!Number.isInteger(number) || number < 0 || number > MAX[f]);
      });

      if (bad.length > 0) {
        problems.push(`Row ${rowNumber} (${admission}): check ${bad.map((f) => f.toUpperCase()).join(', ')}. Allowed ranges: ${FIELDS.map((f) => f.toUpperCase() + ' 0-' + MAX[f]).join(', ')}.`);
        return;
      }

      FIELDS.forEach((f, i) => {
        if (String(values[i]).trim() !== '') row.querySelector(`[data-f=${f}]`).value = Number(values[i]);
      });

      calculate(row);
      filled += 1;
    });

    updateCount();
    saveLocalDraft();

    if (problems.length > 0) {
      modal(
        `${filled} row(s) filled, ${problems.length} problem(s)`,
        `<div><p class="mu small">Rows with problems were skipped. Fix them in the file or type them in on screen, then save a draft or submit.</p>
          ${table([['Problem', (p) => esc(p)]], problems)}</div>`
      );
    } else {
      toast(`${filled} row(s) filled from the file. Check them, then save a draft or submit.`);
    }
  }


  // ---------- Events ----------
  async function openSheetFor(classId, subjectId) {
    $('#c').value = classId;
    await loadSubjects();
    $('#s').value = subjectId;
    correcting = false;
    draw();
    $('#sheet').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  $('#c').onchange = safe(async () => {
    await loadSubjects();
    page = 1;
    correcting = false;
    draw();
  });

  for (const id of ['y', 't', 's', 'tc']) {
    $('#' + id).onchange = () => { page = 1; correcting = false; draw(); };
  }

  if (isAdmin) {
    $('#mode').onclick = () => {
      browsing = !browsing;
      $('#mode').textContent = browsing ? 'Back to score entry' : 'Browse all records';
      $('#tc').hidden = !browsing;
      page = 1;
      draw();
    };
  }

  main.oninput = (event) => {
    if (event.target.dataset.f) {
      const input = event.target;
      // Only advance once the teacher has entered exactly two digits (e.g. 05).
      input.value = input.value.replace(/\D/g, '').slice(0, 2);
      calculate(input.closest('tr'));
      updateCount();
      saveLocalDraft();

      if (input.value.length === 2 && Number(input.value) <= MAX[input.dataset.f]) advanceFocus(input);
    }
  };

  main.onchange = safe(async (event) => {
    if (event.target.id === 'file' && event.target.files[0]) {
      await readTemplate(event.target.files[0]);
      event.target.value = '';
      return;
    }
    if (event.target.id === 'autoAdvance') {
      autoAdvance = event.target.checked;
      localStorage.setItem('ss_assessment_auto_advance', autoAdvance ? 'on' : 'off');
      $('#autoAdvanceHint').style.display = autoAdvance ? 'block' : 'none';
      return;
    }
    if (event.target.id === 'advanceMode') {
      advanceMode = event.target.value === 'horizontal' ? 'horizontal' : 'vertical';
      localStorage.setItem('ss_assessment_advance_mode', advanceMode);
      return;
    }

  });

  main.onclick = safe(async (event) => {
    const button = event.target.closest('button, [data-p]');

    if (!button) return;

    if (button.dataset.p) {
      page = Number(button.dataset.p);
      return draw();
    }

    if (button.dataset.open) {
      const [classId, subjectId] = button.dataset.open.split('|');

      return openSheetFor(classId, subjectId);
    }

    switch (button.id) {
      case 'discardLocalDraft': clearLocalDraft(); toast('Recovered local entries discarded.'); return draw();
      case 'tpl': return downloadTemplate();
      case 'upl': return $('#file').click();
      case 'saveDraft': return saveDraft();
      case 'submit': return submitSheet();
      case 'approve': return approve();
      case 'returnSheet': return askReturn();
      case 'correct': correcting = true; return draw();
      case 'cancelCorrect': correcting = false; return draw();
      case 'clearCorrection': return clearCorrectionScores();
      case 'saveCorrection': return saveCorrection();
      default: return undefined;
    }
  });


  // ---------- Opened from a link (for example from Results review) ----------
  const wanted = new URLSearchParams(location.search);

  if (wanted.get('class') && wanted.get('subject')) {
    for (const [id, key] of [['y', 'year'], ['t', 'term']]) {
      const value = wanted.get(key);

      if (value && [...$('#' + id).options].some((option) => option.value === value || option.text === value)) {
        $('#' + id).value = value;
      }
    }

    await openSheetFor(wanted.get('class'), wanted.get('subject'));
  } else {
    draw();
  }
});
