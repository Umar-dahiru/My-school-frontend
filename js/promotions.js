import { boot } from './app.js';
import { get, post } from './api.js';
import { esc, $, $$, toast, confirmBox, safe, select, table } from './utils.js';


boot('promotions', ['admin'], async (main) => {
  const classes = (await get('/classes')).data;

  // Data for the class currently selected (students, level rules, suggestion ...)
  let info = null;

  main.innerHTML = `
    <div class="bar"><h2>Promotion and graduation</h2></div>

    <div class="box panel" style="margin-bottom:14px">
      <b>How it works:</b> inside a level (for example Primary 3 to Primary 4) students are
      <b>promoted</b>. The last class of each level (Nursery 3, Primary 6, JSS 3, SSS 3) is a
      <b>graduation</b>: each student then joins a class in the next level or leaves the school.
      Do this <b>before</b> you change the academic session on the Dashboard, and leave repeating
      students unticked.
    </div>

    <div class="filters">
      <select id="from" aria-label="Class to move students out of">
        <option value="">Select the class to move students out of</option>
        ${classes.map((c) => `<option value="${c.id}">${esc(c.name)} (${c.studentCount} students)</option>`).join('')}
      </select>
    </div>

    <div id="panel"></div>`;


  // ---------- Helpers ----------
  function nextLevelClasses() {
    return classes.filter((c) => c.level === info.exit.nextLevel && c.status === 'active');
  }

  // Options for the "where does this student go" dropdowns (graduation only).
  function destinationOptions(selectedId) {
    const moves = nextLevelClasses().map(
      (c) => `<option value="${c.id}"${c.id === selectedId ? ' selected' : ''}>Move to ${esc(c.name)}</option>`
    );

    const leave = `<option value=""${selectedId ? '' : ' selected'}>Leave school (graduate)</option>`;

    return [...moves, leave].join('');
  }

  function updateCount() {
    const label = $('#count');

    if (!label) return;

    const picked = $$('input[data-id]:checked').length;

    label.textContent = `${picked} of ${$$('input[data-id]').length} selected`;
  }


  // ---------- Screen ----------
  function draw() {
    const panel = $('#panel');

    if (!info) {
      panel.innerHTML = '';
      return;
    }

    if (info.students.length === 0) {
      panel.innerHTML = `<div class="empty">${esc(info.class.name)} has no active students.</div>`;
      return;
    }

    const isExit = info.exit.isExit;
    const defaultId = info.suggestedClass?.id || '';
    const heading = isExit ? `${esc(info.exit.label)}: ${esc(info.class.name)}` : `${esc(info.class.name)}: promotion`;

    let controls;

    if (isExit) {
      const bulkOptions = [
        '<option value="__keep">Set all students to...</option>',
        ...nextLevelClasses().map((c) => `<option value="${c.id}">Move all to ${esc(c.name)}</option>`),
        '<option value="__leave">Everyone leaves school</option>',
      ].join('');

      controls = `
        <p class="mu small">
          ${info.exit.nextLevel
            ? `Choose where each student goes: a ${esc(info.exit.nextLevel)} class, or leave the school.`
            : 'This is the last class of the school. Selected students graduate and leave.'}
        </p>
        ${info.exit.nextLevel ? `<div class="filters"><select id="bulk" aria-label="Set all students">${bulkOptions}</select></div>` : ''}`;
    } else {
      const targets = classes
        .filter((c) => c.level === info.class.level && c.id !== info.class.id && c.status === 'active')
        .map((c) => [c.id, c.name]);

      controls = select('Promote to', 'to', targets, defaultId);
    }

    // Students recommended to repeat, or who need a closer look, start unticked.
    const needsDecision = (s) => s.recommendation === 'repeat' || s.recommendation === 'review';

    const ADVICE = {
      promote: isExit ? 'Pass' : 'Promote',
      review: 'Review',
      repeat: isExit ? 'Below pass mark' : 'Consider repeating',
      no_data: 'No results',
    };

    const columns = [
      ['', (s) => `<input type="checkbox" data-id="${s.id}" data-rec="${s.recommendation}"${needsDecision(s) ? '' : ' checked'} aria-label="Select ${esc(s.name)}">`],
      ['Admission no.', (s) => esc(s.admissionNo)],
      ['Name', (s) => esc(s.name)],
      ['Gender', (s) => esc(s.gender)],
      ['Average', (s) => (s.average == null ? '-' : s.average)],
      ['Attendance', (s) => (s.attendanceRate == null ? '-' : `${s.attendanceRate}%`)],
      ['Advice', (s) => `<span class="tag rec-${s.recommendation}" title="${esc(s.reasons.join('. '))}">${ADVICE[s.recommendation]}</span>`],
    ];

    if (isExit) {
      columns.push(['Destination', (s) => `<select data-dest="${s.id}" aria-label="Destination">${destinationOptions(defaultId)}</select>`]);
    }

    panel.innerHTML = `
      <div class="panel">
        <h3>${heading} (${info.students.length} active students)</h3>
        ${controls}

        <p class="mu small" style="margin:0 0 8px">
          Advice uses the ${esc(info.rule.year)} session average${info.rule.approvedOnly ? ' of approved results' : ''}.
          Pass mark ${info.rule.passMark}${info.rule.minAttendance > 0 ? `, attendance at least ${info.rule.minAttendance}%` : ''}.
          It is only a suggestion: tick or untick anyone. Tap a badge to see the reason. (Change the rule in Settings.)
        </p>

        <div class="bar">
          <button class="btn ghost sm" id="rec">Select recommended</button>
          <button class="btn ghost sm" id="all">Select all</button>
          <button class="btn ghost sm" id="none">Clear</button>
          <span class="mu small" id="count"></span>
        </div>

        ${table(columns, info.students)}

        <div class="bar" style="margin-top:14px">
          <button class="btn" id="go" data-ic="${isExit ? 'students' : 'promotions'}">
            ${isExit ? 'Graduate selected students' : 'Promote selected students'}
          </button>
        </div>
      </div>`;

    updateCount();
  }


  async function loadClass() {
    const classId = $('#from').value;

    info = classId ? await get('/promotions/classes/' + classId) : null;
    draw();
  }


  // ---------- Actions ----------
  async function graduate() {
    const items = $$('input[data-id]:checked').map((box) => ({
      studentId: box.dataset.id,
      toClassId: $(`select[data-dest="${box.dataset.id}"]`).value || null,
    }));

    const moving = items.filter((item) => item.toClassId).length;
    const leaving = items.length - moving;
    const repeating = info.students.length - items.length;
    const message = items.length
      ? `${info.exit.label} for ${info.class.name}: ${moving} student(s) move up, ${leaving} leave school, and ${repeating} repeat. Continue?`
      : `No students are selected. This will record all ${info.students.length} student(s) in ${info.class.name} as repeating. Continue?`;
    const sure = await confirmBox(message);
    if (!sure) return;

    const result = await post('/promotions/graduate-level', { fromClassId: info.class.id, items });
    toast(`${result.moved} moved up, ${result.left} left school, ${repeating} repeating.`);
  }


  async function promote() {
    const studentIds = $$('input[data-id]:checked').map((box) => box.dataset.id);
    const toClassId = $('[name=to]').value;
    const toName = $('[name=to]').selectedOptions[0]?.text || 'the new class';

    if (!toClassId) throw new Error('Choose the class to promote to.');

    const repeated = info.students.length - studentIds.length;
    const message = studentIds.length
      ? `Move ${studentIds.length} student(s) from ${info.class.name} to ${toName}, and record ${repeated} as repeating?`
      : `No students are selected. This will record all ${info.students.length} student(s) in ${info.class.name} as repeating. Continue?`;
    const sure = await confirmBox(message);
    if (!sure) return;

    const result = await post('/promotions/promote', { fromClassId: info.class.id, toClassId, studentIds });
    toast(`${result.moved} promoted, ${repeated} recorded as repeating.`);
  }


  $('#from').onchange = safe(loadClass);

  main.onclick = safe(async (event) => {
    const button = event.target.closest('button');

    if (!button) return;

    if (button.id === 'all' || button.id === 'none' || button.id === 'rec') {
      $$('input[data-id]').forEach((box) => {
        box.checked = button.id === 'all' || (button.id === 'rec' && box.dataset.rec === 'promote');
      });
      updateCount();
      return;
    }

    if (button.id !== 'go') return;

    if (info.exit.isExit) {
      await graduate();
    } else {
      await promote();
    }

    await loadClass();
  });

  main.onchange = (event) => {
    if (event.target.matches('input[data-id]')) updateCount();

    // "Set all students to" changes every destination dropdown at once.
    if (event.target.id === 'bulk' && event.target.value !== '__keep') {
      const value = event.target.value === '__leave' ? '' : event.target.value;

      $$('select[data-dest]').forEach((dropdown) => { dropdown.value = value; });
      event.target.value = '__keep';
    }
  };
});
