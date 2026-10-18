import { boot } from './app.js';
import { get, put } from './api.js';
import { esc, $, $$, toast, grade, MAX, TERMS, years, table, pager, fmt, safe, modal, xlsx } from './utils.js';


const FIELDS = Object.keys(MAX); // ca1, ca2, ca3, exam


boot('assessments', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';

  const [settings, classResult] = await Promise.all([get('/settings'), get('/classes')]);
  const classes = classResult.data;

  const mine = isAdmin ? [] : (await get('/assignments/mine')).data;
  const teachers = isAdmin ? (await get('/teachers')).data : [];

  let browsing = false;
  let page = 1;
  let sheetRows = []; // students shown in the current score sheet


  // ---------- Helpers ----------
  const options = (list) => list.map(([value, label]) => `<option value="${value}">${esc(label)}</option>`).join('');
  const selected = (id) => $('#' + id).options[$('#' + id).selectedIndex]?.text || '';

  const choice = () => ({ year: $('#y').value, term: $('#t').value, classId: $('#c').value, subjectId: $('#s').value });

  async function subjectsFor(classId) {
    if (!isAdmin) {
      return mine.filter((a) => a.classId === classId).map((a) => ({ id: a.subjectId, name: a.subjectName }));
    }

    const level = classes.find((c) => c.id === classId).level;

    return (await get('/subjects', { level, status: 'active' })).data;
  }


  main.innerHTML = `
    <div class="bar">
      <h2>Assessments</h2>
      <span class="sp"></span>
      ${isAdmin ? '<button class="btn ghost" id="mode">Browse all records</button>' : ''}
    </div>

    <div class="filters">
      <select id="y" aria-label="Academic year">${years(settings.academicYear).map((y) => `<option${y === settings.academicYear ? ' selected' : ''}>${y}</option>`).join('')}</select>
      <select id="t" aria-label="Term">${TERMS.map((t) => `<option${t === settings.currentTerm ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <select id="c" aria-label="Class">${options([['', 'Select class'], ...classes.map((c) => [c.id, c.name])])}</select>
      <select id="s" aria-label="Subject"><option value="">Select subject</option></select>
      <select id="tc" aria-label="Teacher" hidden><option value="">All teachers</option>${options(teachers.map((t) => [t.id, t.name]))}</select>
    </div>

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
    const result = hasAny ? grade(total) : { g: '', remark: '' };

    row.querySelector('.tot').textContent = hasAny ? total : '';
    row.querySelector('.gr').textContent = result.g;
    row.querySelector('.rm').textContent = result.remark;
  }


  // ---------- Draw the page ----------
  const draw = safe(async () => {
    const pick = choice();
    const box = $('#sheet');

    // Browse mode (admin): read-only list of everything saved
    if (browsing) {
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
            ['Updated', (a) => fmt(a.updatedAt)],
          ],
          result.data,
          'No assessments match these filters.'
        ) + pager(result.total, page, 20);

      return;
    }

    if (!pick.classId || !pick.subjectId) {
      box.innerHTML = '<div class="empty">Choose a class and subject to enter scores.</div>';
      return;
    }

    const { data } = await get('/assessments/sheet', pick);

    sheetRows = data;

    if (data.length === 0) {
      box.innerHTML = '<div class="empty">This class has no active students.</div>';
      return;
    }

    box.innerHTML = `
      <div class="bar">
        <button class="btn ghost" id="tpl" data-ic="download">Download Excel template</button>
        <button class="btn ghost" id="upl" data-ic="upload">Upload filled template</button>
        <input type="file" id="file" accept=".xlsx,.xls,.csv" hidden>
      </div>

      <div class="tw sc">
        <table>
          <thead>
            <tr><th>S/N</th><th>Student</th><th>CA1 /20</th><th>CA2 /20</th><th>CA3 /20</th><th>Exam /40</th><th>Total</th><th>Grade</th><th>Remark</th></tr>
          </thead>
          <tbody>
            ${data.map((s, index) => `
              <tr data-sid="${s.studentId}" data-adm="${esc(s.admissionNo)}">
                <td>${index + 1}</td>
                <td>${esc(s.name)}<br><span class="mu small">${esc(s.admissionNo)}</span></td>
                ${FIELDS.map((f) => `<td><input type="number" min="0" max="${MAX[f]}" step="1" data-f="${f}" value="${s[f] ?? ''}"></td>`).join('')}
                <td class="tot"></td><td class="gr"></td><td class="rm"></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>

      <p><button class="btn" id="save" data-ic="save" data-busy="Saving scores...">Save scores</button>
         <span class="mu small">Leave a row blank to record nothing for that student.</span></p>`;

    $$('#sheet tbody tr').forEach(calculate);
  });


  // ---------- Excel template (download) ----------
  function downloadTemplate() {
    const X = xlsx();

    if (!X) return;

    const pick = choice();
    const className = selected('c');
    const subjectName = selected('s');

    const header = ['S/N', 'Admission No', 'Student name', 'CA1 (20)', 'CA2 (20)', 'CA3 (20)', 'Exam (40)'];
    const body = sheetRows.map((s, index) => [index + 1, s.admissionNo, s.name, s.ca1 ?? '', s.ca2 ?? '', s.ca3 ?? '', s.exam ?? '']);

    const scores = X.utils.aoa_to_sheet([header, ...body]);
    scores['!cols'] = [{ wch: 6 }, { wch: 24 }, { wch: 34 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }];

    const info = X.utils.aoa_to_sheet([
      ['Class', className],
      ['Subject', subjectName],
      ['Term', pick.term],
      ['Academic year', pick.year],
      ['How to fill', 'Enter CA1, CA2 and CA3 (0 to 20 each) and Exam (0 to 40) as whole numbers. Do not change the Admission No column or the header row.'],
    ]);

    const book = X.utils.book_new();

    X.utils.book_append_sheet(book, scores, 'Scores');
    X.utils.book_append_sheet(book, info, 'Info');
    X.writeFile(book, `Scores - ${className} - ${subjectName} - ${pick.term}.xlsx`.replace(/[\\/:*?"<>|]/g, '-'));
  }


  // ---------- Excel template (upload) ----------
  // Fills the on-screen sheet so the teacher can check it, then press Save scores.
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
        const number = Number(values[i]);

        return String(values[i]).trim() === '' || !Number.isInteger(number) || number < 0 || number > MAX[f];
      });

      if (bad.length > 0) {
        problems.push(`Row ${rowNumber} (${admission}): check ${bad.map((f) => f.toUpperCase()).join(', ')}. All four scores are needed (CA 0-20, Exam 0-40).`);
        return;
      }

      FIELDS.forEach((f, i) => { row.querySelector(`[data-f=${f}]`).value = Number(values[i]); });
      calculate(row);
      filled += 1;
    });

    if (problems.length > 0) {
      modal(
        `${filled} row(s) filled, ${problems.length} problem(s)`,
        `<div><p class="mu small">Rows with problems were skipped. Fix them in the file or type them in on screen, then press Save scores.</p>
          ${table([['Problem', (p) => esc(p)]], problems)}</div>`
      );
    } else {
      toast(`${filled} row(s) filled from the file. Check them, then press Save scores.`);
    }
  }


  // ---------- Save ----------
  async function saveScores() {
    const pick = choice();
    const records = [];
    const bad = [];

    $$('#sheet tbody tr').forEach((row) => {
      const values = {};
      let any = false;
      let invalid = false;

      for (const f of FIELDS) {
        const text = row.querySelector(`[data-f=${f}]`).value;

        if (text !== '') any = true;

        values[f] = text === '' ? NaN : Number(text);
      }

      if (!any) return;

      for (const f of FIELDS) {
        if (!Number.isInteger(values[f]) || values[f] < 0 || values[f] > MAX[f]) invalid = true;
      }

      if (invalid) bad.push(row.children[1].firstChild.textContent);
      else records.push({ studentId: row.dataset.sid, ...values });
    });

    if (bad.length > 0) {
      throw new Error(`Fix scores for: ${bad.slice(0, 3).join(', ')}${bad.length > 3 ? ` (+${bad.length - 3} more)` : ''}. All four scores are required (CA 0-20, Exam 0-40).`);
    }

    if (records.length === 0) throw new Error('Enter at least one student\'s scores.');

    const result = await put('/assessments/bulk', {
      classId: pick.classId, subjectId: pick.subjectId, year: pick.year, term: pick.term, records,
    });

    toast(`Saved: ${result.created} new, ${result.updated} updated.`);
    draw();
  }


  // ---------- Events ----------
  $('#c').onchange = safe(async () => {
    const subjects = $('#c').value ? await subjectsFor($('#c').value) : [];

    $('#s').innerHTML = options([['', 'Select subject'], ...subjects.map((s) => [s.id, s.name])]);
    page = 1;
    draw();
  });

  for (const id of ['y', 't', 's', 'tc']) {
    $('#' + id).onchange = () => { page = 1; draw(); };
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
    if (event.target.dataset.f) calculate(event.target.closest('tr'));
  };

  main.onchange = safe(async (event) => {
    if (event.target.id === 'file' && event.target.files[0]) {
      await readTemplate(event.target.files[0]);
      event.target.value = '';
    }
  });

  main.onclick = safe(async (event) => {
    const button = event.target.closest('button, [data-p]');

    if (!button) return;

    if (button.dataset.p) {
      page = Number(button.dataset.p);
      return draw();
    }

    if (button.id === 'tpl') return downloadTemplate();
    if (button.id === 'upl') return $('#file').click();
    if (button.id === 'save') return saveScores();
  });

  draw();
});
