import { boot } from './app.js';
import { get, put, post, apiBlob } from './api.js';
import { logout } from './auth.js';
import { esc, $, fmt, fmtD, table, confirmBox, toast, safe } from './utils.js';
import { ic } from './icons.js';
import { donut, bars, GRADE_COLORS } from './charts.js';

const ADMIN_ACTIONS = [
  ['userplus', 'Add student', 'students.html?add=1'],
  ['teachers', 'Add teacher', 'teachers.html?add=1'],
  ['assessments', 'Enter scores', 'assessments.html'],
  ['attendance', 'Take attendance', 'attendance.html'],
];

const TEACHER_ACTIONS = [
  ['assessments', 'Enter scores', 'assessments.html'],
  ['attendance', 'Take attendance', 'attendance.html'],
  ['students', 'My students', 'students.html'],
  ['announcements', 'Announcements', 'announcements.html'],
];

function chartCard(title, icon, body, wide = false) {
  return `
    <section class="panel dashboard-panel ${wide ? 'chart-wide' : ''}">
      <h3>${ic(icon)} ${esc(title)}</h3>
      ${body}
    </section>`;
}

function attentionStrip(attention) {
  if (!attention) return '';

  const items = [
    [attention.pendingApprovals, 'Results awaiting approval', 'review.html?tab=pending'],
    [attention.awaitingCompletion, 'Score sheets not submitted', 'review.html'],
    [attention.pendingAttendanceRequests, 'Attendance edit requests', 'attendance.html?tab=requests'],
    [attention.classesWithoutTeachers, 'Classes without teachers', 'overview.html'],
    [attention.subjectsWithoutTeachers, 'Subjects without teachers', 'overview.html'],
  ].filter(([count]) => Number(count) > 0);

  if (!items.length) return '';

  return `
    <section class="dashboard-attention" aria-labelledby="attention-title">
      <div class="dashboard-section-heading">
        <div><span class="dashboard-kicker">FOLLOW-UP</span><h3 id="attention-title">Needs attention</h3></div>
        <span class="tag no">${items.length} item${items.length === 1 ? '' : 's'}</span>
      </div>
      <div class="attention">
        ${items.map(([count, label, href]) => `<a class="alert" href="${href}"><b>${esc(count)}</b><span>${esc(label)}</span><span aria-hidden="true">→</span></a>`).join('')}
      </div>
    </section>`;
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

function statCard(icon, label, value) {
  const displayValue = value == null ? '—' : esc(value);
  return `
    <article class="stat dashboard-stat">
      <div class="si" aria-hidden="true">${ic(icon)}</div>
      <div><b>${displayValue}</b><span class="lb">${esc(label)}</span></div>
    </article>`;
}

boot('dashboard', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';

  const [data, settingsResult, classesResult, announcementsResult] = await Promise.all([
    get('/dashboard'),
    get('/settings').catch(() => null),
    isAdmin ? get('/classes').catch(() => null) : Promise.resolve({ data: [] }),
    get('/announcements', { limit: 3 }).catch(() => null),
  ]);

  // Optional dashboard panels must not make the whole page fail. Keep failed
  // panels distinct from genuinely empty data so the UI never implies success.
  const settings = settingsResult || {};
  const classes = classesResult || { data: [] };
  const announcements = announcementsResult || { data: [] };
  const optionalIssues = [
    !settingsResult ? 'Academic session details could not be loaded.' : '',
    isAdmin && !classesResult ? 'Class distribution is temporarily unavailable.' : '',
    !announcementsResult ? 'Announcements could not be loaded.' : '',
  ].filter(Boolean);

  const stats = data.stats || {};
  const classRows = Array.isArray(classes.data) ? classes.data : [];
  const announcementRows = Array.isArray(announcements.data) ? announcements.data : [];
  const activityRows = Array.isArray(data.recentActivities) ? data.recentActivities : [];
  const assessmentRows = Array.isArray(data.recentAssessments) ? data.recentAssessments : [];
  const assignmentRows = Array.isArray(data.assignments) ? data.assignments : [];
  const academicYear = settings.academicYear || (settingsResult ? 'Academic year not set' : 'Academic year unavailable');
  const currentTerm = settings.currentTerm || (settingsResult ? 'Term not set' : 'Term unavailable');
  const actions = isAdmin ? ADMIN_ACTIONS : TEACHER_ACTIONS;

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

  const charts = [];
  if (isAdmin && Array.isArray(data.studentsByLevel) && data.studentsByLevel.length) {
    charts.push(chartCard('Students by level', 'students', donut(
      data.studentsByLevel.map((row) => ({ label: row.level, value: row.count }))
    )));
  }
  if (Array.isArray(data.studentsByGender) && data.studentsByGender.length) {
    charts.push(chartCard('Students by gender', 'students', donut(
      data.studentsByGender.map((row) => ({ label: row.gender, value: row.count }))
    )));
  }
  if (Array.isArray(data.gradeDistribution) && data.gradeDistribution.length) {
    charts.push(chartCard('Grade distribution', 'assessments', bars(
      data.gradeDistribution.map((row) => ({
        label: `Grade ${row.grade}`,
        value: row.count,
        color: GRADE_COLORS[row.grade],
      }))
    )));
  }
  if (isAdmin && classRows.length) {
    charts.push(chartCard('Students per class', 'classes', bars(
      classRows.map((row) => ({ label: row.name, value: row.studentCount }))
    ), true));
  }

  const today = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date());

  main.innerHTML = `
    <section class="dashboard-welcome" aria-labelledby="dashboard-welcome-title">
      <div>
        <span class="dashboard-kicker">${isAdmin ? 'SCHOOL ADMINISTRATION' : 'TEACHING WORKSPACE'}</span>
        <h2 id="dashboard-welcome-title">${greeting()}, ${esc(user.name)}</h2>
        <p>${isAdmin
          ? 'Here is your school overview. Review important activity and keep the term moving.'
          : 'Here is your teaching overview. Pick up your classes, attendance and assessments.'}</p>
      </div>
      <div class="dashboard-date">
        <span>${esc(today)}</span>
        <strong>${esc(academicYear)} · ${esc(currentTerm)}</strong>
      </div>
    </section>

    ${attentionStrip(data.attention)}

    ${optionalIssues.length ? `<div class="dashboard-data-notice" role="status"><b>Some information is unavailable</b><ul>${optionalIssues.map((issue) => `<li>${esc(issue)}</li>`).join('')}</ul></div>` : ''}

    <section class="dashboard-section" aria-labelledby="overview-title">
      <div class="dashboard-section-heading">
        <div><span class="dashboard-kicker">AT A GLANCE</span><h3 id="overview-title">${isAdmin ? 'School overview' : 'Your teaching overview'}</h3></div>
      </div>
      <div class="cards dashboard-stats">
        ${cards.map(([icon, label, value]) => statCard(icon, label, value)).join('')}
      </div>
    </section>

    <section class="panel dashboard-panel dashboard-tasks" aria-labelledby="tasks-title">
      <div class="dashboard-section-heading">
        <div><span class="dashboard-kicker">GET THINGS DONE</span><h3 id="tasks-title">Common tasks</h3></div>
      </div>
      <p class="mu small">Shortcuts to the tasks ${isAdmin ? 'school administrators' : 'teachers'} use most often.</p>
      ${isAdmin ? `<p class="dashboard-report-action"><button class="btn" id="srpt" data-ic="download" data-busy="Preparing report...">Download school report (PDF)</button></p>` : ''}
      <div class="qa-grid dashboard-quick-actions">
        ${actions.map(([icon, label, href]) => `<a class="qa" href="${href}">${ic(icon)}<span>${esc(label)}</span></a>`).join('')}
      </div>
    </section>

    <section class="panel dashboard-panel" aria-labelledby="announcements-title">
      <div class="dashboard-section-heading">
        <div><span class="dashboard-kicker">SCHOOL UPDATES</span><h3 id="announcements-title">${ic('announcements')} Latest announcements</h3></div>
        <a href="announcements.html">View all</a>
      </div>
      ${!announcementsResult
        ? '<div class="empty dashboard-empty">Announcements are temporarily unavailable. Refresh the page to try again.</div>'
        : announcementRows.length
          ? announcementRows.map((a) => `
              <article class="dashboard-announcement">
                <div><b>${esc(a.title)}</b> ${a.unread ? '<span class="tag">New</span>' : ''}</div>
                <span class="mu small">${esc(a.audienceLabel)} · ${fmtD(a.createdAt)}</span>
              </article>`).join('')
          : '<div class="empty dashboard-empty">There are no announcements yet. New school updates will appear here.</div>'}
    </section>

    ${charts.length ? `<section class="charts dashboard-charts" aria-label="School performance charts">${charts.join('')}</section>` : ''}

    <section class="grid2 dashboard-data-grid">
      <div class="panel dashboard-panel">
        <h3>${ic(isAdmin ? 'activity' : 'classes')} ${isAdmin ? 'Recent activities' : 'My classes and subjects'}</h3>
        ${isAdmin
          ? table(
              [['Who', (l) => esc(l.userName)], ['Action', (l) => esc(l.action)], ['When', (l) => fmt(l.createdAt)]],
              activityRows,
              'No recent activity has been recorded.'
            )
          : table(
              [['Class', (a) => esc(a.className)], ['Subject', (a) => esc(a.subjectName)]],
              assignmentRows,
              'No classes are assigned to your account yet.'
            )}
      </div>

      <div class="panel dashboard-panel">
        <h3>${ic('assessments')} Recent assessment submissions</h3>
        ${table(
          [
            ['Student', (a) => esc(a.studentName)],
            ['Class', (a) => esc(a.className)],
            ['Subject', (a) => esc(a.subjectName)],
            ['Total', (a) => a.total == null ? '—' : esc(a.total)],
            ['Submitted', (a) => fmt(a.updatedAt)],
          ],
          assessmentRows,
          'No assessment submissions are available yet.'
        )}
      </div>
    </section>

    ${isAdmin && settingsResult ? `
      <section class="panel dashboard-panel dashboard-session">
        <div class="dashboard-section-heading">
          <div><span class="dashboard-kicker">SCHOOL CONFIGURATION</span><h3>${ic('calendar')} Academic session</h3></div>
        </div>
        <p class="mu small">Set the active academic year and term used by school workflows.</p>
        <div class="filters dashboard-session-controls">
          <label class="dashboard-inline-field">Academic year<input id="yr" value="${esc(settings.academicYear || '')}" placeholder="e.g. 2026/2027"></label>
          <label class="dashboard-inline-field">Current term<select id="tm" aria-label="Current term">
            ${['First Term', 'Second Term', 'Third Term']
              .map((term) => `<option${term === settings.currentTerm ? ' selected' : ''}>${term}</option>`)
              .join('')}
          </select></label>
          <button class="btn" id="sv" data-ic="save" data-busy="Saving...">Save session</button>
          <span class="sp"></span>
          <button class="btn dn" id="rst" data-ic="refresh">Reset demo data</button>
        </div>
      </section>` : ''}`;

  if (!isAdmin || !settingsResult) return;

  $('#srpt').onclick = safe(async () => {
    const blob = await apiBlob('/school-report/pdf', { year: settings.academicYear, term: settings.currentTerm });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `School report - ${settings.currentTerm} ${settings.academicYear}.pdf`.replace(/[\\\\/:*?"<>|]/g, '-');
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });

  $('#sv').onclick = safe(async () => {
    const year = $('#yr').value.trim();
    if (!year) throw new Error('Enter the academic year before saving.');
    await put('/settings', { ...settings, academicYear: year, currentTerm: $('#tm').value });
    toast('Academic session updated.');
  });

  $('#rst').onclick = safe(async () => {
    const sure = await confirmBox('Reset ALL data to the demo seed? Everything you entered will be lost.');
    if (!sure) return;
    await post('/admin/reset-demo');
    toast('Demo data reset. Signing out...');
    setTimeout(logout, 1200);
  });
});
