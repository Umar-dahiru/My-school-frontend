import { boot } from './app.js';
import { get, put, apiBlob } from './api.js';
import { esc, $, toast, TERMS, years, safe, table } from './utils.js';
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

    <div id="evalbox"></div>
    ${isAdmin ? '<div id="rs"></div>' : ''}

    <div class="bar">
      <button class="btn" id="pv" data-ic="eye" data-busy="Preparing...">Preview</button>
      <button class="btn ghost" id="pr" data-ic="printer" data-busy="Preparing...">Print</button>
      <button class="btn ghost" id="dl" data-ic="download" data-busy="Preparing PDF...">Download PDF</button>
      <button class="btn ghost" id="rv" data-ic="alert" data-busy="Checking...">Check missing scores</button>
      <button class="btn ghost" id="zip" data-ic="download" data-busy="Building ZIP...">Download class ZIP</button>
      ${isAdmin ? '<button class="btn ghost" id="zipAll" data-ic="download" data-busy="Building ZIP (this can take a minute)...">ZIP for all classes</button>' : ''}
    </div>
    <p class="mu small" style="margin-top:-4px">A ZIP holds one PDF per student. When approval is on in Settings, only approved results are printed.</p>

    <div id="rev"></div>
    <div id="pdfbox"></div>`;


  const AFFECTIVE_FIELDS = [
    ['punctuality', 'Punctuality'], ['neatness', 'Neatness'], ['honesty', 'Honesty'],
    ['cooperation', 'Cooperation'], ['attentiveness', 'Attentiveness'], ['obedience', 'Obedience'],
  ];
  const PSYCHOMOTOR_FIELDS = [
    ['handwriting', 'Handwriting'], ['drawing', 'Drawing'], ['sports', 'Sports'],
    ['practicalSkills', 'Practical skills'], ['creativity', 'Creativity'], ['coordination', 'Coordination'],
  ];
  const SCALE = [
    [5, 'Excellent'], [4, 'Very Good'], [3, 'Good'], [2, 'Fair'], [1, 'Needs Improvement'],
  ];
  let evalData = null;
  let evalStudentId = '';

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


  // Fill the student list for the chosen class and session.
  // It includes students who have since moved up, so old report cards still work.
  const loadStudents = safe(async () => {
    $('#s').innerHTML = '<option value="">Whole class</option>';

    if (!$('#c').value) return;

    const { data } = await get(`/reports/class/${$('#c').value}/students`, { year: $('#y').value });

    $('#s').innerHTML += data
      .map((s) => `<option value="${s.id}">${esc(s.name)}</option>`)
      .join('');
  });

  function ratingSelect(key, label, values) {
    const selected = values?.[key] ?? '';
    return `<label class="eval-rating">${esc(label)}
      <select data-rating="${key}" required>
        <option value="">Choose rating</option>
        ${SCALE.map(([value, text]) => `<option value="${value}"${Number(selected) === value ? ' selected' : ''}>${text}</option>`).join('')}
      </select>
    </label>`;
  }

  function drawEvaluationEditor() {
    const box = $('#evalbox');
    if (!evalData) { box.innerHTML = ''; return; }
    if (!evalData.students.length) {
      box.innerHTML = '<div class="panel"><p>No active students are available in this class for evaluation entry.</p></div>';
      return;
    }
    const student = evalData.students.find((item) => item.id === evalStudentId) || evalData.students[0];
    evalStudentId = student.id;
    const saved = evalData.evaluations.find((item) => item.studentId === student.id) || {};
    const affective = saved.affective || {};
    const psychomotor = saved.psychomotor || {};
    box.innerHTML = `
      <section class="panel eval-panel">
        <div class="bar eval-heading">
          <div><h3>Report-card assessments</h3><p class="mu small">Enter ratings for one student. Ratings are saved separately for each term.</p></div>
          <select id="evalStudent" aria-label="Student for evaluation">
            ${evalData.students.map((item) => `<option value="${item.id}"${item.id === student.id ? ' selected' : ''}>${esc(item.name)} — ${esc(item.admissionNo)}</option>`).join('')}
          </select>
        </div>
        <div class="eval-scale small mu">5 Excellent · 4 Very Good · 3 Good · 2 Fair · 1 Needs Improvement</div>
        <div class="eval-columns">
          <div><h4>Affective development</h4><div class="eval-grid">${AFFECTIVE_FIELDS.map(([key, label]) => ratingSelect(key, label, affective)).join('')}</div></div>
          <div><h4>Psychomotor skills</h4><div class="eval-grid">${PSYCHOMOTOR_FIELDS.map(([key, label]) => ratingSelect(key, label, psychomotor)).join('')}</div></div>
        </div>
        <label>Class teacher's comment
          <textarea id="teacherComment" rows="3" maxlength="600" placeholder="Enter the class teacher's actual comment...">${esc(saved.teacherComment || '')}</textarea>
        </label>
        ${isAdmin ? `<label>Principal's comment
          <textarea id="principalComment" rows="3" maxlength="600" placeholder="Enter the principal's actual comment...">${esc(saved.principalComment || '')}</textarea>
        </label>` : ''}
        <div class="bar"><button class="btn" id="saveEvaluation" data-busy="Saving...">Save assessments and comments</button>
          <span class="mu small">${saved.updatedAt ? 'Last saved: ' + new Date(saved.updatedAt).toLocaleString() : 'Not saved yet'}</span>
        </div>
      </section>`;
    $('#evalStudent').onchange = () => { evalStudentId = $('#evalStudent').value; drawEvaluationEditor(); };
    $('#saveEvaluation').onclick = safe(async () => {
      const affectiveValues = {};
      const psychomotorValues = {};
      const affectiveKeys = new Set(AFFECTIVE_FIELDS.map(([key]) => key));
      $('[data-rating]', box).forEach((select) => {
        if (!select.value) throw new Error('Choose a rating for every assessment item.');
        (affectiveKeys.has(select.dataset.rating) ? affectiveValues : psychomotorValues)[select.dataset.rating] = Number(select.value);
      });
      const body = {
        year: $('#y').value, term: $('#t').value, studentId: student.id,
        affective: affectiveValues, psychomotor: psychomotorValues,
        teacherComment: $('#teacherComment').value.trim(),
      };
      if (isAdmin) body.principalComment = $('#principalComment').value.trim();
      await put('/report-evaluations/' + $('#c').value, body);
      current.key = '';
      await loadEvaluations();
      toast('Report-card assessments and comments saved.');
    });
  }

  async function loadEvaluations() {
    const classId = $('#c').value;
    if (!classId) { evalData = null; drawEvaluationEditor(); return; }
    evalData = await get('/report-evaluations/' + classId, { year: $('#y').value, term: $('#t').value });
    if (!evalData.students.some((item) => item.id === evalStudentId)) {
      evalStudentId = evalData.students[0]?.id || '';
    }
    drawEvaluationEditor();
  }

  $('#c').onchange = safe(async () => { await loadStudents(); await loadEvaluations(); });
  $('#y').onchange = safe(async () => { await loadStudents(); await loadEvaluations(); });
  $('#t').onchange = safe(loadEvaluations);

  // Administrators also set the report card header, dates, fees and signatures here.
  if (isAdmin) {
    const reloadSettings = setupReportSettings($('#rs'), () => ({ year: $('#y').value, term: $('#t').value }));

    $('#y').addEventListener('change', reloadSettings);
    $('#t').addEventListener('change', reloadSettings);
  }


  $('#pv').onclick = safe(async () => {
    const pdf = await loadPdf();

    if (!pdf) return;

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
