import { boot } from './app.js';
import { get, put, post, apiBlob } from './api.js';
import { logout } from './auth.js';
import { esc, $, fmt, fmtD, table, confirmBox, toast, safe } from './utils.js';
import { ic } from './icons.js';
import { donut, bars, GRADE_COLORS } from './charts.js';


const ADMIN_ACTIONS = [
  ['userplus', 'Add student', 'students.html?add=1'],
  ['teachers', 'Add teacher', 'teachers.html?add=1'],
  ['classes', 'Add class', 'classes.html?add=1'],
  ['assessments', 'Enter scores', 'assessments.html'],
  ['attendance', 'Attendance', 'attendance.html'],
  ['exams', 'Exam questions', 'exams.html'],
  ['announcements', 'Post announcement', 'announcements.html?new=1'],
  ['reports', 'Report cards', 'reports.html'],
  ['admins', 'Add admin', 'admins.html?add=1'],
  ['activity', 'Activity log', 'activity.html'],
];

const TEACHER_ACTIONS = [
  ['assessments', 'Enter scores', 'assessments.html'],
  ['attendance', 'Attendance', 'attendance.html'],
  ['exams', 'Exam questions', 'exams.html'],
  ['announcements', 'Announcements', 'announcements.html'],
  ['students', 'My students', 'students.html'],
  ['reports', 'Report cards', 'reports.html'],
  ['activity', 'My activity', 'activity.html'],
];


function chartCard(title, icon, body, wide = false) {
  return `
    <div class="panel ${wide ? 'chart-wide' : ''}">
      <h3>${ic(icon)} ${esc(title)}</h3>
      ${body}
    </div>`;
}


// A short list of things an administrator should look at (only shows what needs attention).
function attentionStrip(attention) {
  if (!attention) return '';

  const items = [
    [attention.pendingApprovals, 'Results awaiting approval', 'review.html?tab=pending'],
    [attention.awaitingCompletion, 'Score sheets not submitted', 'review.html'],
    [attention.pendingAttendanceRequests, 'Attendance edit requests', 'attendance.html?tab=requests'],
    [attention.classesWithoutTeachers, 'Classes without teachers', 'overview.html'],
    [attention.subjectsWithoutTeachers, 'Subjects without teachers', 'overview.html'],
  ].filter(([count]) => count > 0);

  if (items.length === 0) return '';

  return `
    <h3 style="margin:0 0 8px">Needs attention</h3>
    <div class="attention">
      ${items.map(([count, label, href]) => `<a class="alert" href="${href}"><b>${count}</b><span>${label}</span></a>`).join('')}
    </div>`;
}


boot('dashboard', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';

  const [data, settings, classes, announcements] = await Promise.all([
    get('/dashboard'),
    get('/settings'),
    isAdmin ? get('/classes') : Promise.resolve({ data: [] }),
    get('/announcements', { limit: 3 }).catch(() => ({ data: [] })),
  ]);

  const stats = data.stats;

  // ---------- Statistic cards ----------
  const cards = isAdmin
    ? [
        ['students', 'Students', stats.students],
        ['teachers', 'Teachers', stats.teachers],
        ['classes', 'Classes', stats.classes],
        ['subjects', 'Subjects', stats.subjects],
        ['assessments', 'Assessments submitted', stats.assessments],
      ]
    : [
        ['classes', 'My classes', stats.classes],
        ['subjects', 'My subjects', stats.subjects],
        ['students', 'My students', stats.students],
        ['assessments', 'Assessments submitted', stats.assessments],
      ];

  const actions = isAdmin ? ADMIN_ACTIONS : TEACHER_ACTIONS;

  // ---------- Charts (all built from API data) ----------
  const charts = [];

  if (isAdmin && data.studentsByLevel) {
    charts.push(chartCard('Students by level', 'students', donut(
      data.studentsByLevel.map((row) => ({ label: row.level, value: row.count }))
    )));
  }

  if (data.studentsByGender) {
    charts.push(chartCard('Students by gender', 'students', donut(
      data.studentsByGender.map((row) => ({ label: row.gender, value: row.count }))
    )));
  }

  if (data.gradeDistribution) {
    charts.push(chartCard('Grade distribution', 'assessments', bars(
      data.gradeDistribution.map((row) => ({
        label: `Grade ${row.grade}`,
        value: row.count,
        color: GRADE_COLORS[row.grade],
      }))
    )));
  }

  if (isAdmin && classes.data.length > 0) {
    charts.push(chartCard('Students per class', 'classes', bars(
      classes.data.map((row) => ({ label: row.name, value: row.studentCount }))
    ), true));
  }

  // ---------- Page ----------
  main.innerHTML = `
    <div class="bar">
      <h2>Welcome, ${esc(user.name)}</h2>
      <span class="sp"></span>
      <span class="mu">${esc(settings.academicYear)} &middot; ${esc(settings.currentTerm)}</span>
    </div>

    ${attentionStrip(data.attention)}

    <div class="cards">
      ${cards.map(([icon, label, value]) => `
        <div class="stat">
          <div class="si">${ic(icon)}</div>
          <div><b>${value ?? 0}</b><span class="lb">${label}</span></div>
        </div>`).join('')}
    </div>

    <div class="panel" style="margin-bottom:14px">
      <h3>${ic('zap')} Quick access</h3>
      ${isAdmin ? `<p style="margin:0 0 14px">
        <button class="btn" id="srpt" data-ic="download" data-busy="Preparing report...">Download school report (PDF)</button>
      </p>` : ''}
      <div class="qa-grid">
        ${actions.map(([icon, label, href]) => `<a class="qa" href="${href}">${ic(icon)}<span>${label}</span></a>`).join('')}
      </div>
    </div>

    <div class="panel" style="margin-bottom:14px">
      <h3>${ic('announcements')} Latest announcements</h3>
      ${announcements.data.length
        ? announcements.data.map((a) => `
            <p style="margin:8px 0">
              <b>${esc(a.title)}</b> ${a.unread ? '<span class="tag">New</span>' : ''}<br>
              <span class="mu small">${esc(a.audienceLabel)} &middot; ${fmtD(a.createdAt)}</span>
            </p>`).join('')
        : '<p class="mu">No announcements yet.</p>'}
      <a href="announcements.html">View all announcements</a>
    </div>

    ${charts.length ? `<div class="charts">${charts.join('')}</div>` : ''}

    <div class="grid2">
      <div class="panel">
        <h3>${ic(isAdmin ? 'activity' : 'classes')} ${isAdmin ? 'Recent activities' : 'My classes and subjects'}</h3>
        ${isAdmin
          ? table(
              [['Who', (l) => esc(l.userName)], ['Action', (l) => esc(l.action)], ['When', (l) => fmt(l.createdAt)]],
              data.recentActivities
            )
          : table(
              [['Class', (a) => esc(a.className)], ['Subject', (a) => esc(a.subjectName)]],
              data.assignments,
              'No classes assigned yet.'
            )}
      </div>

      <div class="panel">
        <h3>${ic('assessments')} Recent assessment submissions</h3>
        ${table(
          [
            ['Student', (a) => esc(a.studentName)],
            ['Class', (a) => esc(a.className)],
            ['Subject', (a) => esc(a.subjectName)],
            ['Total', (a) => a.total],
            ['Submitted', (a) => fmt(a.updatedAt)],
          ],
          data.recentAssessments
        )}
      </div>
    </div>

    ${isAdmin ? `
      <div class="panel" style="margin-top:14px">
        <h3>${ic('refresh')} Academic session</h3>
        <div class="filters" style="margin-bottom:0">
          <input id="yr" value="${esc(settings.academicYear)}" size="10" aria-label="Academic year">
          <select id="tm" aria-label="Current term">
            ${['First Term', 'Second Term', 'Third Term']
              .map((term) => `<option${term === settings.currentTerm ? ' selected' : ''}>${term}</option>`)
              .join('')}
          </select>
          <button class="btn" id="sv" data-ic="save" data-busy="Saving...">Save session</button>
          <span class="sp"></span>
          <button class="btn dn" id="rst" data-ic="refresh">Reset demo data</button>
        </div>
      </div>` : ''}`;

  if (!isAdmin) return;

  // Whole-school summary report for the current session and term
  $('#srpt').onclick = safe(async () => {
    const blob = await apiBlob('/school-report/pdf', { year: settings.academicYear, term: settings.currentTerm });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `School report - ${settings.currentTerm} ${settings.academicYear}.pdf`.replace(/[\\/:*?"<>|]/g, '-');
    document.body.append(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });

  $('#sv').onclick = safe(async () => {
    await put('/settings', { ...settings, academicYear: $('#yr').value.trim(), currentTerm: $('#tm').value });
    toast('Session updated.');
  });

  $('#rst').onclick = safe(async () => {
    const sure = await confirmBox('Reset ALL data to the demo seed? Everything you entered will be lost.');

    if (!sure) return;

    await post('/admin/reset-demo');
    toast('Demo data reset. Signing out...');
    setTimeout(logout, 1200);
  });
});
