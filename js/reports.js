import { boot } from './app.js';
import { get, put, apiBlob } from './api.js';
import { esc, $, toast, TERMS, years, safe, table } from './utils.js';
import { saveBlob } from './workflow.js';
import { setupReportSettings, resizeSignature } from './reportsettings.js';


boot('reports', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';
  const [settings, classes] = await Promise.all([get('/settings'), get('/classes')]);

  // The last PDF we fetched, so Print and Download do not ask the server again.
  let current = { key: '', url: '', name: '' };
  let headTeacherData = null;
  let pendingHeadTeacherSignature;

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

    ${isAdmin ? '<section id="htPanel" class="panel" style="margin-bottom:14px"><h3>Head Teacher\'s comments and signature</h3><p class="mu small">The Head Teacher\'s name and signature are shared by this class for the selected session and term. Select a student above to enter or update that student\'s comment. The report-layout checkbox controls whether this section prints.</p><div id="htFields"><p class="mu small">Select a class to manage Head Teacher details.</p></div></section><div id="rs"></div>' : ''}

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


  const optionText = (id) => {
    const el = $('#' + id);

    return el.options[el.selectedIndex]?.text || '';
  };


  function drawHeadTeacherEditor() {
    if (!isAdmin) return;
    const box = $('#htFields');
    if (!box) return;

    if (!$('#c').value) {
      box.innerHTML = '<p class="mu small">Select a class to manage Head Teacher details.</p>';
      return;
    }

    if (!headTeacherData) {
      box.innerHTML = '<p class="mu small">Loading Head Teacher details...</p>';
      return;
    }

    const studentId = $('#s').value;
    const savedComment = headTeacherData.comments.find((item) => item.studentId === studentId)?.comment || '';
    const headTeacher = headTeacherData.headTeacher || { name: '', signature: '' };
    const shownSignature = pendingHeadTeacherSignature !== undefined
      ? pendingHeadTeacherSignature
      : headTeacher.signature;

    box.innerHTML =
      '<div class="settings-grid">' +
        '<label>Head Teacher\'s full name<input id="htName" type="text" maxlength="100" value="' + esc(headTeacher.name || '') + '" placeholder="Enter Head Teacher name"></label>' +
        '<label>Head Teacher\'s signature (PNG)<input id="htSignatureFile" type="file" accept="image/png"><small class="mu">PNG signature shared by this class for this session and term.</small></label>' +
      '</div>' +
      '<div class="sig-row" style="margin:8px 0 14px"><div class="sig-file">' +
        '<div id="htSignaturePreview" class="sig-preview">' + (shownSignature ? '<img src="' + shownSignature + '" alt="Head Teacher signature">' : 'No signature uploaded') + '</div>' +
        '<button type="button" class="btn ghost sm" id="htRemoveSignature">Remove signature</button>' +
      '</div></div>' +
      '<label>Head Teacher\'s comment' + (studentId ? ' for ' + esc(optionText('s')) : '') +
        '<textarea id="htComment" rows="3" maxlength="500" ' + (studentId ? '' : 'disabled') + ' placeholder="Enter the student\'s Head Teacher comment">' + esc(savedComment) + '</textarea>' +
      '</label>' +
      (studentId ? '' : '<p class="mu small">Choose an individual student in the Student filter to enter a comment. You can still save the Head Teacher name and signature now.</p>') +
      '<button type="button" class="btn sm" id="htSave" data-busy="Saving...">Save Head Teacher details</button>';

    $('#htSignatureFile').onchange = safe(async () => {
      const file = $('#htSignatureFile').files[0];
      if (!file) return;
      pendingHeadTeacherSignature = await resizeSignature(file);
      $('#htSignaturePreview').innerHTML = '<img src="' + pendingHeadTeacherSignature + '" alt="Head Teacher signature">';
    });

    $('#htRemoveSignature').onclick = () => {
      pendingHeadTeacherSignature = '';
      $('#htSignatureFile').value = '';
      $('#htSignaturePreview').textContent = 'No signature uploaded';
    };

    $('#htSave').onclick = safe(async () => {
      const classId = $('#c').value;
      const payload = {
        year: $('#y').value,
        term: $('#t').value,
        headTeacherName: $('#htName').value.trim(),
        comments: studentId ? [{ studentId, comment: $('#htComment').value.trim() }] : [],
      };
      if (pendingHeadTeacherSignature !== undefined) {
        payload.headTeacherSignature = pendingHeadTeacherSignature;
      }

      const saved = await put('/reports/class/' + classId + '/head-teacher', payload);
      headTeacherData.headTeacher = saved.headTeacher;
      headTeacherData.comments = saved.comments;
      pendingHeadTeacherSignature = undefined;
      current.key = '';
      $('#pdfbox').innerHTML = '';
      drawHeadTeacherEditor();
      toast(studentId ? 'Head Teacher details and student comment saved.' : 'Head Teacher name and signature saved.');
    });
  }


  async function loadHeadTeacherData() {
    if (!isAdmin) return;
    const classId = $('#c').value;
    pendingHeadTeacherSignature = undefined;

    if (!classId) {
      headTeacherData = null;
      drawHeadTeacherEditor();
      return;
    }

    headTeacherData = await get('/reports/class/' + classId + '/head-teacher', {
      year: $('#y').value,
      term: $('#t').value,
    });
    drawHeadTeacherEditor();
  }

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

    if (!$('#c').value) {
      await loadHeadTeacherData();
      return;
    }

    const { data } = await get(`/reports/class/${$('#c').value}/students`, { year: $('#y').value });

    $('#s').innerHTML += data
      .map((s) => `<option value="${s.id}">${esc(s.name)}</option>`)
      .join('');

    await loadHeadTeacherData();
  });

  $('#c').onchange = loadStudents;
  $('#y').onchange = loadStudents;
  $('#s').onchange = drawHeadTeacherEditor;
  if (isAdmin) $('#t').onchange = safe(loadHeadTeacherData);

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
