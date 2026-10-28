import { boot } from './app.js';
import { get } from './api.js';
import { esc, table } from './utils.js';

// Needs attention: what an administrator should look at.
boot('overview', ['admin'], async (main) => {
  const [attention, coverage] = await Promise.all([get('/overview/attention'), get('/overview/coverage')]);

  const card = (count, label, href) => `
    <a href="${href}" class="${count > 0 ? 'alert' : ''}">
      <b>${count}</b><span>${label}</span>
    </a>`;

  const problems = (c) => [
    c.noClassTeacher ? '<span class="tag no">No class teacher</span>' : '',
    c.noSubjectTeachers ? '<span class="tag warn">No subject teachers</span>' : '',
  ].join(' ');

  main.innerHTML = `
    <div class="bar">
      <h2>Needs attention</h2>
      <span class="sp"></span>
      <span class="mu">${esc(attention.year)} &middot; ${esc(attention.term)}</span>
    </div>

    <div class="attention">
      ${card(attention.pendingApprovals, 'Results awaiting approval', 'review.html?tab=pending')}
      ${card(attention.awaitingCompletion, 'Score sheets not submitted', 'review.html')}
      ${card(attention.pendingAttendanceRequests, 'Attendance edit requests', 'attendance.html?tab=requests')}
      ${card(attention.classesWithoutTeachers, 'Classes without teachers', '#classes')}
      ${card(attention.subjectsWithoutTeachers, 'Subjects without teachers', '#subjects')}
      ${card(attention.pairsWithoutTeachers, 'Class subjects without a teacher', '#pairs')}
    </div>

    <div class="panel" id="classes" style="margin-bottom:14px">
      <h3>Classes without assigned teachers</h3>
      <p class="mu small" style="margin-top:0">A class needs a class teacher (set on the Classes page) and teachers for its subjects (set on the Teachers page).</p>
      ${table(
        [
          ['Class', (c) => esc(c.name)],
          ['Level', (c) => esc(c.level)],
          ['Problem', problems],
          ['', () => '<a class="btn ghost sm" href="classes.html">Classes</a> <a class="btn ghost sm" href="teachers.html">Teachers</a>'],
        ],
        coverage.classes,
        'Every class has a class teacher and subject teachers.'
      )}
    </div>

    <div class="panel" id="subjects" style="margin-bottom:14px">
      <h3>Subjects without assigned teachers</h3>
      <p class="mu small" style="margin-top:0">Subjects that nobody teaches in any class this session (${esc(coverage.year)}).</p>
      ${table(
        [
          ['Subject', (s) => esc(s.name)],
          ['Code', (s) => esc(s.code || '-')],
          ['Offered in', (s) => (s.notOffered ? '<span class="tag muted">Not offered by any class</span>' : `${s.classesOffered} class(es)`)],
        ],
        coverage.subjects,
        'Every subject has at least one teacher.'
      )}
    </div>

    <div class="panel" id="pairs">
      <h3>Class subjects without a teacher</h3>
      <p class="mu small" style="margin-top:0">A subject that a class offers but nobody is assigned to teach in that class.</p>
      ${table(
        [
          ['Class', (p) => esc(p.className)],
          ['Subject', (p) => esc(p.subjectName)],
          ['', () => '<a class="btn ghost sm" href="teachers.html">Assign a teacher</a>'],
        ],
        coverage.pairs,
        'Every class subject has a teacher.'
      )}
    </div>`;
});
