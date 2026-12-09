import { boot } from './app.js';
import { get, post, put, del } from './api.js';
import {
  esc, $, fmtD, modal, confirmBox, toast, field, select, table, pager, dl, xlsx, debounce, safe, LEVELS,
} from './utils.js';


const STATUSES = ['Active', 'Inactive', 'Graduated', 'Withdrawn'];

// Excel columns (AdmissionNo can be just the number, for example 0001)
const COLUMNS = ['AdmissionNo', 'Name', 'Gender', 'DOB', 'Class', 'ElectiveSubjectCode', 'GuardianName', 'GuardianPhone', 'GuardianEmail', 'AdmissionDate', 'Status'];
const REQUIRED = ['AdmissionNo', 'Gender', 'Class'];


boot('students', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';
  const filters = { q: '', classId: '', level: '', status: '', page: 1 };
  const PAGE_SIZE = 20;

  const [classResult, settings] = await Promise.all([get('/classes'), get('/settings')]);
  const classes = classResult.data;
  const sectionPrefixes = settings.admissionSectionPrefixes || {};

  let rows = [];
  let nextNumber = ''; // next free admission number, filled in for new students


  // ---------- Add / edit form ----------
  function studentForm(student, electives = []) {
    const isNew = !student.id;

    // New students: the prefix is fixed, only the number is typed.
    const admission = isNew
      ? `<label>Admission number
           <div class="input-group">
             <span class="prefix" id="admissionPrefixDisplay"></span>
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
      `<label>Elective subject<select name="electiveSubjectId" id="electiveSubjectId" ${electives.length ? 'required' : ''}><option value="">${electives.length ? 'Select exactly one elective' : 'No elective subjects for this class'}</option>${electives.map((subject) => `<option value="${subject.id}"${student.electiveSubjectId === subject.id ? ' selected' : ''}>${esc(subject.name)}</option>`).join('')}</select><small class="mu">General subjects are assigned automatically.</small></label>` +
      select('Status', 'status', STATUSES.map((s) => [s, s]), student.status || 'Active') +
      field('Guardian name', 'guardianName', student.guardianName) +
      field('Guardian phone', 'guardianPhone', student.guardianPhone, 'tel') +
      field('Guardian email (for announcements)', 'guardianEmail', student.guardianEmail, 'email') +
      field('Admission date', 'admissionDate', student.admissionDate, 'date')
    );
  }

  async function openForm(student) {
    const initial = student || { admissionDate: new Date().toISOString().slice(0, 10), classId: classes[0]?.id || '' };
    const loadElectives = async (classId) => classId ? (await get(`/classes/${classId}/subjects`)).electives : [];
    const electives = await loadElectives(initial.classId);
    const mo = modal(
      student ? 'Edit student' : 'Add student',
      studentForm(initial, electives),
      async (data) => {
        data.electiveSubjectId = data.electiveSubjectId || null;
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
    const classSelect = mo.el.querySelector('[name="classId"]');
    const updateAdmissionPreview = async () => {
      if (student) return;
      const selectedClass = classes.find((item) => item.id === classSelect?.value);
      const prefix = sectionPrefixes[selectedClass?.level] ?? settings.admissionPrefix ?? '';
      const prefixDisplay = mo.el.querySelector('#admissionPrefixDisplay');
      if (prefixDisplay) prefixDisplay.textContent = prefix;
      if (!classSelect?.value) return;
      try {
        const info = await get('/students/last-admission', { classId: classSelect.value });
        const numberInput = mo.el.querySelector('[name="admissionNumber"]');
        if (numberInput) numberInput.value = info.nextNumber;
      } catch (error) { toast(error.message, true); }
    };
    classSelect?.addEventListener('change', async () => {
      await updateAdmissionPreview();
      const selectEl = mo.el.querySelector('#electiveSubjectId');
      if (!selectEl) return;
      selectEl.innerHTML = '<option value="">Loading elective subjects...</option>';
      try {
        const options = await loadElectives(classSelect.value);
        selectEl.required = options.length > 0;
        selectEl.innerHTML = `<option value="">${options.length ? 'Select exactly one elective' : 'No elective subjects for this class'}</option>` + options.map((subject) => `<option value="${subject.id}">${esc(subject.name)}</option>`).join('');
      } catch (error) { selectEl.innerHTML = '<option value="">Could not load elective subjects</option>'; toast(error.message, true); }
    });
    await updateAdmissionPreview();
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
            <button class="btn ghost sm" data-a="v" data-id="${s.id}" data-ic="eye" data-iconly aria-label="View ${esc(s.name)}">View</button>
            ${isAdmin ? `
              <button class="btn ghost sm" data-a="e" data-id="${s.id}" data-ic="edit" data-iconly aria-label="Edit ${esc(s.name)}">Edit</button>
              <button class="btn dn sm" data-a="d" data-id="${s.id}" data-ic="trash" data-iconly aria-label="Delete ${esc(s.name)}">Delete</button>` : ''}`],
        ],
        rows,
        'No students match your search or filters.'
      ) + pager(result.total, filters.page, PAGE_SIZE);
  });


  // Last admission number of this session, shown at the top (admin only)
  const loadLast = safe(async () => {
    const box = $('#lastNo');

    if (!box) return;

    const selectedClassId = $('#classId')?.value || classes[0]?.id;
    const info = await get('/students/last-admission', selectedClassId ? { classId: selectedClassId } : {});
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
      if (key === 'classId') loadLast();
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
        'Elective subject': esc(student.electiveSubjectName || '-'),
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
           AdmissionNo can be the number only (0001); the prefix configured for the selected class section is added automatically.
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

        // Headings are matched ignoring capitals, spaces and symbols,
        // so "Admission No", "admission_no" and "AdmissionNo" all work.
        const norm = (value) => String(value).toLowerCase().replace(/[^a-z0-9]/g, '');

        const ALIASES = {
          AdmissionNo: ['admissionno', 'admissionnumber', 'admno', 'admissionnum', 'regno'],
          Name: ['name', 'fullname', 'studentname', 'student'],
          Gender: ['gender', 'sex'],
          DOB: ['dob', 'dateofbirth', 'birthdate'],
          Class: ['class', 'classname'],
          ElectiveSubjectCode: ['electivesubjectcode', 'electivecode'],
          GuardianName: ['guardianname', 'parentname', 'guardian', 'parent'],
          GuardianPhone: ['guardianphone', 'parentphone', 'guardiannumber', 'phone', 'phonenumber'],
          GuardianEmail: ['guardianemail', 'parentemail', 'email'],
          AdmissionDate: ['admissiondate', 'dateadmitted', 'dateofadmission'],
          Status: ['status'],
          FirstName: ['firstname'],
          MiddleName: ['middlename'],
          LastName: ['lastname', 'surname'],
        };

        const headers = Object.keys(sheetRows[0]);
        const headerFor = {};

        Object.entries(ALIASES).forEach(([key, names]) => {
          headerFor[key] = headers.find((header) => names.includes(norm(header)));
        });

        const missing = REQUIRED.filter((name) => !headerFor[name]);

        if (!headerFor.Name && !headerFor.FirstName) missing.unshift('Name');
        if (missing.length) {
          throw new Error(`Missing required column(s): ${missing.join(', ')}. Your file has: ${headers.join(', ')}.`);
        }

        const cellOf = (row, key) => (headerFor[key] ? row[headerFor[key]] : '');
        const text = (value) => String(value ?? '').trim();
        // Dates are sent as YYYY-MM-DD. Accepts real Excel dates, Excel date numbers,
        // 2026-09-08, 2026/09/08, 08/09/2026 (day first), 8-Sep-2026 and 8 September 2026.
        const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
        const pad2 = (n) => String(n).padStart(2, '0');

        const build = (year, month, day) => {
          const check = new Date(Date.UTC(year, month - 1, day));
          const valid = check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;

          return valid ? `${year}-${pad2(month)}-${pad2(day)}` : null;
        };

        const fullYear = (value) => {
          if (value >= 100) return value;

          return value > (new Date().getFullYear() % 100) + 1 ? 1900 + value : 2000 + value;
        };

        const date = (value) => {
          if (value instanceof Date) {
            // Noon avoids the one-day shift Excel dates can have in our time zone.
            const noon = new Date(value.getTime() + 12 * 3600 * 1000);

            return `${noon.getFullYear()}-${pad2(noon.getMonth() + 1)}-${pad2(noon.getDate())}`;
          }

          const raw = text(value);

          if (raw === '') return '';

          if (/^\d{5}(\.\d+)?$/.test(raw)) {
            const days = Math.floor(Number(raw));
            const fromSerial = new Date(Date.UTC(1899, 11, 30) + days * 86400000);

            return build(fromSerial.getUTCFullYear(), fromSerial.getUTCMonth() + 1, fromSerial.getUTCDate()) || raw;
          }

          let match = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);

          if (match) return build(+match[1], +match[2], +match[3]) || raw;

          match = raw.match(/^(\d{1,2})[-/.\s](\d{1,2})[-/.\s](\d{2,4})$/);

          if (match) return build(fullYear(+match[3]), +match[2], +match[1]) || raw;

          match = raw.match(/^(\d{1,2})(?:st|nd|rd|th)?[-/.,\s]+([A-Za-z]{3,9})[-/.,\s]+(\d{2,4})$/);

          if (match) {
            const month = MONTHS.indexOf(match[2].slice(0, 3).toLowerCase()) + 1;

            return (month && build(fullYear(+match[3]), month, +match[1])) || raw;
          }

          return raw; // unreadable: the server rejects this row and says why
        };

        // Admission numbers: remove stray spaces. Excel drops the zeros of 0001 (it stores 1),
        // so a number made only of digits is padded back to 4 digits.
        const dateInNumber = [];

        const admissionOf = (value, rowNumber) => {
          if (value instanceof Date) {
            dateInNumber.push(rowNumber);
            return '';
          }

          let number = text(value).replace(/\s+/g, '');

          if (/^\d+$/.test(number) && number.length < 4) number = number.padStart(4, '0');

          return number;
        };

        payload = sheetRows.map((row, index) => {
          // Older files with FirstName / LastName columns still work.
          const name = text(cellOf(row, 'Name'))
            || ['FirstName', 'MiddleName', 'LastName'].map((key) => text(cellOf(row, key))).filter(Boolean).join(' ');
          const gender = text(cellOf(row, 'Gender'));

          return {
            admissionNo: admissionOf(cellOf(row, 'AdmissionNo'), index + 2),
            name,
            gender: /^m/i.test(gender) ? 'Male' : /^f/i.test(gender) ? 'Female' : gender,
            dob: date(cellOf(row, 'DOB')),
            className: text(cellOf(row, 'Class')),
            electiveSubjectCode: text(cellOf(row, 'ElectiveSubjectCode')),
            guardianName: text(cellOf(row, 'GuardianName')),
            guardianPhone: text(cellOf(row, 'GuardianPhone')),
            guardianEmail: text(cellOf(row, 'GuardianEmail')),
            admissionDate: date(cellOf(row, 'AdmissionDate')),
            status: text(cellOf(row, 'Status')) || 'Active',
          };
        });

        if (dateInNumber.length > 0) {
          payload = [];
          throw new Error(
            `Excel changed the admission number into a date in row(s) ${dateInNumber.slice(0, 5).join(', ')}. ` +
            'Select the AdmissionNo column, format it as Text, type the numbers again and save.'
          );
        }

        $('#pv', dialog.el).innerHTML =
          `<p><b>${payload.length}</b> row(s) ready. Preview of the first 10:</p>` +
          table(
            [['Will be saved as', (s) => {
              if (s.admissionNo.includes('/')) return esc(s.admissionNo);
              const classInfo = classes.find((item) => item.name.toLowerCase() === s.className.toLowerCase());
              return esc((sectionPrefixes[classInfo?.level] ?? settings.admissionPrefix ?? '') + s.admissionNo);
            }], ['Name', (s) => esc(s.name)], ['Class', (s) => esc(s.className)]],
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
