import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clearSession, savedUser, token, get, post, put } from '../../../js/api.js';

const NAV_GROUPS = [
  { title: 'Overview', links: [['Dashboard', '/dashboard', 'grid'], ['Needs attention', '/dashboard#attention', 'alert']] },
  { title: 'People and classes', links: [['Students', '/students', 'users'], ['Teachers', '/teachers', 'teacher'], ['Classes', '/classes', 'class'], ['Subjects', '/subjects', 'book'], ['Promotions', '/promotions', 'trend']] },
  { title: 'Teaching and learning', links: [['Assessments', '/assessments', 'edit'], ['Results review', '/results-review', 'check'], ['Attendance', '/attendance', 'calendar'], ['Exam papers', '/exam-papers', 'file'], ['Reports', '/reports', 'chart']] },
  { title: 'Communication', links: [['Announcements', '/announcements', 'megaphone'], ['SMS', '/sms', 'message']] },
  { title: 'Workspace', links: [['Activity log', '/activity', 'activity'], ['Administrators', '/administrators', 'shield'], ['Settings', '/settings', 'settings'], ['Subscriptions', '/subscriptions', 'layers']] },
];

const QUICK_ACTIONS = [
  ['Add student', '/students', 'user-plus'], ['Add teacher', '/teachers', 'teacher'],
  ['Add class', '/classes', 'class'], ['Enter scores', '/assessments', 'edit'],
  ['Take attendance', '/attendance', 'calendar'], ['Exam questions', '/exam-papers', 'file'],
  ['Post announcement', '/announcements', 'megaphone'], ['View reports', '/reports', 'chart'],
  ['Add administrator', '/administrators', 'shield'], ['Activity log', '/activity', 'activity'],
];

function Icon({ name, size = 18, className = '' }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    alert: <><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z"/></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></>,
    teacher: <><circle cx="12" cy="7" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2M19 8h3M20.5 6.5v3"/></>,
    class: <><path d="M3 5.5 12 2l9 3.5v13L12 22l-9-3.5z"/><path d="m3 5.5 9 4 9-4M12 9.5V22"/></>,
    book: <><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 4.5v17M8 6h8"/></>,
    trend: <><path d="m3 17 6-6 4 4 8-9"/><path d="M15 6h6v6"/></>,
    edit: <><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></>,
    check: <><path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="10"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,
    chart: <><path d="M3 3v18h18"/><path d="m8 15 4-5 4 3 5-7"/></>,
    megaphone: <><path d="m3 11 18-5v12L3 13z"/><path d="m8 14 2 7h4l-2-8M21 10v4"/></>,
    message: <><path d="M21 11.5a8.5 8.5 0 0 1-9 8.5 9.4 9.4 0 0 1-4-.9L3 21l1.9-4.4A8 8 0 0 1 3 11.5 8.5 8.5 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5Z"/></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4"/></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z"/></>,
    layers: <><path d="m12 2 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5M3 17l9 5 9-5"/></>,
    'user-plus': <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M19 8v6M16 11h6"/></>,
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
    moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16"/></>,
    close: <><path d="m18 6-12 12M6 6l12 12"/></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></>,
    refresh: <><path d="M20 7v5h-5"/><path d="M20 12a8 8 0 1 1-2.3-5.7L20 9"/></>,
  };
  return <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.grid}</svg>;
}

function StatCard({ label, value, icon, accent = 'blue', detail }) {
  const tones = { blue: 'bg-blue-50 text-blue-700', green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700', violet: 'bg-violet-50 text-violet-700', cyan: 'bg-cyan-50 text-cyan-700' };
  return <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex items-center justify-between gap-3"><span className="text-[15px] font-medium text-slate-600">{label}</span><span className={'grid h-10 w-10 shrink-0 place-items-center rounded-xl ' + tones[accent]}><Icon name={icon} size={19}/></span></div>
    <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{Number(value || 0).toLocaleString()}</p>
    {detail && <p className="mt-1 text-xs text-slate-400">{detail}</p>}
  </article>;
}

function Panel({ title, subtitle, action, children, className = '' }) {
  return <section className={'min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ' + className}>
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-base font-bold text-slate-900">{title}</h3>{subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}</div>{action}</div>
    {children}
  </section>;
}

function BarChart({ data, nameKey, valueKey, color = '#0f766e', emptyMessage = 'No chart data is available for this period.' }) {
  const rows = (Array.isArray(data) ? data : []).filter((row) => Number(row?.[valueKey]) >= 0);
  const hasPositiveValues = rows.some((row) => Number(row[valueKey]) > 0);
  if (!rows.length || !hasPositiveValues) return <div className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl bg-slate-50 px-4 py-7 text-center"><span className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-400"><Icon name="chart" size={21}/></span><p className="max-w-xs text-sm font-medium text-slate-500">{emptyMessage}</p></div>;
  const max = Math.max(1, ...rows.map((row) => Number(row[valueKey]) || 0));
  return <div className="space-y-3">{rows.map((row, index) => {
    const value = Number(row[valueKey]) || 0;
    return <div key={String(row[nameKey] ?? index)} className="grid grid-cols-[minmax(68px,92px)_1fr_34px] items-center gap-2 text-xs">
      <span className="truncate font-medium text-slate-600">{row[nameKey] ?? 'Other'}</span>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full transition-all duration-700" style={{ width: (value / max * 100) + '%', backgroundColor: color }}/></div>
      <span className="text-right font-semibold tabular-nums text-slate-700">{value}</span>
    </div>;
  })}</div>;
}

function DonutChart({ data }) {
  const rows = (Array.isArray(data) ? data : []).map((row) => ({ name: row.gender || row.name || 'Other', value: Number(row.count ?? row.value) || 0 })).filter((row) => row.value > 0);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  if (!total) return <div className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl bg-slate-50 px-4 py-7 text-center"><span className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-400"><Icon name="chart" size={21}/></span><p className="text-sm font-medium text-slate-500">Student gender data will appear here when students are registered.</p></div>;
  const colors = ['#0f766e', '#e0a526', '#64748b', '#8b5cf6'];
  let offset = 0;
  const segments = rows.map((row, index) => {
    const dash = row.value / total * 100;
    const segment = { ...row, dash, offset, color: colors[index % colors.length] };
    offset += dash;
    return segment;
  });
  return <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-around">
    <div className="relative h-36 w-36 shrink-0"><svg viewBox="0 0 42 42" className="h-full w-full -rotate-90"><circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e2e8f0" strokeWidth="6"/>{segments.map((segment) => <circle key={segment.name} cx="21" cy="21" r="15.915" fill="transparent" stroke={segment.color} strokeWidth="6" strokeDasharray={segment.dash + ' ' + (100 - segment.dash)} strokeDashoffset={-segment.offset}/>)}</svg><div className="absolute inset-0 grid place-items-center text-center"><div><p className="text-2xl font-bold text-slate-900">{total.toLocaleString()}</p><p className="text-[10px] uppercase tracking-wide text-slate-400">Students</p></div></div></div>
    <div className="space-y-2">{segments.map((segment) => <div key={segment.name} className="flex items-center gap-2 text-xs"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: segment.color }}/><span className="text-slate-600">{segment.name}</span><strong className="ml-auto pl-3 tabular-nums text-slate-800">{segment.value.toLocaleString()}</strong></div>)}</div>
  </div>;
}

function EmptyRows({ children }) { return <p className="py-6 text-center text-sm text-slate-400">{children}</p>; }

export default function AdminDashboard() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const [dashboard, setDashboard] = useState(null);
  const [settings, setSettings] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [year, setYear] = useState('');
  const [term, setTerm] = useState('First Term');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('ss_theme') === 'dark');

  async function loadDashboard({ quiet = false } = {}) {
    if (quiet) setRefreshing(true); else setLoading(true);
    setError('');

    // These panels are independent. A failed announcements/settings request
    // must not discard valid school statistics (or vice versa).
    const [summaryResult, settingsResult, announcementsResult] = await Promise.allSettled([
      get('/dashboard/'),
      get('/settings'),
      get('/announcements', { limit: 5 }),
    ]);
    const failures = [];

    if (summaryResult.status === 'fulfilled') {
      const summary = summaryResult.value;
      if (summary && typeof summary === 'object' && summary.stats && typeof summary.stats === 'object') {
        setDashboard(summary);
      } else {
        failures.push('Dashboard data returned an unexpected response.');
      }
    } else {
      failures.push(summaryResult.reason?.message || 'School statistics could not be loaded.');
    }

    if (settingsResult.status === 'fulfilled') {
      const schoolSettings = settingsResult.value || {};
      setSettings(schoolSettings);
      setYear(schoolSettings.academicYear || '');
      setTerm(schoolSettings.currentTerm || 'First Term');
    } else {
      failures.push('School settings could not be loaded.');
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
    setRefreshing(false);
  }

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return undefined; }
    loadDashboard();
    return undefined;
  }, [navigate, user]);

  function toggleTheme() {
    const next = darkMode ? 'light' : 'dark';
    localStorage.setItem('ss_theme', next);
    document.documentElement.dataset.theme = next;
    setDarkMode(next === 'dark');
  }

  async function signOut() {
    try { await post('/auth/logout'); } catch { /* Local sign-out must still work. */ }
    clearSession();
    navigate('/login', { replace: true });
  }

  async function saveAcademicSession(event) {
    event.preventDefault();
    if (!settings) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const updated = { ...settings, academicYear: year.trim(), currentTerm: term };
      const saved = await put('/settings', updated);
      setSettings(saved);
      setNotice('Academic session updated.');
      await loadDashboard({ quiet: true });
    } catch (err) {
      setError(err.message || 'Could not update the academic session.');
    } finally { setSaving(false); }
  }

  if (!token() || !user) return null;
  const isAdmin = user.role === 'admin';
  const stats = dashboard?.stats || {};
  const cards = (isAdmin
    ? [['students', 'Students', 'users', 'blue'], ['teachers', 'Teachers', 'teacher', 'green'], ['classes', 'Classes', 'class', 'violet'], ['subjects', 'Subjects', 'book', 'amber'], ['assessments', 'Assessments recorded', 'edit', 'cyan']]
    : [['students', 'My students', 'users', 'blue'], ['classes', 'My classes', 'class', 'violet'], ['subjects', 'My subjects', 'book', 'amber'], ['assessments', 'Assessments', 'edit', 'cyan']]
  ).filter(([key]) => key in stats);
  const attention = dashboard?.attention || {};
  const navGroups = isAdmin ? NAV_GROUPS : NAV_GROUPS.filter((group) => !['Communication', 'Workspace'].includes(group.title)).map((group) => ({ ...group, links: group.links.filter(([label]) => !['Teachers', 'Promotions', 'Results review'].includes(label)) }));
  const quickActions = QUICK_ACTIONS.filter(([, path, ]) => isAdmin || !['/teachers', '/administrators'].includes(path));

  return <div className="min-h-screen bg-slate-100 text-slate-900">
    {menuOpen && <button type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"/>}
    <aside className={'fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-[#0B2D6B] text-white shadow-xl transition-transform duration-300 lg:translate-x-0 ' + (menuOpen ? 'translate-x-0' : '-translate-x-full')}>
      <div className="flex h-20 items-center justify-between border-b border-white/10 px-5">
        <Link to="/dashboard" className="flex items-center gap-3" onClick={() => setMenuOpen(false)}><span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-lg font-extrabold text-white">N</span><span><strong className="block text-sm tracking-wide">NEXTECH SMS</strong><small className="text-[10px] uppercase tracking-[.18em] text-emerald-200">School workspace</small></span></Link>
        <button onClick={() => setMenuOpen(false)} className="rounded-lg p-2 text-white/70 hover:bg-white/10 lg:hidden" aria-label="Close menu"><Icon name="close"/></button>
      </div>
      <nav aria-label="Main navigation" className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-5">
        {navGroups.map((group) => <div key={group.title}><p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[.14em] text-emerald-200/60">{group.title}</p><div className="space-y-1">{group.links.map(([label, path, icon]) => {
          const active = path === '/dashboard';
          return <Link key={path} to={path} onClick={() => setMenuOpen(false)} className={'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition ' + (active ? 'bg-emerald-700 font-semibold text-white shadow-sm' : 'text-emerald-50/75 hover:bg-white/10 hover:text-white')}><Icon name={icon} size={19}/><span>{label}</span>{label === 'Needs attention' && Number(attention.awaitingCompletion || 0) > 0 && <span className="ml-auto rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-amber-950">{attention.awaitingCompletion}</span>}</Link>;
        })}</div></div>)}
      </nav>
      <div className="border-t border-white/10 p-4">
        <p className="truncate text-sm font-semibold">{user.name || 'User'}</p><p className="mt-0.5 text-xs capitalize text-emerald-200/70">{user.role || 'Member'}</p>
        <div className="mt-3 flex gap-2"><Link to="/account" className="flex-1 rounded-lg px-2 py-2 text-xs text-emerald-100/80 hover:bg-white/10">My account</Link><button onClick={signOut} className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-emerald-100/80 hover:bg-white/10"><Icon name="logout" size={14}/> Sign out</button></div>
      </div>
    </aside>

    <div className="min-h-screen lg:pl-64">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex h-[72px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3"><button onClick={() => setMenuOpen(true)} aria-label="Open navigation" className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"><Icon name="menu"/></button><div className="min-w-0"><h1 className="truncate text-lg font-bold text-slate-900 sm:text-xl">{settings?.shortName || settings?.schoolName || 'Nextech SMS'}</h1></div></div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3"><span className="hidden text-right sm:block"><strong className="block text-sm">{user.name || 'User'}</strong><small className="capitalize text-slate-500">{user.role || 'Member'}</small></span><button onClick={toggleTheme} aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'} className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50"><Icon name={darkMode ? 'sun' : 'moon'}/></button></div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Dashboard</h2></div>{settings && <span className="rounded-full border border-emerald-100 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 sm:text-sm">{settings.academicYear} · {settings.currentTerm}</span>}</div>

        {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><span>{error}</span><button onClick={() => loadDashboard()} className="font-semibold underline">Try again</button></div>}
        {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

        {loading ? <div aria-label="Loading dashboard" className="space-y-5 animate-pulse">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{[1,2,3,4,5].map((item) => <div key={item} className="h-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="h-4 w-2/5 rounded bg-slate-200"/><div className="mt-6 h-8 w-1/3 rounded bg-slate-200"/><div className="mt-3 h-3 w-1/2 rounded bg-slate-100"/></div>)}</section>
          <section className="grid gap-5 xl:grid-cols-3">{[1,2,3].map((item) => <div key={item} className="h-64 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="h-5 w-2/5 rounded bg-slate-200"/><div className="mt-8 h-36 rounded-xl bg-slate-100"/></div>)}</section>
          <section className="grid gap-5 xl:grid-cols-2">{[1,2].map((item) => <div key={item} className="h-56 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="h-5 w-1/3 rounded bg-slate-200"/><div className="mt-7 space-y-4">{[1,2,3].map((line) => <div key={line} className="h-4 rounded bg-slate-100"/>)}</div></div>)}</section>
        </div> : dashboard ? <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{cards.map(([key, label, icon, accent]) => <StatCard key={key} label={label} value={stats[key]} icon={icon} accent={accent}/>)}</section>

          {isAdmin && <section id="attention" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[['Pending approvals', attention.pendingApprovals, 'check'], ['Sheets awaiting completion', attention.awaitingCompletion, 'edit'], ['Classes without teachers', attention.classesWithoutTeachers, 'class'], ['Subjects without teachers', attention.subjectsWithoutTeachers, 'alert']].map(([label, value, icon]) => <div key={label} className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-amber-700"><Icon name={icon}/></span><div><p className="text-2xl font-bold text-slate-900">{Number(value || 0).toLocaleString()}</p><p className="text-xs font-medium text-slate-600">{label}</p></div></div>)}
          </section>}

          <Panel title="Quick access" subtitle="Common school tasks"><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-10">{quickActions.map(([label, path, icon]) => <Link key={label} to={path} className="group flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-2 py-3 text-center transition hover:border-emerald-200 hover:bg-emerald-50"><span className="text-emerald-700 transition group-hover:scale-110"><Icon name={icon} size={21}/></span><span className="text-[13px] font-semibold leading-5 text-slate-700 group-hover:text-emerald-800">{label}</span></Link>)}</div></Panel>

          <div className="grid gap-5 xl:grid-cols-3">
            {isAdmin && <Panel title="Students by level" subtitle="Current student distribution"><BarChart data={dashboard.studentsByLevel} nameKey="level" valueKey="count" emptyMessage="No students are enrolled in the school sections yet."/></Panel>}
            {isAdmin && <Panel title="Students by gender" subtitle="Student profile breakdown"><DonutChart data={dashboard.studentsByGender}/></Panel>}
            <Panel title="Grade distribution" subtitle="Assessment grades in the current academic session"><BarChart data={dashboard.gradeDistribution} nameKey="grade" valueKey="count" color="#d49a24" emptyMessage="No assessment results have been recorded for this academic period."/></Panel>
          </div>

          {isAdmin && <Panel title="Students by class" subtitle="Active student enrolment by class"><BarChart data={dashboard.studentsByClass} nameKey="className" valueKey="count" color="#0b5d50" emptyMessage="No students are enrolled in active classes yet."/></Panel>}

          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="Latest announcements" subtitle="Recent messages from your school" action={<Link to="/announcements" className="text-xs font-semibold text-emerald-700 hover:underline">View all</Link>}>
              {announcements.length ? <div className="divide-y divide-slate-100">{announcements.slice(0,5).map((item) => <div key={item.id || item.title} className="py-3 first:pt-0 last:pb-0"><p className="font-semibold text-slate-800">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.audienceLabel || 'School community'}{item.createdAt ? ' · ' + new Date(item.createdAt).toLocaleDateString() : ''}</p></div>)}</div> : <EmptyRows>No announcements have been posted yet.</EmptyRows>}
            </Panel>
            <Panel title="Academic session" subtitle="Current school calendar">
              {isAdmin ? <form onSubmit={saveAcademicSession} className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Academic year<input value={year} onChange={(event) => setYear(event.target.value)} required pattern="\\d{4}/\\d{4}" placeholder="2026/2027" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100"/></label><label className="text-xs font-semibold text-slate-600">Current term<select value={term} onChange={(event) => setTerm(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100">{['First Term','Second Term','Third Term'].map((value) => <option key={value}>{value}</option>)}</select></label><button disabled={saving} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 sm:col-span-2">{saving ? 'Saving…' : 'Save academic session'}</button></form> : <p className="text-sm text-slate-500">Your current academic session is managed by a school administrator.</p>}
            </Panel>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="Recent activity" subtitle="Latest actions recorded in your school">
              {Array.isArray(dashboard.recentActivities) && dashboard.recentActivities.length ? <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-left text-xs"><thead className="text-slate-400"><tr><th className="pb-2 font-semibold">Who</th><th className="pb-2 font-semibold">Action</th><th className="pb-2 font-semibold">When</th></tr></thead><tbody className="divide-y divide-slate-100">{dashboard.recentActivities.map((item, index) => <tr key={item.id || index}><td className="py-2.5 font-medium text-slate-700">{item.userName || 'User'}</td><td className="py-2.5 text-slate-600">{item.action || item.details || 'Activity'}</td><td className="whitespace-nowrap py-2.5 text-slate-500">{item.createdAt ? new Date(item.createdAt).toLocaleString() : '—'}</td></tr>)}</tbody></table></div> : <EmptyRows>No recent activity is available.</EmptyRows>}
            </Panel>
            <Panel title="Recent assessment submissions" subtitle="Latest scores entered">
              {Array.isArray(dashboard.recentAssessments) && dashboard.recentAssessments.length ? <div className="overflow-x-auto"><table className="w-full min-w-[460px] text-left text-xs"><thead className="text-slate-400"><tr><th className="pb-2 font-semibold">Student</th><th className="pb-2 font-semibold">Class</th><th className="pb-2 font-semibold">Subject</th><th className="pb-2 text-right font-semibold">Total</th></tr></thead><tbody className="divide-y divide-slate-100">{dashboard.recentAssessments.map((item, index) => <tr key={item.id || index}><td className="py-2.5 font-medium text-slate-700">{item.studentName || '—'}</td><td className="py-2.5 text-slate-600">{item.className || '—'}</td><td className="py-2.5 text-slate-600">{item.subjectName || '—'}</td><td className="py-2.5 text-right font-semibold tabular-nums text-slate-800">{Number(item.total || 0)}</td></tr>)}</tbody></table></div> : <EmptyRows>No assessment submissions are available.</EmptyRows>}
            </Panel>
          </div>
        </> : <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Dashboard data is not available right now.</div>}
        <footer className="pb-4 text-center text-xs text-slate-400">Nextech SMS · Your school data is protected by your authenticated school session.</footer>
      </main>
    </div>
  </div>;
}
