import { boot } from './app.js';
import { get, put, apiBlob } from './api.js';
import { esc, $, $$, toast, TERMS, years, safe, table } from './utils.js';
import { saveBlob } from './workflow.js';
import { setupReportSettings } from './reportsettings.js';


boot('reports', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';
  const [settings, classes] = await Promise.all([get('/settings'), get('/classes')]);

  // The last PDF we fetched, so Print and Download do not ask the server again.
  let current = { key: '', url: '', name: '' };

  main.innerHTML = `
    <div class="bar"><h2>Results</h2></div>

    <div class="filters">
      <select id="y" aria-label="Academic year">
        ${years(settings.academicYear).map((y) => `<option${y === settings.academicYear ? ' selected' : ''}>${y}</option>`).join('')}
      </select>
      <select id="t" aria-label="Term">
        ${TERMS.map((t) => `<option${t === settings.currentTerm ? ' selected' : ''}>${t}</option>`).join('')}
      </select>
      <select id="c" aria-label="Class">
        <option value="">Select class</option>
        ${classes.data.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}
      </select>
      <select id="s" aria-label="Student"><option value="">Whole class</option></select>
    </div>

    ${isAdmin ? '<div id="rs"></div>' : ''}
    <div id="developmentEntry"></div>

    <div class="bar">
      <button class="btn" id="pv" data-ic="eye" data-busy="Preparing...">Preview</button>
      <button class="btn ghost" id="pr" data-ic="printer" data-busy="Preparing...">Print</button>
      <button class="btn ghost" id="dl" data-ic="download" data-busy="Preparing PDF...">Download PDF</button>
      <button class="btn ghost" id="rv" data-ic="alert" data-busy="Checking...">Check missing scores</button>
      <button class="btn ghost" id="zip" data-ic="download" data-busy="Building ZIP...">Download class ZIP</button>\n      <button class="btn ghost" id="cb" data-ic="chart" data-busy="Loading cumulative results...">Cumulative Broadsheet</button>
      ${isAdmin ? '<button class="btn ghost" id="zipAll" data-ic="download" data-busy="Building ZIP (this can take a minute)...">ZIP for all classes</button>' : ''}
    </div>
    <p class="mu small" style="margin-top:-4px">A ZIP holds one PDF per student. When approval is on in Settings, only approved results are printed.</p>

    <div id="rev"></div>
    <div id="cbBox"></div>
    <div id="pdfbox"></div>`;


  const optionText = (id) => {
    const el = $('#' + id);

    return el.options[el.selectedIndex]?.text || '';
  };


  // Work out which PDF the person is asking for.
  function target() {
    const classId = $('#c').value;
    const studentId = $('#s').value;

    if (!classId) {
      toast('Select a class first.', true);
      return null;
    }

    const params = { year: $('#y').value, term: $('#t').value, ...(studentId ? { classId } : {}) };
    const label = studentId ? optionText('s') : optionText('c');
    $('#dl').textContent = studentId ? 'Download this student' : 'Download whole class';

    return {
      path: studentId ? `/reports/student/${studentId}/pdf` : `/reports/class/${classId}/pdf`,
      params,
      name: `${label} - ${params.term} ${params.year}`.replace(/[\\/:*?"<>|]/g, '-') + '.pdf',
    };
  }

  // Get the PDF from the server (or reuse the one we already have).
  async function loadPdf() {
    const wanted = target();

    if (!wanted) return null;

    const key = wanted.path + JSON.stringify(wanted.params);

    if (current.key !== key) {
      $('#pdfbox').innerHTML = '<div class="empty">Generating PDF...</div>';

      const blob = await apiBlob(wanted.path, wanted.params);

      if (current.url) URL.revokeObjectURL(current.url);

      current = { key, url: URL.createObjectURL(blob), name: wanted.name };
    }

    return current;
  }



  // Affective and psychomotor ratings are entered by class and academic period.
  // The selected class determines the section-specific traits and rating scale.
  async function loadDevelopmentEntry() {
    const box = $('#developmentEntry');
    const classId = $('#c').value;
    if (!classId) {
      box.innerHTML = '';
      return;
    }

    const year = $('#y').value;
    const term = $('#t').value;
    box.innerHTML = '<div class="empty">Loading development assessment...</div>';

    const [development, studentResult] = await Promise.all([
      get(`/reports/class/${classId}/development`, { year, term }),
      get(`/reports/class/${classId}/students`, { year }),
    ]);
    const students = studentResult.data || [];
    if (!students.length) {
      box.innerHTML = '<div class="empty">No students are available for this class.</div>';
      return;
    }

    const saved = new Map((development.records || []).map((row) => [row.studentId, row]));
    const ratingOptions = development.settings.ratingScale
      .slice().sort((a, b) => b.score - a.score)
      .map((item) => `<option value="${item.score}">${esc(item.label)} (${item.score})</option>`).join('');

    const traitControls = (student, group, traits, values) => traits.map((trait) => {
      const selected = values?.[trait.id] == null ? '' : String(values[trait.id]);
      return `
        <label class="eval-rating">
          <span>${esc(trait.label)}</span>
          <select data-dev-student="${student.id}" data-dev-group="${group}" data-dev-trait="${trait.id}">
            <option value="">Not assessed</option>
            ${ratingOptions.replace(`value="${selected}"`, `value="${selected}" selected`)}
          </select>
        </label>`;
    }).join('');

    const cards = students.map((student) => {
      const row = saved.get(student.id);
      const ratings = row?.ratings || {};
      const affective = traitControls(student, 'affective', development.settings.affectiveTraits, ratings.affective);
      const psychomotor = traitControls(student, 'psychomotor', development.settings.psychomotorTraits, ratings.psychomotor);
      return `
        <details class="rs-layout-level" style="margin:8px 0">
          <summary><b>${esc(student.name)}</b> <span class="mu small">${esc(student.admissionNo || '')}</span></summary>
          <div class="eval-columns">
            <div><h4>Affective / Behavioural</h4><div class="eval-grid">${affective || '<p class="mu small">No affective traits configured.</p>'}</div></div>
            <div><h4>Psychomotor / Practical</h4><div class="eval-grid">${psychomotor || '<p class="mu small">No psychomotor traits configured.</p>'}</div></div>
          </div>
          <label>Teacher development comment
            <textarea rows="2" maxlength="500" data-dev-comment="${student.id}" placeholder="Optional comment on the student's development">${esc(row?.teacherComment || '')}</textarea>
          </label>
        </details>`;
    }).join('');

    const scaleText = development.settings.ratingScale
      .slice().sort((a, b) => b.score - a.score)
      .map((item) => `${item.score} = ${item.label}`).join(' · ');

    box.innerHTML = `
      <section class="panel eval-panel">
        <div class="eval-heading">
          <div><h3>Development Assessment</h3><p class="mu small">${esc(development.class.name)} · ${esc(term)} · ${esc(year)}</p></div>
          <span class="mu small">${esc(development.class.level)}</span>
        </div>
        <p class="mu small eval-scale">Rating scale: ${esc(scaleText)}</p>
        <p class="mu small">Open a student's record to enter affective and psychomotor ratings. Only configured traits are displayed.</p>
        ${cards}
        <button type="button" class="btn" id="devSave" data-busy="Saving assessments...">Save development assessments</button>
      </section>`;

    $('#devSave').onclick = safe(async () => {
      const records = students.map((student) => {
        const ratings = { affective: {}, psychomotor: {} };
        $$('[data-dev-student="' + student.id + '"]', box).forEach((input) => {
          ratings[input.dataset.devGroup][input.dataset.devTrait] = input.value === '' ? null : Number(input.value);
        });
        return {
          studentId: student.id,
          ratings,
          teacherComment: $('[data-dev-comment="' + student.id + '"]', box)?.value.trim() || '',
        };
      });
      const result = await put(`/reports/class/${classId}/development`, { year, term, records });
      current.key = '';
      if (current.url) URL.revokeObjectURL(current.url);
      current = { key: '', url: '', name: '' };
      $('#pdfbox').innerHTML = '';
      toast(`Saved development assessments for ${result.saved} students.`);
    });
  }


  // Fill the student list for the chosen class and session.
  // It includes students who have since moved up, so old report cards still work.
  const loadStudents = safe(async () => {
    $('#s').innerHTML = '<option value="">Whole class</option>';

    if (!$('#c').value) {
      await loadDevelopmentEntry();
      return;
    }

    const { data } = await get(`/reports/class/${$('#c').value}/students`, { year: $('#y').value });

    $('#s').innerHTML += data
      .map((s) => `<option value="${s.id}">${esc(s.name)}</option>`)
      .join('');
    await loadDevelopmentEntry();
  });

  $('#c').onchange = loadStudents;
  $('#y').onchange = loadStudents;
  $('#t').onchange = safe(loadDevelopmentEntry);

  // Administrators also set the report card header, dates, fees and signatures here.
  if (isAdmin) {
    const reloadSettings = setupReportSettings($('#rs'), () => ({ year: $('#y').value, term: $('#t').value }));

    $('#y').addEventListener('change', reloadSettings);
    $('#t').addEventListener('change', reloadSettings);
  }


  $('#pv').onclick = safe(async () => {
    const pdf = await loadPdf();

    if (!pdf) return;

    if (previewObserver) previewObserver.disconnect();
    $('#pdfbox').innerHTML = `
      <iframe class="pdf-frame" src="${pdf.url}" title="Report card preview"></iframe>
      <p class="mu small">Preview blank on your phone? <a href="${pdf.url}" target="_blank" rel="noopener">Open the PDF</a> or use Download.</p>`;
  });


  $('#pr').onclick = safe(async () => {
    const pdf = await loadPdf();

    if (!pdf) return;

    // Print from a hidden frame so the page itself is left alone.
    document.getElementById('printframe')?.remove();

    const frame = document.createElement('iframe');

    frame.id = 'printframe';
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    frame.src = pdf.url;

    frame.onload = () => {
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch {
        window.open(pdf.url, '_blank');
      }
    };

    document.body.append(frame);
  });


  $('#dl').onclick = safe(async () => {
    const pdf = await loadPdf();

    if (!pdf) return;

    const link = document.createElement('a');

    link.href = pdf.url;
    link.download = pdf.name;
    document.body.append(link);
    link.click();
    link.remove();
  });


  // Cumulative broadsheet: First + Second + Third Term for the whole class.
  $('#cb').onclick = safe(async () => {
    const classId = $('#c').value;
    if (!classId) return toast('Select a class first.', true);

    $('#cbBox').innerHTML = '<div class="empty">Loading cumulative broadsheet...</div>';
    const report = await get(`/reports/class/${classId}/cumulative`, { year: $('#y').value });
    const terms = report.terms;
    const subjectHeaders = report.subjects.map((subject) => `<th colspan="4">${esc(subject.name)}</th>`).join('');
    const subHeaders = report.subjects.map(() => '<th>T1</th><th>T2</th><th>T3</th><th>Avg</th>').join('');
    const rows = report.students.map((student, index) => {
      const scores = student.subjects.map((subject) => {
        const cells = terms.map((term) => subject.terms[term] === null ? '—' : Number(subject.terms[term]).toFixed(0));
        cells.push(subject.average === null ? '—' : subject.average.toFixed(2));
        return cells.map((value) => `<td>${value}</td>`).join('');
      }).join('');
      return `<tr><td>${index + 1}</td><td>${esc(student.student.admissionNo || '')}</td><td>${esc(student.student.name)}</td>${scores}<td>${student.grandTotal === null ? '—' : student.grandTotal.toFixed(0)}</td><td>${student.annualAverage === null ? '—' : student.annualAverage.toFixed(2)}</td><td>${esc(student.grade || 'Pending')}</td><td>${student.position ? student.position + ' / ' + student.of : '—'}</td><td>${student.complete ? 'Complete' : student.missingCount + ' missing'}</td></tr>`;
    }).join('');

    $('#cbBox').innerHTML = `
      <section class="panel" style="margin:14px 0">
        <div class="bar" style="justify-content:space-between">
          <div><h3>Cumulative Broadsheet — ${esc(report.class.name)}</h3>
          <p class="mu small">${esc(report.year)} · T1 + T2 + T3 · ${report.summary.complete} complete / ${report.summary.students} students</p></div>
          <div class="bar"><button class="btn ghost sm" id="cbCsv">Download CSV</button><button class="btn ghost sm" id="cbPrint">Print</button></div>
        </div>
        <p class="mu small">Each subject shows T1, T2, T3 and the three-term average. Annual totals, averages, grades and positions are calculated only when every subject has all three term results. Missing or unapproved scores appear as dashes, never as zero.</p>
        <div style="overflow:auto;max-width:100%">
          <table style="min-width:1100px;width:100%;border-collapse:collapse">
            <thead><tr><th rowspan="2">#</th><th rowspan="2">Admission No.</th><th rowspan="2">Student</th>${subjectHeaders}<th colspan="5">Annual Summary</th></tr>
            <tr>${subHeaders}<th>Total</th><th>Average</th><th>Grade</th><th>Position</th><th>Status</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="8">No students found.</td></tr>'}</tbody>
          </table>
        </div>
      </section>`;

    $('#cbCsv').onclick = () => {
      const quote = (value) => { const text = String(value ?? ''); const safe = /^[\\u0000-\\u0020]*[=+\\-@]/.test(text) ? "'" + text : text; return '"' + safe.replace(/"/g, '""') + '"'; };
      const columns = ['#', 'Admission No.', 'Student'];
      report.subjects.forEach((subject) => columns.push(subject.name + ' T1', subject.name + ' T2', subject.name + ' T3', subject.name + ' Average'));
      columns.push('Annual Total', 'Annual Average', 'Grade', 'Position', 'Status');

      // Keep ranked students in class-position order; tied positions stay together.
      // Students without a complete annual result are listed afterwards.
      const exportStudents = [...report.students].sort((a, b) => {
        const aRanked = Number.isInteger(a.position) && a.position > 0;
        const bRanked = Number.isInteger(b.position) && b.position > 0;
        if (aRanked && bRanked) return a.position - b.position || String(a.student.name || '').localeCompare(String(b.student.name || ''));
        if (aRanked) return -1;
        if (bRanked) return 1;
        return String(a.student.name || '').localeCompare(String(b.student.name || ''));
      });

      const lines = [columns.map(quote).join(',')];
      exportStudents.forEach((student, index) => {
        const values = [index + 1, student.student.admissionNo, student.student.name];
        student.subjects.forEach((subject) => {
          terms.forEach((term) => values.push(subject.terms[term] ?? ''));
          values.push(subject.average ?? '');
        });
        values.push(student.grandTotal ?? '', student.annualAverage ?? '', student.grade || '',
          student.position ? student.position + ' / ' + student.of : '', student.complete ? 'Complete' : student.missingCount + ' missing');
        lines.push(values.map(quote).join(','));
      });

      // Real BOM + CRLF separators: Excel recognises UTF-8 and each student gets a row.
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = ('Cumulative Broadsheet - ' + report.class.name + ' - ' + report.year + '.csv').replace(/[\\/:*?"<>|]/g, '-');
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    };

    $('#cbPrint').onclick = () => {
      const content = $('#cbBox').querySelector('section').innerHTML;
      const win = window.open('', '_blank');
      if (!win) return toast('Allow pop-ups to print the broadsheet.', true);
      win.document.write(`<!doctype html><html><head><title>Cumulative Broadsheet</title><style>body{font:10px Arial;padding:12px}h3{margin:0 0 5px}p{margin:4px 0 10px}table{border-collapse:collapse;width:100%;font-size:8px}th,td{border:1px solid #777;padding:3px;text-align:center}th{background:#eee}.bar button{display:none}</style></head><body>${content}</body></html>`);
      win.document.close(); win.focus(); win.print();
    };
  });

  // ZIP of report cards: one PDF per student
  $('#zip').onclick = safe(async () => {
    const classId = $('#c').value;

    if (!classId) return toast('Select a class first.', true);

    const blob = await apiBlob(`/reports/class/${classId}/zip`, { year: $('#y').value, term: $('#t').value });

    saveBlob(blob, `Report cards - ${optionText('c')} - ${$('#t').value} - ${$('#y').value}.zip`);
    toast('ZIP downloaded.');
  });

  if (isAdmin) {
    $('#zipAll').onclick = safe(async () => {
      const blob = await apiBlob('/reports/school/zip', { year: $('#y').value, term: $('#t').value });

      saveBlob(blob, `Report cards - all classes - ${$('#t').value} - ${$('#y').value}.zip`);
      toast('ZIP downloaded.');
    });
  }


  // Missing-score review (uses the JSON report, not the PDF).
  $('#rv').onclick = safe(async () => {
    const classId = $('#c').value;
    const studentId = $('#s').value;

    if (!classId) return toast('Select a class first.', true);

    const params = { year: $('#y').value, term: $('#t').value, ...(studentId ? { classId } : {}) };
    const report = studentId
      ? await get(`/reports/student/${studentId}`, params)
      : await get(`/reports/class/${classId}`, params);

    const rows = (studentId ? [report] : report.students).filter((row) => row.missing.length > 0);

    $('#rev').innerHTML = `
      <div class="panel" style="margin-bottom:14px">
        <h3>Missing data review</h3>
        ${rows.length === 0
          ? '<p>All records are complete. Missing scores are never counted as zero.</p>'
          : table(
              [
                ['Student', (row) => esc(row.student.name)],
                ['Missing subjects', (row) => esc(row.missing.join(', '))],
              ],
              rows
            )}
      </div>`;
  });
});
