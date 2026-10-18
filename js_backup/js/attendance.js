import { boot } from './app.js';
import { get, put } from './api.js';
import { esc, $, $$, toast, safe, table, xlsx, modal } from './utils.js';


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


boot('attendance', ['admin', 'teacher'], async (main) => {
  const classes = (await get('/attendance/classes')).data;
  let tab = 'take';
  let rows = []; // students in the sheet on screen

  const classOptions = (selectedId = '') =>
    '<option value="">Select class</option>' +
    classes.map((c) => `<option value="${c.id}"${c.id === selectedId ? ' selected' : ''}>${esc(c.name)}</option>`).join('');

  const selectedText = (id) => $('#' + id).options[$('#' + id).selectedIndex]?.text || '';

  main.innerHTML = `
    <div class="bar"><h2>Attendance</h2></div>
    <div class="tabs">
      <button class="btn ghost on" id="tabTake">Take attendance</button>
      <button class="btn ghost" id="tabSummary">Summary</button>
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

    rows = (await get('/attendance/sheet', { classId, date })).data;

    if (rows.length === 0) {
      $('#sheet').innerHTML = '<div class="empty">This class has no active students.</div>';
      return;
    }

    $('#sheet').innerHTML = `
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

      <p><button class="btn" id="saveAtt" data-ic="save" data-busy="Saving attendance...">Save attendance</button></p>`;

    counts();
  });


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
  // Events
  // =============================================================
  function setTab(name) {
    tab = name;
    $('#tabTake').classList.toggle('on', tab === 'take');
    $('#tabSummary').classList.toggle('on', tab === 'summary');

    if (tab === 'take') showTake();
    else showSummary();
  }

  main.onchange = safe(async (event) => {
    if (event.target.matches('#sheet input[type=radio]')) counts();

    if (event.target.id === 'file' && event.target.files[0]) {
      await readTemplate(event.target.files[0]);
      event.target.value = '';
    }
  });

  main.onclick = safe(async (event) => {
    const button = event.target.closest('button');

    if (!button) return;

    switch (button.id) {
      case 'tabTake': return setTab('take');
      case 'tabSummary': return setTab('summary');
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

  setTab('take');
});
