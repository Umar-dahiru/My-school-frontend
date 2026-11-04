import { boot } from './app.js';
import { get, post } from './api.js';
import { esc, $, toast, TERMS, years, table, pager, fmt, safe, modal, confirmBox } from './utils.js';
import { statusTag, progress, sheetLink, when } from './workflow.js';


// Results review: what is still to be done, what waits for approval, and what was corrected.
boot('review', ['admin'], async (main) => {
  const settings = await get('/settings');
  const classes = (await get('/classes')).data;

  let tab = new URLSearchParams(location.search).get('tab') || 'awaiting';
  let sheets = [];
  let summary = {};
  let page = 1;

  main.innerHTML = `
    <div class="bar"><h2>Results review</h2></div>

    <div class="filters">
      <select id="y" aria-label="Academic year">${years(settings.academicYear).map((y) => `<option${y === settings.academicYear ? ' selected' : ''}>${y}</option>`).join('')}</select>
      <select id="t" aria-label="Term">${TERMS.map((t) => `<option${t === settings.currentTerm ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <select id="c" aria-label="Class"><option value="">All classes</option>${classes.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
    </div>

    <div id="cards"></div>
    <div class="tabs" id="tabs"></div>
    <div id="body"></div>`;

  const period = () => ({ year: $('#y').value, term: $('#t').value });
  const classFilter = () => $('#c').value;
  const inClass = (sheet) => !classFilter() || sheet.classId === classFilter();

  const teacherCell = (sheet) => (sheet.teachers
    ? esc(sheet.teachers)
    : '<span class="tag no">No teacher assigned</span>');

  const open = (sheet) => `<a class="btn ghost sm" href="${sheetLink(sheet, $('#y').value, $('#t').value)}">Open</a>`;


  const TABS = [
    ['awaiting', () => `Awaiting completion (${summary.awaitingCompletion ?? 0})`],
    ['pending', () => `Pending approval (${summary.submitted ?? 0})`],
    ['approved', () => `Approved (${summary.approved ?? 0})`],
    ['corrections', () => 'Corrections'],
  ];

  function drawTabs() {
    $('#tabs').innerHTML = TABS
      .map(([id, label]) => `<button class="btn ghost${tab === id ? ' on' : ''}" data-tab="${id}">${label()}</button>`)
      .join('');
  }


  // ---------- Awaiting completion ----------
  function awaitingView() {
    const rows = sheets.filter((s) => ['not_started', 'draft', 'returned'].includes(s.status) && inClass(s));

    return `
      <p class="mu small">Class and subject sheets that have not been submitted yet. Teachers can save drafts, so some of these may be partly done.</p>
      ${table(
        [
          ['Class', (s) => esc(s.className)],
          ['Subject', (s) => esc(s.subjectName)],
          ['Teacher', teacherCell],
          ['Scores entered', (s) => progress(Math.max(s.entered, s.drafted), s.students)],
          ['Status', (s) => `${statusTag(s.status)}${s.status === 'returned' && s.reviewNote ? `<br><span class="mu small">${esc(s.reviewNote)}</span>` : ''}`],
          ['', open],
        ],
        rows,
        'Nothing is waiting. Every sheet has been submitted.'
      )}`;
  }


  // ---------- Pending approval ----------
  function pendingView() {
    const rows = sheets.filter((s) => s.status === 'submitted' && inClass(s));

    return `
      <p class="mu small">Submitted by teachers. Incomplete submissions always require administrator approval before they appear on report cards.${settings.requireApproval ? '' : ' Complete submissions appear immediately because approval is switched off in Settings.'}</p>
      ${rows.length > 1 ? '<div class="bar"><button class="btn" id="approveAll" data-ic="save" data-busy="Approving...">Approve all shown</button></div>' : ''}
      ${table(
        [
          ['Class', (s) => esc(s.className)],
          ['Subject', (s) => esc(s.subjectName)],
          ['Teacher', teacherCell],
          ['Students', (s) => s.students],
          ['Missing scores', (s) => s.incompleteStudents
            ? `<b>${s.incompleteStudents} student(s)</b><br><span class="mu small">${(s.incompleteDetails || []).map((item) => `${esc(item.studentName)}: ${item.missing.join(', ')}`).join('<br>')}</span>`
            : 'None'],
          ['Submitted', (s) => esc(when(s.submittedAt))],
          ['', (s) => `${open(s)}
            <button class="btn sm" data-approve="${s.classId}|${s.subjectId}" data-busy="Approving...">Approve</button>
            <button class="btn ghost sm" data-return="${s.classId}|${s.subjectId}">Return</button>`],
        ],
        rows,
        'Nothing is waiting for approval.'
      )}`;
  }


  // ---------- Approved ----------
  function approvedView() {
    const rows = sheets.filter((s) => s.status === 'approved' && inClass(s));

    return table(
      [
        ['Class', (s) => esc(s.className)],
        ['Subject', (s) => esc(s.subjectName)],
        ['Teacher', teacherCell],
        ['Students', (s) => s.students],
        ['Missing scores', (s) => s.incompleteStudents
          ? `<b>${s.incompleteStudents} student(s)</b><br><span class="mu small">${(s.incompleteDetails || []).map((item) => `${esc(item.studentName)}: ${item.missing.join(', ')}`).join('<br>')}</span>`
          : 'None'],
        ['Approved', (s) => esc(when(s.reviewedAt))],
        ['', (s) => `${open(s)} <button class="btn ghost sm" data-return="${s.classId}|${s.subjectId}">Return</button>`],
      ],
      rows,
      'No results have been approved for this term yet.'
    );
  }


  // ---------- Corrections record ----------
  const scoreLine = (a, b, c, d) => [a, b, c, d].map((v) => (v ?? '-')).join(' / ');

  async function correctionsView() {
    const params = { ...period(), page, limit: 20 };

    if (classFilter()) params.classId = classFilter();

    const result = await get('/results/corrections', params);

    return `
      <p class="mu small">Every change to a score that was already saved: CA1 / CA2 / CA3 / Exam, old and new.</p>
      ${table(
        [
          ['When', (r) => esc(fmt(r.createdAt))],
          ['Student', (r) => `${esc(r.studentName)}<br><span class="mu small">${esc(r.admissionNo)}</span>`],
          ['Class / subject', (r) => `${esc(r.className)}<br><span class="mu small">${esc(r.subjectName)}</span>`],
          ['Scores', (r) => `<span class="diff"><span class="was">${scoreLine(r.oldCa1, r.oldCa2, r.oldCa3, r.oldExam)}</span><br>${scoreLine(r.newCa1, r.newCa2, r.newCa3, r.newExam)}</span>`],
          ['Reason', (r) => esc(r.reason || '-')],
          ['Changed by', (r) => esc(r.changedByName)],
        ],
        result.data,
        'No corrections have been recorded for this term.'
      )}
      ${pager(result.total, page, 20)}`;
  }


  // ---------- Load and show ----------
  const draw = safe(async () => {
    const result = await get('/results/status', period());

    sheets = result.data;
    summary = result.summary;

    const cards = [
      [summary.awaitingCompletion, 'Awaiting completion'],
      [summary.submitted, 'Pending approval'],
      [summary.approved, 'Approved'],
      [summary.total, 'Total sheets'],
    ];

    $('#cards').innerHTML = `<div class="sumcards">${cards.map(([n, label]) => `<div><b>${n ?? 0}</b><span>${label}</span></div>`).join('')}</div>`;

    drawTabs();

    $('#body').innerHTML = tab === 'awaiting' ? awaitingView()
      : tab === 'pending' ? pendingView()
      : tab === 'approved' ? approvedView()
      : await correctionsView();
  });


  // ---------- Actions ----------
  const keyOf = (text) => {
    const [classId, subjectId] = text.split('|');

    return { ...period(), classId, subjectId };
  };

  const approve = async (key) => post('/results/review', { ...key, decision: 'approve' });

  function askReturn(key) {
    modal(
      'Return to the teacher',
      `<div><p class="mu small">The teacher sees your note and can fix and resubmit. These results are left out of printed report cards until then.</p>
        <label>What should be fixed?<textarea name="note" rows="3" style="width:100%"></textarea></label></div>`,
      async (data) => {
        await post('/results/review', { ...key, decision: 'return', note: data.note || '' });
        toast('Returned to the teacher.');
        draw();
      },
      { ok: 'Return' }
    );
  }

  main.onchange = (event) => {
    if (['y', 't', 'c'].includes(event.target.id)) {
      page = 1;
      draw();
    }
  };

  main.onclick = safe(async (event) => {
    const button = event.target.closest('button, [data-p]');

    if (!button) return;

    if (button.dataset.tab) {
      tab = button.dataset.tab;
      page = 1;
      return draw();
    }

    if (button.dataset.p) {
      page = Number(button.dataset.p);
      return draw();
    }

    if (button.dataset.approve) {
      await approve(keyOf(button.dataset.approve));
      toast('Results approved.');
      return draw();
    }

    if (button.dataset.return) {
      return askReturn(keyOf(button.dataset.return));
    }

    if (button.id === 'approveAll') {
      const rows = sheets.filter((s) => s.status === 'submitted' && inClass(s));

      if (!(await confirmBox(`Approve ${rows.length} submitted sheet(s)? They will appear on report cards.`))) return;

      for (const sheet of rows) {
        await approve({ ...period(), classId: sheet.classId, subjectId: sheet.subjectId });
      }

      toast(`${rows.length} sheet(s) approved.`);
      return draw();
    }
  });

  draw();
});
