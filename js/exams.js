import { boot } from './app.js';
import { get, post, put, del, apiBlob } from './api.js';
import { esc, $, fmtD, toast, safe, confirmBox, table, field, select, TERMS, years } from './utils.js';
import { saveBlob } from './workflow.js';


const OPTION_KEYS = [['A', 'optionA'], ['B', 'optionB'], ['C', 'optionC'], ['D', 'optionD']];


boot('exams', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';

  const [settings, classResult] = await Promise.all([get('/settings'), get('/classes')]);
  const classes = classResult.data;
  const mine = isAdmin ? [] : (await get('/assignments/mine')).data;

  let papers = [];
  let paper = null; // the paper open in the editor


  // ---------- Helpers ----------
  async function subjectsFor(classId) {
    if (!classId) return [];

    if (!isAdmin) {
      return mine.filter((a) => a.classId === classId).map((a) => ({ id: a.subjectId, name: a.subjectName }));
    }

    const level = classes.find((c) => c.id === classId).level;

    return (await get('/subjects', { level, status: 'active' })).data;
  }

  const emptyQuestion = (section) => ({
    section, body: '', marks: section === 'objective' ? 1 : 10,
    optionA: '', optionB: '', optionC: '', optionD: '', answer: '',
  });

  const statusTag = (p) => `<span class="tag ${p.status === 'submitted' ? 'ok' : ''}">${p.status === 'submitted' ? 'Submitted' : 'Draft'}</span>`;


  // =============================================================
  // List of papers
  // =============================================================
  async function showList() {
    paper = null;

    main.innerHTML = `
      <div class="bar">
        <h2>Exam questions</h2>
        <span class="sp"></span>
        ${isAdmin ? '<button class="btn ghost" id="zipAll" data-ic="download" data-busy="Building ZIP...">Download submitted papers (ZIP)</button>' : ''}
        <button class="btn" id="new" data-ic="plus">New exam paper</button>
      </div>

      <div class="filters">
        <select id="fy" aria-label="Academic year">${years(settings.academicYear).map((y) => `<option${y === settings.academicYear ? ' selected' : ''}>${y}</option>`).join('')}</select>
        <select id="ft" aria-label="Term"><option value="">All terms</option>${TERMS.map((t) => `<option${t === settings.currentTerm ? ' selected' : ''}>${t}</option>`).join('')}</select>
        <select id="fs" aria-label="Status"><option value="">All statuses</option><option value="draft">Draft</option><option value="submitted">Submitted</option></select>
        ${isAdmin ? '<label style="flex-direction:row;align-items:center;gap:8px;margin:0"><input type="checkbox" id="answers"> Include answer key in PDFs</label>' : ''}
      </div>

      <div id="list"></div>`;

    $('#new').onclick = () => openEditor(null);

    if (isAdmin) {
      $('#zipAll').onclick = safe(async () => {
        if (!$('#ft').value) return toast('Choose a term first (not "All terms").', true);

        const params = { year: $('#fy').value, term: $('#ft').value, ...($('#answers').checked ? { answers: 1 } : {}) };
        const blob = await apiBlob('/exam-papers/zip', params);

        saveBlob(blob, `Exam papers - ${params.term} - ${params.year}.zip`);
        toast('ZIP downloaded.');
      });
    }

    for (const id of ['fy', 'ft', 'fs']) $('#' + id).onchange = loadList;

    await loadList();
  }


  const loadList = safe(async () => {
    papers = (await get('/exam-papers', { year: $('#fy').value, term: $('#ft').value, status: $('#fs').value })).data;

    $('#list').innerHTML = table(
      [
        ['Title', (p) => `<b>${esc(p.title)}</b><br><span class="mu small">${esc(p.term)}, ${esc(p.year)}</span>`],
        ['Class', (p) => esc(p.className)],
        ['Subject', (p) => esc(p.subjectName)],
        ...(isAdmin ? [['Teacher', (p) => esc(p.teacherName)]] : []),
        ['Questions', (p) => p.questionCount],
        ['Marks', (p) => p.totalMarks],
        ['Status', statusTag],
        ['Updated', (p) => fmtD(p.updatedAt)],
        ['Actions', (p) => {
          const canEdit = isAdmin || p.status === 'draft';

          return `
            <button class="btn ghost sm" data-a="open" data-id="${p.id}" data-ic="${canEdit ? 'edit' : 'eye'}" data-iconly>${canEdit ? 'Edit' : 'View'}</button>
            ${isAdmin ? `<button class="btn ghost sm" data-a="pdf" data-id="${p.id}" data-ic="download" data-iconly>Download PDF</button>` : ''}
            ${isAdmin && p.status === 'submitted' ? `<button class="btn ghost sm" data-a="reopen" data-id="${p.id}" data-ic="refresh" data-iconly>Reopen for the teacher</button>` : ''}
            ${canEdit ? `<button class="btn dn sm" data-a="delete" data-id="${p.id}" data-ic="trash" data-iconly>Delete</button>` : ''}`;
        }],
      ],
      papers,
      'No exam papers yet. Tap "New exam paper" to start.'
    );
  });


  async function downloadPdf(id) {
    const withAnswers = $('#answers')?.checked;
    const blob = await apiBlob(`/exam-papers/${id}/pdf`, withAnswers ? { answers: 1 } : {});
    const found = papers.find((p) => p.id === id);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `Exam - ${found.className} - ${found.subjectName} - ${found.term} ${found.year}.pdf`.replace(/[\\/:*?"<>|]/g, '-');
    document.body.append(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }


  // =============================================================
  // Editor
  // =============================================================
  async function openEditor(id) {
    if (id) {
      paper = await get('/exam-papers/' + id);
      paper.durationMinutes = paper.durationMinutes ?? '';
    } else {
      paper = {
        id: null, classId: '', subjectId: '', year: settings.academicYear, term: settings.currentTerm,
        title: '', durationMinutes: '', instructions: '', status: 'draft', questions: [],
      };
    }

    const readOnly = paper.id && paper.status === 'submitted' && !isAdmin;

    if (readOnly) return showReadOnly();

    const isNew = !paper.id;
    const subjects = isNew ? [] : [{ id: paper.subjectId, name: paper.subjectName }];

    main.innerHTML = `
      <div class="bar">
        <h2>${isNew ? 'New exam paper' : 'Edit exam paper'}</h2>
        <span class="sp"></span>
        <button class="btn ghost" id="back">Back to list</button>
      </div>

      <div class="panel" style="margin-bottom:14px">
        <div class="settings-grid">
          <label>Class
            <select data-p="classId" ${isNew ? '' : 'disabled'}>
              ${isNew ? '<option value="">Select class</option>' : ''}
              ${classes.map((c) => `<option value="${c.id}"${c.id === paper.classId ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </label>
          <label>Subject
            <select data-p="subjectId" id="subjectSelect" ${isNew ? '' : 'disabled'}>
              <option value="">${isNew ? 'Select subject' : esc(subjects[0].name)}</option>
            </select>
          </label>
          ${field('Academic year', 'year', paper.year, 'text', `data-p="year" ${isNew ? '' : 'disabled'}`)}
          ${select('Term', 'term', TERMS.map((t) => [t, t]), paper.term, `data-p="term" ${isNew ? '' : 'disabled'}`)}
          <div class="full">${field('Title', 'title', paper.title, 'text', 'data-p="title" placeholder="e.g. First Term Examination"')}</div>
          ${field('Duration (minutes)', 'duration', paper.durationMinutes, 'number', 'data-p="durationMinutes" min="5" max="600" placeholder="60"')}
          <div class="full"><label>Instructions
            <textarea data-p="instructions" rows="3" placeholder="e.g. Answer all questions in Section A. Answer any 3 in Section B.">${esc(paper.instructions)}</textarea>
          </label></div>
        </div>
      </div>

      <div class="panel" style="margin-bottom:14px">
        <div id="qs"></div>
        <div class="bar">
          <button class="btn ghost" id="addObjective" data-ic="plus">Add objective question</button>
          <button class="btn ghost" id="addTheory" data-ic="plus">Add theory question</button>
        </div>
      </div>

      <div class="bar">
        <button class="btn" id="saveDraft" data-ic="save" data-busy="Saving...">Save draft</button>
        <button class="btn" id="submitPaper" data-ic="upload" data-busy="Submitting...">Submit to admin</button>
      </div>`;

    if (isNew) {
      const picker = $('[data-p=subjectId]');

      picker.dataset.ready = '1';
    } else {
      $('#subjectSelect').innerHTML = `<option value="${paper.subjectId}" selected>${esc(paper.subjectName)}</option>`;
    }

    renderQuestions();
  }


  function renderQuestions() {
    const indexed = paper.questions.map((question, index) => ({ question, index }));

    const sectionHtml = (title, section) => {
      const list = indexed.filter((item) => item.question.section === section);

      return `
        <h3 class="section-title">${title}</h3>
        ${list.length === 0 ? '<p class="mu small">No questions in this section yet.</p>' : ''}
        ${list.map(({ question, index }, position) => `
          <div class="q-card">
            <div class="q-head">
              <b>Question ${position + 1}</b>
              <button type="button" class="btn dn sm" data-remove="${index}" data-ic="trash" data-iconly>Remove</button>
            </div>

            <label>Question
              <textarea data-q="${index}" data-k="body" rows="3">${esc(question.body)}</textarea>
            </label>

            <div class="settings-grid">
              <label>Marks
                <input type="number" min="1" max="100" data-q="${index}" data-k="marks" value="${esc(question.marks)}">
              </label>
              ${section === 'objective' ? `
                <label>Correct answer
                  <select data-q="${index}" data-k="answer">
                    <option value="">Not set</option>
                    ${OPTION_KEYS.map(([letter]) => `<option value="${letter}"${question.answer === letter ? ' selected' : ''}>${letter}</option>`).join('')}
                  </select>
                </label>` : ''}
            </div>

            ${section === 'objective' ? `
              <div class="settings-grid">
                ${OPTION_KEYS.map(([letter, key]) => `
                  <label>Option ${letter}
                    <input type="text" data-q="${index}" data-k="${key}" value="${esc(question[key])}">
                  </label>`).join('')}
              </div>` : ''}
          </div>`).join('')}`;
    };

    const total = paper.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);

    $('#qs').innerHTML =
      sectionHtml('Section A: Objective questions', 'objective') +
      sectionHtml('Section B: Theory questions', 'theory') +
      `<p class="totals">${paper.questions.length} question(s), ${total} mark(s) in total</p>`;
  }


  // A submitted paper is shown as plain text to its teacher.
  function showReadOnly() {
    const list = (section) => paper.questions.filter((q) => q.section === section);

    const html = (title, section) => list(section).length === 0 ? '' : `
      <h3 class="section-title">${title}</h3>
      ${list(section).map((q, index) => `
        <p class="read-q"><b>${index + 1}.</b> ${esc(q.body)} <span class="mu small">[${q.marks} mark${q.marks === 1 ? '' : 's'}]</span></p>
        ${section === 'objective' ? OPTION_KEYS.filter(([, key]) => q[key]).map(([letter, key]) => `<p class="read-opt">${letter}. ${esc(q[key])}</p>`).join('') : ''}`).join('')}`;

    main.innerHTML = `
      <div class="bar"><h2>${esc(paper.title)}</h2><span class="sp"></span><button class="btn ghost" id="back">Back to list</button></div>
      <p class="mu">${esc(paper.className)} &middot; ${esc(paper.subjectName)} &middot; ${esc(paper.term)}, ${esc(paper.year)} &middot; ${statusTag(paper)}</p>
      <div class="notice">This paper was submitted. Ask an administrator to reopen it if you need to change it.</div>
      <div class="panel">${html('Section A: Objective questions', 'objective')}${html('Section B: Theory questions', 'theory')}</div>`;
  }


  // ---------- Save and submit ----------
  function payload() {
    return {
      title: String(paper.title).trim(),
      durationMinutes: paper.durationMinutes === '' || paper.durationMinutes == null ? null : Number(paper.durationMinutes),
      instructions: paper.instructions || '',
      questions: paper.questions.map((q) => ({
        section: q.section,
        body: q.body,
        marks: Number(q.marks),
        optionA: q.optionA || '',
        optionB: q.optionB || '',
        optionC: q.optionC || '',
        optionD: q.optionD || '',
        answer: q.answer || '',
      })),
    };
  }

  async function savePaper() {
    if (!paper.id) {
      if (!paper.classId || !paper.subjectId) throw new Error('Choose the class and the subject first.');

      const created = await post('/exam-papers', {
        classId: paper.classId, subjectId: paper.subjectId, year: paper.year, term: paper.term, ...payload(),
      });

      paper.id = created.id;
    } else {
      await put('/exam-papers/' + paper.id, payload());
    }
  }


  // ---------- Events ----------
  main.oninput = (event) => {
    const target = event.target;

    if (target.dataset.p && paper) {
      paper[target.dataset.p] = target.value;
    }

    if (target.dataset.q !== undefined && paper) {
      paper.questions[Number(target.dataset.q)][target.dataset.k] = target.value;

      if (target.dataset.k === 'marks') renderTotalOnly();
    }
  };

  // Update just the total line while typing marks (keeps the cursor in place)
  function renderTotalOnly() {
    const total = paper.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
    const line = main.querySelector('.totals');

    if (line) line.textContent = `${paper.questions.length} question(s), ${total} mark(s) in total`;
  }

  main.onchange = safe(async (event) => {
    const target = event.target;

    if (!paper) return;

    if (target.dataset.p === 'classId') {
      paper.classId = target.value;
      paper.subjectId = '';

      const subjects = await subjectsFor(target.value);

      $('#subjectSelect').innerHTML =
        '<option value="">Select subject</option>' + subjects.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
    }

    if (target.dataset.p === 'subjectId' || target.dataset.p === 'term') {
      paper[target.dataset.p] = target.value;
    }

    if (target.dataset.q !== undefined && target.dataset.k === 'answer') {
      paper.questions[Number(target.dataset.q)].answer = target.value;
    }
  });

  main.onclick = safe(async (event) => {
    const button = event.target.closest('button');

    if (!button) return;

    if (button.id === 'back') return showList();
    if (button.id === 'addObjective') { paper.questions.push(emptyQuestion('objective')); return renderQuestions(); }
    if (button.id === 'addTheory') { paper.questions.push(emptyQuestion('theory')); return renderQuestions(); }

    if (button.dataset.remove !== undefined) {
      paper.questions.splice(Number(button.dataset.remove), 1);
      return renderQuestions();
    }

    if (button.id === 'saveDraft') {
      await savePaper();
      toast('Draft saved.');
      return undefined;
    }

    if (button.id === 'submitPaper') {
      const sure = await confirmBox('Submit this paper to the administrator? You will not be able to edit it afterwards unless it is reopened.');

      if (!sure) return undefined;

      await savePaper();
      await post(`/exam-papers/${paper.id}/submit`);
      toast('Exam paper submitted.');
      return showList();
    }

    // Buttons in the list
    const id = button.dataset.id;

    if (button.dataset.a === 'open') return openEditor(id);
    if (button.dataset.a === 'pdf') return downloadPdf(id);

    if (button.dataset.a === 'reopen') {
      await post(`/exam-papers/${id}/reopen`);
      toast('Paper reopened. The teacher can edit it again.');
      return loadList();
    }

    if (button.dataset.a === 'delete') {
      const sure = await confirmBox('Delete this exam paper and all its questions?');

      if (sure) {
        await del('/exam-papers/' + id);
        toast('Exam paper deleted.');
        return loadList();
      }
    }

    return undefined;
  });

  showList();
});
