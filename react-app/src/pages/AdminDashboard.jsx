import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { savedUser, token, get, put } from '../../../js/api.js';

const GRADE_ROWS = ['A', 'B', 'C', 'D', 'E', 'F'].map(grade => ({ grade, count: 0 }));
const EMPTY_DASHBOARD = {
  stats: { students: 0, teachers: 0, classes: 0, subjects: 0, assessments: 0 },
  studentsByLevel: [],
  studentsByGender: [],
  studentsByClass: [],
  gradeDistribution: GRADE_ROWS,
  recentActivities: [],
  recentAssessments: [],
  attention: { pendingApprovals: 0, awaitingCompletion: 0, classesWithoutTeachers: 0, subjectsWithoutTeachers: 0 },
};

const ACTIONS = [
  ['Add student', '/students', '＋', 'blue'],
  ['Add teacher', '/teachers', '♙', 'green'],
  ['Add class or section', '/classes', '▦', 'violet'],
  ['Enter scores', '/assessments', '✎', 'amber'],
  ['Take attendance', '/attendance', '▣', 'cyan'],
  ['Exam papers', '/exam-papers', '▤', 'blue'],
  ['Announcements', '/announcements', '◉', 'green'],
  ['View reports', '/reports', '▥', 'violet'],
];

function Icon({ name, size = 20 }) {
  const shapes = {
    students: <><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M16 4a4 4 0 0 1 0 8m2 3a5 5 0 0 1 4 5v1"/></>,
    teachers: <><circle cx="12" cy="7" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2M19 8h3m-1.5-1.5v3"/></>,
    classes: <><path d="m3 6 9-4 9 4v12l-9 4-9-4z"/><path d="m3 6 9 4 9-4M12 10v12"/></>,
    subjects: <><path d="M4 4a2 2 0 0 1 2-2h14v18H6a2 2 0 0 0-2 2z"/><path d="M4 4v18m4-14h8"/></>,
    assessments: <><path d="M12 20h9"/><path d="m16 4 4 4L8 20l-4 1 1-4z"/></>,
    chart: <><path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 6-7"/></>,
    check: <><circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7"/></>,
    alert: <><path d="M12 9v4m0 4h.01"/><path d="m10.3 3.9-7.7 13.3A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z"/></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{shapes[name] || shapes.chart}</svg>;
}

function StatCard({ label, value, icon, tone = 'blue' }) {
  const tones = {
    blue: 'bg-blue-50 text-blue-700',
    green: 'bg-emerald-50 text-emerald-700',
    violet: 'bg-violet-50 text-violet-700',
    amber: 'bg-amber-50 text-amber-700',
    cyan: 'bg-cyan-50 text-cyan-700',
  };
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <div className="flex items-center justify-between gap-3"><span className="text-base font-semibold text-slate-600">{label}</span><span className={'grid h-12 w-12 place-items-center rounded-2xl ' + tones[tone]}><Icon name={icon} size={22}/></span></div>
    <p className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl tabular-nums">{Number(value || 0).toLocaleString()}</p>
  </article>;
}

function Panel({ title, subtitle, action, children, className = '' }) {
  return <section className={'min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ' + className}>
    <div className="mb-5 flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-lg font-bold text-slate-900">{title}</h3>{subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div>{action}</div>
    {children}
  </section>;
}

function ChartEmpty({ message }) {
  return <div className="relative flex min-h-52 flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 py-8 text-center">
    <div className="absolute inset-x-6 top-8 space-y-8 opacity-70">{[1,2,3].map(x => <div key={x} className="border-t border-dashed border-slate-200"/>)}</div>
    <span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-white text-slate-400 shadow-sm"><Icon name="chart" size={24}/></span>
    <p className="relative mt-3 max-w-xs text-sm font-semibold text-slate-500">{message}</p>
  </div>;
}

function BarChart({ data, nameKey, valueKey, emptyMessage = 'No records are available for this chart yet.' }) {
  const rows = (Array.isArray(data) ? data : []).map((row, index) => ({
    name: String(row?.[nameKey] ?? 'Other'),
    value: Math.max(0, Number(row?.[valueKey]) || 0),
    key: row?.id || String(row?.[nameKey] ?? index),
  }));
  const max = Math.max(1, ...rows.map(row => row.value));
  if (!rows.length || rows.every(row => row.value === 0)) return <ChartEmpty message={emptyMessage}/>;
  return <div className="space-y-4">{rows.map(row => <div key={row.key} className="grid grid-cols-[minmax(84px,120px)_1fr_42px] items-center gap-3">
    <span className="truncate text-sm font-semibold text-slate-600" title={row.name}>{row.name}</span>
    <div className="h-4 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-700 transition-all duration-700" style={{ width: (row.value / max * 100) + '%' }}/></div>
    <span className="text-right text-sm font-bold tabular-nums text-slate-800">{row.value.toLocaleString()}</span>
  </div>)}</div>;
}

function DonutChart({ data }) {
  const rows = (Array.isArray(data) ? data : []).map(row => ({ name: row.gender || row.name || 'Other', value: Math.max(0, Number(row.count ?? row.value) || 0) })).filter(row => row.value > 0);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  if (!total) return <div className="flex min-h-52 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center"><div className="grid h-32 w-32 place-items-center rounded-full border-[18px] border-slate-200"><div><p className="text-2xl font-extrabold text-slate-500">0</p><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Students</p></div></div><p className="text-sm font-semibold text-slate-500">Gender distribution will appear when student records are added.</p></div>;
  const colors = ['#0b8068', '#d5a32c', '#64748b', '#8b5cf6'];
  let offset = 0;
  const segments = rows.map((row, index) => {
    const dash = row.value / total * 100;
    const item = { ...row, dash, offset, color: colors[index % colors.length] };
    offset += dash;
    return item;
  });
  return <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-around">
    <div className="relative h-40 w-40 shrink-0"><svg viewBox="0 0 42 42" className="h-full w-full -rotate-90"><circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e2e8f0" strokeWidth="6"/>{segments.map((item, i) => <circle key={item.name + i} cx="21" cy="21" r="15.915" fill="transparent" stroke={item.color} strokeWidth="6" strokeDasharray={item.dash + ' ' + (100 - item.dash)} strokeDashoffset={-item.offset}/>)}</svg><div className="absolute inset-0 grid place-items-center text-center"><div><p className="text-3xl font-extrabold text-slate-900">{total.toLocaleString()}</p><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Students</p></div></div></div>
    <div className="w-full max-w-xs space-y-3">{segments.map(item => <div key={item.name} className="flex items-center gap-3 text-sm"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: item.color }}/><span className="text-slate-600">{item.name}</span><strong className="ml-auto tabular-nums text-slate-900">{item.value.toLocaleString()}</strong></div>)}</div>
  </div>;
}

function EmptyRows({ children }) { return <p className="py-8 text-center text-sm font-medium text-slate-500">{children}</p>; }

export default function AdminDashboard() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const isAdmin = user?.role === 'admin';
  const [dashboard, setDashboard] = useState(EMPTY_DASHBOARD);
  const [settings, setSettings] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [year, setYear] = useState('');
  const [term, setTerm] = useState('First Term');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadDashboard = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    setError('');
    const [summaryResult, settingsResult, announcementsResult] = await Promise.allSettled([
      get('/dashboard/'),
      get('/settings'),
      get('/announcements', { limit: 5 }),
    ]);
    const failures = [];

    if (summaryResult.status === 'fulfilled') {
      const summary = summaryResult.value;
      if (summary && typeof summary === 'object' && summary.stats && typeof summary.stats === 'object') {
        setDashboard({
          ...EMPTY_DASHBOARD,
          ...summary,
          stats: { ...EMPTY_DASHBOARD.stats, ...summary.stats },
          studentsByLevel: Array.isArray(summary.studentsByLevel) ? summary.studentsByLevel : [],
          studentsByGender: Array.isArray(summary.studentsByGender) ? summary.studentsByGender : [],
          studentsByClass: Array.isArray(summary.studentsByClass) ? summary.studentsByClass : [],
          gradeDistribution: Array.isArray(summary.gradeDistribution) ? summary.gradeDistribution : GRADE_ROWS,
          recentActivities: Array.isArray(summary.recentActivities) ? summary.recentActivities : [],
          recentAssessments: Array.isArray(summary.recentAssessments) ? summary.recentAssessments : [],
        });
      } else {
        failures.push('The dashboard API returned an unexpected response.');
      }
    } else {
      failures.push(summaryResult.reason?.message || 'Dashboard statistics could not be loaded.');
    }

    if (settingsResult.status === 'fulfilled') {
      const next = settingsResult.value || {};
      setSettings(next);
      setYear(next.academicYear || '');
      setTerm(next.currentTerm || 'First Term');
    } else {
      failures.push('School settings are temporarily unavailable.');
    }

    if (announcementsResult.status === 'fulfilled') {
      const latest = announcementsResult.value;
      setAnnouncements(Array.isArray(latest?.data) ? latest.data : []);
    } else {
      setAnnouncements([]);
      failures.push('Announcements are temporarily unavailable.');
    }

    setError(failures.join(' '));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    loadDashboard();
  }, [navigate, user, loadDashboard]);

  async function saveAcademicSession(event) {
    event.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = { ...settings, academicYear: year.trim(), currentTerm: term };
      const saved = await put('/settings', updated);
      setSettings(saved);
      setNotice('Academic session updated.');
      await loadDashboard({ quiet: true });
    } catch (err) { setError(err.message || 'Could not update the academic session.'); }
    finally { setSaving(false); }
  }

  if (!token() || !user) return null;
  const stats = dashboard.stats || EMPTY_DASHBOARD.stats;
  const cards = (isAdmin
    ? [['students', 'Students', 'students', 'blue'], ['teachers', 'Teachers', 'teachers', 'green'], ['classes', 'Classes', 'classes', 'violet'], ['subjects', 'Subjects', 'subjects', 'amber'], ['assessments', 'Assessments recorded', 'assessments', 'cyan']]
    : [['students', 'My students', 'students', 'blue'], ['classes', 'My classes', 'classes', 'violet'], ['subjects', 'My subjects', 'subjects', 'amber'], ['assessments', 'My assessments', 'assessments', 'cyan']]
  ).filter(([key]) => key in stats);
  const attention = dashboard.attention || EMPTY_DASHBOARD.attention;
  const quickActions = ACTIONS.filter(([, path]) => isAdmin || !['/teachers', '/announcements'].includes(path));

  return <main className="mx-auto max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Dashboard</h1><p className="mt-1 text-base text-slate-500">A clear view of your school's activity and performance.</p></div>{settings && <span className="rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-800">{settings.academicYear} · {settings.currentTerm}</span>}</div>

    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-sm text-amber-900"><span>{error} {dashboard === EMPTY_DASHBOARD ? 'Displayed zero values are placeholders, not confirmed totals.' : ''}</span><button onClick={() => loadDashboard()} className="rounded-lg bg-amber-900 px-4 py-2 font-bold text-white">Retry</button></div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

    {loading ? <div aria-label="Loading dashboard" className="space-y-5">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{[1,2,3,4,5].map(item => <div key={item} className="skeleton-shimmer h-36 rounded-2xl border border-slate-200 bg-white"/>)}</section>
      <section className="grid gap-5 xl:grid-cols-3">{[1,2,3].map(item => <div key={item} className="skeleton-shimmer h-72 rounded-2xl border border-slate-200 bg-white"/>)}</section>
      <section className="grid gap-5 xl:grid-cols-2">{[1,2].map(item => <div key={item} className="skeleton-shimmer h-64 rounded-2xl border border-slate-200 bg-white"/>)}</section>
    </div> : <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{cards.map(([key, label, icon, tone]) => <StatCard key={key} label={label} value={stats[key] ?? 0} icon={icon} tone={tone}/>)}</section>

      {isAdmin && <section id="attention" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Pending approvals', attention.pendingApprovals, 'check'],
          ['Sheets awaiting completion', attention.awaitingCompletion, 'assessments'],
          ['Classes without teachers', attention.classesWithoutTeachers, 'classes'],
          ['Subjects without teachers', attention.subjectsWithoutTeachers, 'alert'],
        ].map(([label, value, icon]) => <article key={label} className="flex items-center gap-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-4"><span className="grid h-12 w-12 place-items-center rounded-xl bg-white text-amber-800"><Icon name={icon}/></span><div><p className="text-2xl font-extrabold text-slate-900">{Number(value || 0).toLocaleString()}</p><p className="text-sm font-semibold text-slate-600">{label}</p></div></article>)}
      </section>}

      <Panel title="Quick access" subtitle="Frequently used school tasks">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-8">{quickActions.map(([label, path, glyph, tone]) => <Link key={label} to={path} className="group flex min-h-28 flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-4 text-center transition hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50"><span className={'grid h-11 w-11 place-items-center rounded-xl text-2xl font-bold ' + (tone === 'green' ? 'bg-emerald-100 text-emerald-800' : tone === 'blue' ? 'bg-blue-100 text-blue-800' : tone === 'amber' ? 'bg-amber-100 text-amber-800' : tone === 'violet' ? 'bg-violet-100 text-violet-800' : 'bg-cyan-100 text-cyan-800')}>{glyph}</span><span className="text-sm font-bold leading-5 text-slate-700 group-hover:text-emerald-900">{label}</span></Link>)}</div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-3">
        {isAdmin && <Panel title="Students by section" subtitle="Current enrolment across your school's sections"><BarChart data={dashboard.studentsByLevel} nameKey="level" valueKey="count" emptyMessage="No students are enrolled in active sections yet."/></Panel>}
        {isAdmin && <Panel title="Students by gender" subtitle="Student profile distribution"><DonutChart data={dashboard.studentsByGender}/></Panel>}
        <Panel title="Grade distribution" subtitle="Assessment results for the current academic session and term"><BarChart data={dashboard.gradeDistribution} nameKey="grade" valueKey="count" emptyMessage="No assessment results have been recorded for this period."/></Panel>
      </div>

      {isAdmin && <Panel title="Students by class" subtitle="Enrolment across active classes"><BarChart data={dashboard.studentsByClass} nameKey="className" valueKey="count" emptyMessage="No students are enrolled in active classes yet."/></Panel>}

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Latest announcements" subtitle="Recent school messages" action={<Link to="/announcements" className="text-sm font-bold text-emerald-700 hover:underline">View all</Link>}>
          {announcements.length ? <div className="divide-y divide-slate-100">{announcements.slice(0,5).map(item => <article key={item.id || item.title} className="py-3 first:pt-0 last:pb-0"><p className="text-base font-bold text-slate-800">{item.title}</p><p className="mt-1 text-sm text-slate-500">{item.audienceLabel || 'School community'}{item.createdAt ? ' · ' + new Date(item.createdAt).toLocaleDateString() : ''}</p></article>)}</div> : <EmptyRows>No announcements have been posted yet.</EmptyRows>}
        </Panel>
        <Panel title="Academic session" subtitle="Current school calendar">
          {isAdmin ? <form onSubmit={saveAcademicSession} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold text-slate-600">Academic year<input value={year} onChange={event => setYear(event.target.value)} required pattern="\d{4}/\d{4}" placeholder="2026/2027" className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100"/></label><label className="text-sm font-bold text-slate-600">Current term<select value={term} onChange={event => setTerm(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100">{['First Term','Second Term','Third Term'].map(value => <option key={value}>{value}</option>)}</select></label><button disabled={saving} className="rounded-xl bg-emerald-700 px-4 py-3 text-base font-bold text-white hover:bg-emerald-800 disabled:opacity-60 sm:col-span-2">{saving ? 'Saving…' : 'Save academic session'}</button></form> : <p className="text-base text-slate-500">Your academic session is managed by a school administrator.</p>}
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Recent activity" subtitle="Latest actions recorded in your school">
          {dashboard.recentActivities.length ? <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm"><thead className="text-slate-500"><tr><th className="pb-3 font-bold">Who</th><th className="pb-3 font-bold">Action</th><th className="pb-3 font-bold">When</th></tr></thead><tbody className="divide-y divide-slate-100">{dashboard.recentActivities.map((item,index) => <tr key={item.id || index}><td className="py-3 font-semibold text-slate-700">{item.userName || 'User'}</td><td className="py-3 text-slate-600">{item.action || item.details || 'Activity'}</td><td className="whitespace-nowrap py-3 text-slate-500">{item.createdAt ? new Date(item.createdAt).toLocaleString() : '—'}</td></tr>)}</tbody></table></div> : <EmptyRows>No recent activity is available.</EmptyRows>}
        </Panel>
        <Panel title="Recent assessment submissions" subtitle="Latest scores entered">
          {dashboard.recentAssessments.length ? <div className="overflow-x-auto"><table className="w-full min-w-[460px] text-left text-sm"><thead className="text-slate-500"><tr><th className="pb-3 font-bold">Student</th><th className="pb-3 font-bold">Class</th><th className="pb-3 font-bold">Subject</th><th className="pb-3 text-right font-bold">Total</th></tr></thead><tbody className="divide-y divide-slate-100">{dashboard.recentAssessments.map((item,index) => <tr key={item.id || index}><td className="py-3 font-semibold text-slate-700">{item.studentName || '—'}</td><td className="py-3 text-slate-600">{item.className || '—'}</td><td className="py-3 text-slate-600">{item.subjectName || '—'}</td><td className="py-3 text-right font-bold tabular-nums text-slate-800">{Number(item.total || 0)}</td></tr>)}</tbody></table></div> : <EmptyRows>No assessment submissions are available.</EmptyRows>}
        </Panel>
      </div>
    </>}

    <footer className="pb-4 text-center text-sm text-slate-400">Nextech SMS · Your school's records remain protected by its authenticated account.</footer>
  </main>;
}
