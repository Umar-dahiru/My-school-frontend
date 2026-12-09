import { boot } from './app.js';
import { get, put, post, patch } from './api.js';
import { esc, $, $$, toast, safe, table, xlsx, modal, select } from './utils.js';
import { when } from './workflow.js';


const STATUSES = [
  { value: 'present', letter: 'P', label: 'Present', css: 'p' },
  { value: 'absent', letter: 'A', label: 'Absent', css: 'a' },
  { value: 'late', letter: 'L', label: 'Late', css: 'l' },
  { value: 'excused', letter: 'E', label: 'Excused', css: 'e' },
];

// What a teacher may type in the Excel file for each student
const FROM_LETTER = {
  P: 'present', PRESENT: 'present',
  A: 'absent', ABSENT: 'absent',
  L: 'late', LATE: 'late',
  E: 'excused', EXCUSED: 'excused',
};

const TO_LETTER = { present: 'P', absent: 'A', late: 'L', excused: 'E' };

const todayText = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time


boot('attendance', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';
  const classes = (await get('/attendance/classes')).data;
  let tab = 'take';
  let rows = []; // students in the sheet on screen
  let lock = { locked: false }; // is this date locked for the teacher?

  const classOptions = (selectedId = '') =>
    '<option value="">Select class</option>' +
    classes.map((c) => `<option value="${c.id}"${c.id === selectedId ? ' selected' : ''}>${esc(c.name)}</option>`).join('');

  const selectedText = (id) => $('#' + id).options[$('#' + id).selectedIndex]?.text || '';

  main.innerHTML = `
    <div class="bar"><h2>Attendance</h2></div>
    <div class="tabs" role="tablist" aria-label="Attendance views">
      <button type="button" class="btn ghost on" id="tabTake" role="tab" aria-selected="true" aria-controls="view">Take attendance</button>
      <button type="button" class="btn ghost" id="tabSummary" role="tab" aria-selected="false" aria-controls="view" tabindex="-1">Daily summary</button>
      <button type="button" class="btn ghost" id="tabTerm" role="tab" aria-selected="false" aria-controls="view" tabindex="-1">Term summary</button>
      <button type="button" class="btn ghost" id="tabReq" role="tab" aria-selected="false" aria-controls="view" tabindex="-1">${isAdmin ? 'Edit requests' : 'My edit requests'}</button>
    </div>
    <div id="view"></div>`;


  // =============================================================
  // Tab 1: take attendance (one by one, or from an Excel file)
  // =============================================================
  function showTake() {
    $('#view').innerHTML = `
      <div class="filters">
        <select id="cls" aria-label="Class">${classOptions()}</select>
        <input type="date" id="day" value="${todayText()}" max="${todayText()}" aria-label="Date">
      </div>
      <div id="sheet"><div class="empty">Choose a class and a date.</div></div>`;

    $('#cls').onchange = loadSheet;
    $('#day').onchange = loadSheet;
  }


  function counts() {
    const found = Object.fromEntries(STATUSES.map((s) => [s.value, 0]));
    let marked = 0;

    $$('#sheet input[type=radio]:checked').forEach((radio) => {
      found[radio.value] += 1;
      marked += 1;
    });

    $('#count').textContent =
      `${marked} of ${rows.length} marked: ${found.present} present, ${found.absent} absent, ${found.late} late, ${found.excused} excused`;
  }


  const loadSheet = safe(async () => {
    const classId = $('#cls').value;
    const date = $('#day').value;

    if (!classId || !date) {
      $('#sheet').innerHTML = '<div class="empty">Choose a class and a date.</div>';
      return;
    }

    const result = await get('/attendance/sheet', { classId, date });

    rows = result.data;
    lock = result;

    if (rows.length === 0) {
      $('#sheet').innerHTML = '<div class="empty">This class has no active students.</div>';
      return;
    }

    $('#sheet').innerHTML = `
      ${lockBanner(lock)}
      <fieldset class="fieldset-plain"${lock.locked ? ' disabled' : ''}>
      <div class="bar">
        <button class="btn ghost" id="allPresent" data-ic="plus">Mark all present</button>
        <button class="btn ghost" id="tpl" data-ic="download">Download Excel template</button>
        <button class="btn ghost" id="upl" data-ic="upload">Upload filled template</button>
        <input type="file" id="file" accept=".xlsx,.xls,.csv" hidden>
      </div>

      <div class="legend-line">
        ${STATUSES.map((s) => `<span><b>${s.letter}</b> = ${s.label}</span>`).join('')}
        <span id="count"></span>
      </div>

      ${table(
        [
          ['S/N', (s) => rows.indexOf(s) + 1],
          ['Student', (s) => `${esc(s.name)}<br><span class="mu small">${esc(s.admissionNo)}</span>`],
          ['Status', (s) => `<div class="seg" data-sid="${s.studentId}">
            ${STATUSES.map((st) => `
              <label class="chip ${st.css}" title="${st.label}">
                <input type="radio" name="st-${s.studentId}" value="${st.value}"${s.status === st.value ? ' checked' : ''}>
                <span>${st.letter}</span>
              </label>`).join('')}
          </div>`],
        ],
        rows
      )}

      <p><button class="btn" id="saveAtt" data-ic="save" data-busy="Saving attendance...">Save attendance</button></p>
      </fieldset>`;

    counts();
  });


  // ---------- Locked dates and permission requests ----------
  function lockBanner(info) {
    if (info.permission) {
      return `<div class="banner ok"><p><b>Permission granted.</b> You can change this date until ${esc(when(info.request.expiresAt))}.</p></div>`;
    }

    if (!info.locked) return '';

    const request = info.request;
    const intro = `<p><b>This date is locked.</b> Teachers can take or change attendance for today and the last ${info.editDays} day(s). Older dates need an administrator's permission.</p>`;

    if (request && request.status === 'pending') {
      return `<div class="banner warn">${intro}<p>Your request is waiting for an administrator.</p></div>`;
    }

    if (request && request.status === 'rejected') {
      return `<div class="banner bad">${intro}<p>Your last request was rejected${request.decisionNote ? `: ${esc(request.decisionNote)}` : ''}.</p>
        <button class="btn ghost" id="reqEdit">Request again</button></div>`;
    }

    return `<div class="banner warn">${intro}
      ${request && request.status === 'approved' ? '<p>Your earlier permission has expired.</p>' : ''}
      <button class="btn" id="reqEdit">Request permission to edit</button></div>`;
  }

  function askPermission() {
    const classId = $('#cls').value;
    const date = $('#day').value;

    modal(
      'Request permission to edit',
      `<div><p class="mu small">${esc(selectedText('cls'))}, ${esc(date)}. An administrator will review your request. If approved, you can edit this date for a limited time.</p>
        <label>Why does this date need to be changed?<textarea name="reason" rows="3" style="width:100%"></textarea></label></div>`,
      async (data) => {
        await post('/attendance/requests', { classId, date, reason: data.reason || '' });
        toast('Request sent. An administrator will review it.');
        loadSheet();
      },
      { ok: 'Send request' }
    );
  }

  const REQUEST_TAG = { pending: 'warn', approved: 'ok', rejected: 'no' };

  const showRequests = safe(async () => {
    const { data } = await get('/attendance/requests');

    $('#view').innerHTML = `
      <p class="mu small">${isAdmin
        ? `Teachers can change attendance for today and the previous days set in Settings. Older dates need your approval, which lasts for the time you choose.`
        : 'Requests you sent for dates that are locked.'}</p>
      ${table(
        [
          ['Date', (r) => esc(r.date)],
          ['Class', (r) => esc(r.className)],
          ...(isAdmin ? [['Teacher', (r) => esc(r.requestedByName)]] : []),
          ['Reason', (r) => esc(r.reason)],
          ['Status', (r) => `<span class="tag ${REQUEST_TAG[r.status]}">${esc(r.status)}</span>${r.decidedByName ? `<br><span class="mu small">${esc(r.decidedByName)}${r.status === 'approved' && r.expiresAt ? `, until ${esc(when(r.expiresAt))}` : ''}${r.decisionNote ? `: ${esc(r.decisionNote)}` : ''}</span>` : ''}`],
          ...(isAdmin ? [['', (r) => (r.status === 'pending'
            ? `<button class="btn sm" data-decide="approve" data-id="${r.id}">Approve</button> <button class="btn ghost sm" data-decide="reject" data-id="${r.id}">Reject</button>`
            : '')]] : []),
        ],
        data,
        'There are no requests.'
      )}`;
  });

  function decide(id, decision) {
    const approving = decision === 'approve';

    modal(
      approving ? 'Approve this request' : 'Reject this request',
      `<div>
        ${approving ? select('How long can the teacher edit it?', 'hours', [[24, '24 hours'], [48, '2 days'], [72, '3 days'], [168, '1 week']]) : ''}
        <label>Note (optional)<textarea name="note" rows="2" style="width:100%"></textarea></label>
      </div>`,
      async (data) => {
        await patch(`/attendance/requests/${id}`, { decision, note: data.note || '', ...(approving ? { hours: Number(data.hours) } : {}) });
        toast(approving ? 'Request approved.' : 'Request rejected.');
        showRequests();
      },
      { ok: approving ? 'Approve' : 'Reject' }
    );
  }


  // ---------- Excel template: download ----------
  function downloadTemplate() {
    const X = xlsx();

    if (!X) return;

    const className = selectedText('cls');
    const date = $('#day').value;

    const marked = Object.fromEntries(
      $$('#sheet input[type=radio]:checked').map((radio) => [radio.name.replace('st-', ''), radio.value])
    );

    const header = ['S/N', 'Admission No', 'Student name', 'Status (P/A/L/E)'];
    const body = rows.map((s, index) => [index + 1, s.admissionNo, s.name, TO_LETTER[marked[s.studentId]] || '']);

    const sheet = X.utils.aoa_to_sheet([header, ...body]);

    sheet['!cols'] = [{ wch: 6 }, { wch: 24 }, { wch: 34 }, { wch: 16 }];

    const info = X.utils.aoa_to_sheet([
      ['Class', className],
      ['Date', date],
      ['How to fill', 'Type P (present), A (absent), L (late) or E (excused) in the Status column. Do not change the Admission No column or the header row.'],
    ]);

    const book = X.utils.book_new();

    X.utils.book_append_sheet(book, sheet, 'Attendance');
    X.utils.book_append_sheet(book, info, 'Info');
    X.writeFile(book, `Attendance - ${className} - ${date}.xlsx`.replace(/[\\/:*?"<>|]/g, '-'));
  }


  // ---------- Excel template: upload (fills the screen; then press Save) ----------
  async function readTemplate(file) {
    const X = xlsx();

    if (!X) return;

    const book = X.read(await file.arrayBuffer(), { type: 'array' });
    const records = X.utils.sheet_to_json(book.Sheets.Attendance || book.Sheets[book.SheetNames[0]], { defval: '' });

    const cell = (record, name) => {
      const key = Object.keys(record).find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, '').startsWith(name));

      return key === undefined ? '' : record[key];
    };

    const problems = [];
    let filled = 0;

    records.forEach((record, index) => {
      const admission = String(cell(record, 'admissionno')).trim();
      const letter = String(cell(record, 'status')).trim().toUpperCase();

      if (!admission || !letter) return;

      const student = rows.find((s) => s.admissionNo === admission);
      const rowNumber = index + 2;

      if (!student) {
        problems.push(`Row ${rowNumber}: ${admission} is not in this class.`);
        return;
      }

      const status = FROM_LETTER[letter];

      if (!status) {
        problems.push(`Row ${rowNumber} (${admission}): "${letter}" is not P, A, L or E.`);
        return;
      }

      $(`input[name="st-${student.studentId}"][value="${status}"]`).checked = true;
      filled += 1;
    });

    counts();

    if (problems.length > 0) {
      modal(
        `${filled} row(s) filled, ${problems.length} problem(s)`,
        `<div><p class="mu small">Rows with problems were skipped. Fix them, or tap the buttons on screen, then press Save attendance.</p>
          ${table([['Problem', (p) => esc(p)]], problems)}</div>`
      );
    } else {
      toast(`${filled} row(s) filled from the file. Check them, then press Save attendance.`);
    }
  }


  async function saveAttendance() {
    const records = $$('#sheet input[type=radio]:checked').map((radio) => ({
      studentId: radio.name.replace('st-', ''),
      status: radio.value,
    }));

    if (records.length === 0) throw new Error('Mark at least one student first.');

    const result = await put('/attendance/bulk', { classId: $('#cls').value, date: $('#day').value, records });

    const left = rows.length - result.saved;

    toast(`Attendance saved for ${result.saved} student(s).${left > 0 ? ` ${left} not marked.` : ''}`);
  }


  // =============================================================
  // Tab 2: summary for a date range
  // =============================================================
  function showSummary() {
    const first = new Date();

    first.setDate(1);

    $('#view').innerHTML = `
      <div class="filters">
        <select id="scls" aria-label="Class">${classOptions()}</select>
        <input type="date" id="from" value="${first.toLocaleDateString('en-CA')}" aria-label="From">
        <input type="date" id="to" value="${todayText()}" aria-label="To">
        <button class="btn" id="load" data-ic="eye" data-busy="Loading...">Show summary</button>
        <button class="btn ghost" id="export" data-ic="download" hidden>Export Excel</button>
      </div>
      <p class="mu small" id="note"></p>
      <div id="result"><div class="empty">Choose a class and dates, then press Show summary.</div></div>`;
  }


  let summaryRows = [];

  const loadSummary = safe(async () => {
    const classId = $('#scls').value;

    if (!classId) throw new Error('Select a class first.');

    const result = await get('/attendance/summary', { classId, from: $('#from').value, to: $('#to').value });

    summaryRows = result.data;

    $('#note').textContent = `${result.days} day(s) with attendance records in this period. Present and late count as attended; excused days are left out of the rate.`;
    $('#export').hidden = false;

    $('#result').innerHTML = table(
      [
        ['S/N', (r) => summaryRows.indexOf(r) + 1],
        ['Student', (r) => `${esc(r.name)}<br><span class="mu small">${esc(r.admissionNo)}</span>`],
        ['Present', (r) => r.present],
        ['Absent', (r) => (r.absent ? `<span class="tag no">${r.absent}</span>` : 0)],
        ['Late', (r) => r.late],
        ['Excused', (r) => r.excused],
        ['Rate', (r) => (r.rate == null ? '-' : `<b>${r.rate}%</b>`)],
      ],
      summaryRows,
      'No students in this class.'
    );
  });


  function exportSummary() {
    const X = xlsx();

    if (!X) return;

    const data = summaryRows.map((r, index) => ({
      'S/N': index + 1,
      'Admission No': r.admissionNo,
      'Student name': r.name,
      Present: r.present,
      Absent: r.absent,
      Late: r.late,
      Excused: r.excused,
      'Rate %': r.rate ?? '',
    }));

    const book = X.utils.book_new();

    X.utils.book_append_sheet(book, X.utils.json_to_sheet(data), 'Summary');
    X.writeFile(book, `Attendance summary - ${selectedText('scls')} - ${$('#from').value} to ${$('#to').value}.xlsx`.replace(/[\\/:*?"<>|]/g, '-'));
  }



  // =============================================================
  // Tab 3: manual term attendance totals
  // =============================================================
  let termRows = [];
  let termSheet = null;

  function validateAcademicYear(value) {
    const match = /^(\d{4})\/(\d{4})$/.exec(String(value || '').trim());
    if (!match || Number(match[2]) !== Number(match[1]) + 1) {
      throw new Error('Enter the academic year in YYYY/YYYY format, with consecutive years (for example, 2026/2027).');
    }
    return `${match[1]}/${match[2]}`;
  }

  function defaultAcademicYear() {
    const now = new Date();
    const year = now.getFullYear();
    return now.getMonth() >= 7 ? `${year}/${year + 1}` : `${year - 1}/${year}`;
  }

  function showTerm() {
    $('#view').innerHTML = `
      <div class="filters">
        <select id="tcls" aria-label="Class">${classOptions()}</select>
        <input id="tyear" type="text" value="${defaultAcademicYear()}" placeholder="2026/2027" aria-label="Academic year">
        <select id="tterm" aria-label="Term">
          <option>First Term</option><option>Second Term</option><option>Third Term</option>
        </select>
        <button class="btn" id="tload">Load class</button>
      </div>
      <div id="termWork"><div class="empty">Choose a class, academic year and term.</div></div>`;
  }

  const loadTerm = safe(async () => {
    const classId = $('#tcls').value;
    const year = $('#tyear').value.trim();
    const term = $('#tterm').value;
    if (!classId) throw new Error('Select a class first.');
    const academicYear = validateAcademicYear(year);
    const result = await get('/term-attendance/sheet', { classId, year: academicYear, term });
    termRows = result.data;
    termSheet = result.sheet;
    if (!termRows.length) {
      $('#termWork').innerHTML = '<div class="empty">This class has no active students.</div>';
      return;
    }
    const locked = ['submitted', 'approved'].includes(termSheet?.status);
    $('#termWork').innerHTML = `
      <div class="panel" style="margin-top:12px">
        <div class="bar" style="align-items:center">
          <label>Total school days <input id="totalDays" type="number" min="1" max="366" value="${termSheet?.totalSchoolDays || ''}" style="width:110px" ${locked ? 'disabled' : ''}></label>
          <span class="tag ${termSheet?.status === 'approved' ? 'ok' : termSheet?.status === 'submitted' ? 'warn' : ''}">${esc(termSheet?.status || 'not saved')}</span>
        </div>
        <p class="mu small">Each student's four totals must add up exactly to total school days. Late is counted as attended; excused days are shown separately.</p>
        ${table([
          ['Student', r => `${esc(r.name)}<br><span class="mu small">${esc(r.admissionNo)}</span>`],
          ...['present','absent','late','excused'].map(field => [field[0].toUpperCase()+field.slice(1), r => `<input type="number" min="0" max="366" value="${r[field]}" data-student="${r.studentId}" data-field="${field}" style="width:76px" ${locked ? 'disabled' : ''}>`]),
          ['Total', r => `<b data-total="${r.studentId}">${r.present+r.absent+r.late+r.excused}</b>`],
        ], termRows)}
        <p class="mu small">Status: ${esc(termSheet?.status || 'not saved')}</p>
        <div class="bar">
          ${locked ? (isAdmin ? '<button class="btn" id="tReopen">Reopen for editing</button>' : '') : '<button class="btn ghost" id="tImport">Import daily counts</button><button class="btn" id="tSave">Save draft</button>'}
          ${termSheet?.status === 'draft' ? '<button class="btn ghost" id="tSubmit">Submit for approval</button>' : ''}
          ${isAdmin && termSheet?.status === 'submitted' ? '<button class="btn" id="tApprove">Approve</button>' : ''}
        </div>
      </div>`;
  });

  function readTermRows() {
    return termRows.map(row => {
      const values = {};
      ['present','absent','late','excused'].forEach(field => {
        values[field] = Number($(`input[data-student="${row.studentId}"][data-field="${field}"]`)?.value || 0);
      });
      return { studentId: row.studentId, ...values };
    });
  }


  const importDailyTerm = safe(async () => {
    const academicYear = validateAcademicYear($('#tyear').value);
    const result = await get('/term-attendance/from-daily', {
      classId: $('#tcls').value, year: academicYear, term: $('#tterm').value,
    });
    $('#totalDays').value = result.totalSchoolDays;
    const byId = new Map(result.data.map(row => [row.studentId, row]));
    termRows = termRows.map(row => ({ ...row, ...(byId.get(row.studentId) || {}) }));
    termRows.forEach(row => {
      ['present','absent','late','excused'].forEach(field => {
        const input = $(`input[data-student="${row.studentId}"][data-field="${field}"]`);
        if (input) input.value = row[field] || 0;
      });
      const total = ['present','absent','late','excused'].reduce((sum, field) => sum + Number(row[field] || 0), 0);
      const output = $(`b[data-total="${row.studentId}"]`);
      if (output) output.textContent = total;
    });
    toast('Daily counts imported. Review every student and reconcile any unmarked school days before saving.');
  });

  const saveTerm = safe(async () => {
    const academicYear = validateAcademicYear($('#tyear').value);
    const totalSchoolDays = Number($('#totalDays').value);
    const records = readTermRows();
    if (!Number.isInteger(totalSchoolDays) || totalSchoolDays < 1 || totalSchoolDays > 366) {
      throw new Error('Enter total school days between 1 and 366.');
    }
    if (records.some(r => r.present+r.absent+r.late+r.excused !== totalSchoolDays)) {
      throw new Error('For every student, Present + Absent + Late + Excused must equal total school days.');
    }
    await put('/term-attendance/sheet', {
      classId: $('#tcls').value, year: academicYear, term: $('#tterm').value,
      totalSchoolDays, records,
    });
    toast('Term attendance draft saved.');
    loadTerm();
  });

  const submitTerm = safe(async () => {
    const academicYear = validateAcademicYear($('#tyear').value);
    await post('/term-attendance/submit', {
      classId: $('#tcls').value, year: academicYear, term: $('#tterm').value,
    });
    toast('Term attendance submitted for administrator approval.');
    loadTerm();
  });

  const reviewTerm = safe(async (decision) => {
    const academicYear = validateAcademicYear($('#tyear').value);
    await patch('/term-attendance/review', {
      classId: $('#tcls').value, year: academicYear, term: $('#tterm').value,
      decision, note: '',
    });
    toast(decision === 'approve' ? 'Term attendance approved.' : 'Term attendance reopened.');
    loadTerm();
  });

  // =============================================================
  // Events
  // =============================================================
  function setTab(name) {
    tab = name;
    const tabs = { take: 'tabTake', summary: 'tabSummary', term: 'tabTerm', requests: 'tabReq' };
    Object.entries(tabs).forEach(([name, id]) => {
      const active = name === tab;
      const button = $('#' + id);
      button.classList.toggle('on', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });

    if (tab === 'take') showTake();
    else if (tab === 'summary') showSummary();
    else if (tab === 'term') showTerm();
    else showRequests();
  }

  main.onchange = safe(async (event) => {
    if (event.target.matches('#sheet input[type=radio]')) counts();
    if (event.target.matches('#termWork input[data-field]')) {
      const id = event.target.dataset.student;
      const total = ['present','absent','late','excused'].reduce((sum, field) =>
        sum + Number($(`input[data-student="${id}"][data-field="${field}"]`)?.value || 0), 0);
      const output = $(`b[data-total="${id}"]`);
      if (output) output.textContent = total;
    }

    if (event.target.id === 'file' && event.target.files[0]) {
      await readTemplate(event.target.files[0]);
      event.target.value = '';
    }
  });

  main.onclick = safe(async (event) => {
    const button = event.target.closest('button');

    if (!button) return;

    if (button.dataset.decide) return decide(button.dataset.id, button.dataset.decide);

    switch (button.id) {
      case 'tabTake': return setTab('take');
      case 'tabSummary': return setTab('summary');
      case 'tabTerm': return setTab('term');
      case 'tload': return loadTerm();
      case 'tImport': return importDailyTerm();
      case 'tSave': return saveTerm();
      case 'tSubmit': return submitTerm();
      case 'tApprove': return reviewTerm('approve');
      case 'tReopen': return reviewTerm('reopen');
      case 'tabReq': return setTab('requests');
      case 'reqEdit': return askPermission();
      case 'allPresent':
        $$('#sheet input[type=radio][value=present]').forEach((radio) => { radio.checked = true; });
        return counts();
      case 'tpl': return downloadTemplate();
      case 'upl': return $('#file').click();
      case 'saveAtt': return saveAttendance();
      case 'load': return loadSummary();
      case 'export': return exportSummary();
      default: return undefined;
    }
  });

  setTab(new URLSearchParams(location.search).get('tab') === 'requests' ? 'requests' : 'take');
});
