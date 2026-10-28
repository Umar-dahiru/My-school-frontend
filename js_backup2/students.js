import { boot } from './app.js';
import { get, post, put, del } from './api.js';
import {
  esc, $, fmtD, modal, confirmBox, toast, field, select, table, pager, dl, xlsx, debounce, safe, LEVELS,
} from './utils.js';


const STATUSES = ['Active', 'Inactive', 'Graduated', 'Withdrawn'];

// Excel columns (AdmissionNo can be just the number, for example 0001)
const COLUMNS = ['AdmissionNo', 'Name', 'Gender', 'DOB', 'Class', 'GuardianName', 'GuardianPhone', 'GuardianEmail', 'AdmissionDate', 'Status'];
const REQUIRED = ['AdmissionNo', 'Gender', 'Class'];


boot('students', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';
  const filters = { q: '', classId: '', level: '', status: '', page: 1 };
  const PAGE_SIZE = 20;

  const [classResult, settings] = await Promise.all([get('/classes'), get('/settings')]);
  const classes = classResult.data;
  const prefix = settings.admissionPrefix || '';

  let rows = [];
  let nextNumber = ''; // next free admission number, filled in for new students


  // ---------- Add / edit form ----------
  function studentForm(student) {
    const isNew = !student.id;

    // New students: the prefix is fixed, only the number is typed.
    const admission = isNew
      ? `<label>Admission number
           <div class="input-group">
             <span class="prefix">${esc(prefix)}</span>
             <input name="admissionNumber" inputmode="numeric" autocomplete="off" placeholder="0001" value="${esc(nextNumber)}">
           </div>
         </label>`
      : field('Admission number', 'admissionNo', student.admissionNo);

    return (
      admission +
      field('Full name', 'name', student.name, 'text', 'placeholder="Surname and other names"') +
      select('Gender', 'gender', [['Male', 'Male'], ['Female', 'Female']], student.gender) +
      field('Date of birth', 'dob', student.dob, 'date') +
      select('Class', 'classId', classes.map((c) => [c.id, c.name]), student.classId) +
      select('Status', 'status', STATUSES.map((s) => [s, s]), student.status || 'Active') +
      field('Guardian name', 'guardianName', student.guardianName) +
      field('Guardian phone', 'guardianPhone', student.guardianPhone, 'tel') +
      field('Guardian email (for announcements)', 'guardianEmail', student.guardianEmail, 'email') +
      field('Admission date', 'admissionDate', student.admissionDate, 'date')
    );
  }

  function openForm(student) {
    modal(
      student ? 'Edit student' : 'Add student',
      studentForm(student || { admissionDate: new Date().toISOString().slice(0, 10) }),
      async (data) => {
        if (student) {
          await put('/students/' + student.id, data);
        } else {
          await post('/students', data);
        }

        toast('Student saved.');
        load();
        loadLast();
      }
    );
  }


  // ---------- Page ----------
  main.innerHTML = `
    <div class="bar">
      <h2>Students</h2>
      <span class="sp"></span>
      ${isAdmin ? '<button class="btn" id="add" data-ic="plus">Add student</button><button class="btn ghost" id="imp" data-ic="upload">Import Excel</button>' : ''}
      <button class="btn ghost" id="exp" data-ic="download">Export Excel</button>
    </div>

    ${isAdmin ? '<div class="notice" id="lastNo">Checking the last admission number...</div>' : ''}

    <div class="filters">
      <input id="q" placeholder="Search name or admission no." aria-label="Search">
      <select id="classId" aria-label="Class"><option value="">All classes</option>${classes.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
      <select id="level" aria-label="Level"><option value="">All levels</option>${LEVELS.map((l) => `<option>${l}</option>`).join('')}</select>
      <select id="status" aria-label="Status"><option value="">All statuses</option>${STATUSES.map((s) => `<option>${s}</option>`).join('')}</select>
    </div>

    <div id="t"></div>`;


  const load = safe(async () => {
    const result = await get('/students', { ...filters, limit: PAGE_SIZE });

    rows = result.data;

    $('#t').innerHTML =
      table(
        [
          ['Admission no.', (s) => esc(s.admissionNo)],
          ['Name', (s) => esc(s.name)],
          ['Gender', (s) => esc(s.gender)],
          ['Class', (s) => esc(s.className)],
          ['Guardian phone', (s) => esc(s.guardianPhone)],
          ['Status', (s) => `<span class="tag ${s.status === 'Active' ? 'ok' : 'no'}">${esc(s.status)}</span>`],
          ['Actions', (s) => `
            <button class="btn ghost sm" data-a="v" data-id="${s.id}" data-ic="eye" data-iconly>View</button>
            ${isAdmin ? `
              <button class="btn ghost sm" data-a="e" data-id="${s.id}" data-ic="edit" data-iconly>Edit</button>
              <button class="btn dn sm" data-a="d" data-id="${s.id}" data-ic="trash" data-iconly>Delete</button>` : ''}`],
        ],
        rows,
        'No students match your search or filters.'
      ) + pager(result.total, filters.page, PAGE_SIZE);
  });


  // Last admission number of this session, shown at the top (admin only)
  const loadLast = safe(async () => {
    const box = $('#lastNo');

    if (!box) return;

    const info = await get('/students/last-admission');
    const session = esc(settings.academicYear);

    nextNumber = info.nextNumber;

    box.innerHTML = info.lastAdmissionNo
      ? `Last admission number (${session}): <b>${esc(info.lastAdmissionNo)}</b> &middot; Next number: <b>${esc(info.nextNumber)}</b>`
      : `No admission numbers used yet for ${session}. Start with <b>${esc(info.nextNumber)}</b>.`;
  });


  $('#q').oninput = debounce((event) => {
    filters.q = event.target.value;
    filters.page = 1;
    load();
  });

  for (const key of ['classId', 'level', 'status']) {
    $('#' + key).onchange = (event) => {
      filters[key] = event.target.value;
      filters.page = 1;
      load();
    };
  }


  // ---------- Row buttons ----------
  main.onclick = async (event) => {
    const button = event.target.closest('button');

    if (!button) return;

    if (button.dataset.p) {
      filters.page = Number(button.dataset.p);
      return load();
    }

    const student = rows.find((s) => s.id === button.dataset.id);

    if (!student) return;

    if (button.dataset.a === 'v') {
      modal('Student details', dl({
        'Admission no.': esc(student.admissionNo),
        Name: esc(student.name),
        Gender: esc(student.gender),
        'Date of birth': fmtD(student.dob),
        Class: esc(student.className),
        Status: esc(student.status),
        Guardian: esc(student.guardianName),
        'Guardian phone': esc(student.guardianPhone),
        'Guardian email': esc(student.guardianEmail || '-'),
        Admitted: fmtD(student.admissionDate),
      }));
    }

    if (button.dataset.a === 'e') openForm(student);

    if (button.dataset.a === 'd') {
      const sure = await confirmBox(`Delete ${student.name}? Their assessment records will also be deleted.`);

      if (sure) {
        await safe(async () => {
          await del('/students/' + student.id);
          toast('Student deleted.');
          load();
          loadLast();
        })();
      }
    }
  };


  // ---------- Export ----------
  $('#exp').onclick = safe(async () => {
    const X = xlsx();

    if (!X) return;

    const { data } = await get('/students', { ...filters, page: 1, limit: 2000 });

    if (data.length === 0) return toast('Nothing to export for this filter.', true);

    const sheet = X.utils.json_to_sheet(
      data.map((s) => ({
        AdmissionNo: s.admissionNo,
        Name: s.name,
        Gender: s.gender,
        DOB: s.dob,
        Class: s.className,
        GuardianName: s.guardianName,
        GuardianPhone: s.guardianPhone,
        GuardianEmail: s.guardianEmail,
        AdmissionDate: s.admissionDate,
        Status: s.status,
      })),
      { header: COLUMNS }
    );

    const book = X.utils.book_new();

    X.utils.book_append_sheet(book, sheet, 'Students');
    X.writeFile(book, 'students.xlsx');
    toast(`Exported ${data.length} students.`);
  });


  if (!isAdmin) return load();


  // ---------- Add and import ----------
  $('#add').onclick = () => openForm();

  if (new URLSearchParams(location.search).get('add')) openForm();


  // Big pop-up with the result of an Excel import: rows in file, saved, failed.
  function showImportResult(result, sent) {
    const failed = result.rejected.length;

    const details = failed === 0
      ? '<p style="text-align:center;color:var(--ok);font-weight:700;font-size:16px">All students were saved successfully.</p>'
      : `<h4 style="margin:16px 0 8px">Why they failed</h4>
         <div class="result-list">
           ${table(
             [
               ['Row', (x) => x.row],
               ['Admission no.', (x) => esc(x.admissionNo)],
               ['Problem', (x) => esc(x.errors.join('; '))],
             ],
             result.rejected
           )}
         </div>
         <p><button type="button" class="btn ghost" id="dlFailed" data-ic="download">Download failed rows</button></p>`;

    const dialog = modal(
      'Import result',
      `<div>
        <div class="result-stats">
          <div class="stat-box"><b>${sent.length}</b><span>Rows in file</span></div>
          <div class="stat-box ok"><b>${result.imported}</b><span>Saved</span></div>
          <div class="stat-box bad"><b>${failed}</b><span>Failed</span></div>
        </div>
        ${details}
      </div>`
    );

    // The failed rows come back in the same layout as the import file,
    // with a Problem column, so they can be fixed and uploaded again.
    $('#dlFailed', dialog.el)?.addEventListener('click', () => {
      const X = xlsx();

      if (!X) return;

      const data = result.rejected.map((item) => {
        const row = sent[item.row - 2] || {};

        return {
          AdmissionNo: row.admissionNo,
          Name: row.name,
          Gender: row.gender,
          DOB: row.dob,
          Class: row.className,
          GuardianName: row.guardianName,
          GuardianPhone: row.guardianPhone,
          GuardianEmail: row.guardianEmail,
          AdmissionDate: row.admissionDate,
          Status: row.status,
          Problem: item.errors.join('; '),
        };
      });

      const book = X.utils.book_new();

      X.utils.book_append_sheet(book, X.utils.json_to_sheet(data, { header: [...COLUMNS, 'Problem'] }), 'Failed rows');
      X.writeFile(book, 'failed-rows.xlsx');
    });
  }


  $('#imp').onclick = () => {
    let payload = [];

    const dialog = modal(
      'Import students from Excel',
      `<div>
        <p class="mu small">Columns: ${COLUMNS.join(', ')}. Required: Name, ${REQUIRED.join(', ')}.
           AdmissionNo can be the number only (0001); the school prefix "${esc(prefix)}" is added for you.
           Class must match an existing class name (for example JSS 1A).</p>
        <button type="button" class="btn ghost sm" id="tpl">Download template</button>
        <input type="file" id="fl" accept=".xlsx,.xls,.csv">
      </div>
      <div id="pv"></div>`,
      async () => {
        if (payload.length === 0) throw new Error('Choose a file with at least one row first.');

        const sent = payload;
        const result = await post('/students/import', { rows: sent });

        payload = [];
        load();
        loadLast();
        showImportResult(result, sent);
      },
      { ok: 'Import' }
    );

    $('#tpl', dialog.el).onclick = () => {
      const X = xlsx();

      if (!X) return;

      const book = X.utils.book_new();

      X.utils.book_append_sheet(book, X.utils.aoa_to_sheet([
        COLUMNS,
        ['0001', 'Aisha Musa Bello', 'Female', '2015-04-12', 'Primary 3A', 'Musa Bello', '08031234567', 'parent@example.com', '2026-09-08', 'Active'],
      ]), 'Students');

      X.writeFile(book, 'student_template.xlsx');
    };

    $('#fl', dialog.el).onchange = async (event) => {
      const X = xlsx();
      const file = event.target.files[0];

      if (!X || !file) return;

      try {
        const book = X.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
        const sheetRows = X.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { defval: '' });

        if (sheetRows.length === 0) throw new Error('The file has no rows.');

        const headers = Object.keys(sheetRows[0]);
        const missing = REQUIRED.filter((name) => !headers.includes(name));

        if (!headers.includes('Name') && !headers.includes('FirstName')) missing.unshift('Name');
        if (missing.length) throw new Error('Missing required column(s): ' + missing.join(', '));

        const text = (value) => String(value ?? '').trim();
        const date = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : text(value));

        payload = sheetRows.map((row) => {
          // Older files with FirstName / LastName columns still work.
          const name = text(row.Name) || [row.FirstName, row.MiddleName, row.LastName].map(text).filter(Boolean).join(' ');
          const gender = text(row.Gender);

          return {
            admissionNo: text(row.AdmissionNo),
            name,
            gender: /^m/i.test(gender) ? 'Male' : /^f/i.test(gender) ? 'Female' : gender,
            dob: date(row.DOB),
            className: text(row.Class),
            guardianName: text(row.GuardianName),
            guardianPhone: text(row.GuardianPhone),
            guardianEmail: text(row.GuardianEmail),
            admissionDate: date(row.AdmissionDate),
            status: text(row.Status) || 'Active',
          };
        });

        $('#pv', dialog.el).innerHTML =
          `<p><b>${payload.length}</b> row(s) ready. Preview of the first 10:</p>` +
          table(
            [['Admission no.', (s) => esc(s.admissionNo)], ['Name', (s) => esc(s.name)], ['Class', (s) => esc(s.className)]],
            payload.slice(0, 10)
          ) +
          '<p class="mu small">Press Import to send them to the server. Invalid rows are rejected with reasons.</p>';
      } catch (error) {
        payload = [];
        $('#pv', dialog.el).innerHTML = `<p class="err">${esc(error.message)}</p>`;
      }
    };
  };

  loadLast();
  load();
});
