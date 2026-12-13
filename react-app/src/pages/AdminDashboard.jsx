import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clearSession, savedUser, token, get, post, put } from '../../../js/api.js';

const moneylessStats = [
  ['students', 'Students'],
  ['teachers', 'Teachers'],
  ['classes', 'Classes'],
  ['subjects', 'Subjects'],
  ['assessments', 'Assessments submitted'],
];

function StatCard({ label, value }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{Number(value || 0).toLocaleString()}</p>
    </article>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const [dashboard, setDashboard] = useState(null);
  const [settings, setSettings] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [year, setYear] = useState('');
  const [term, setTerm] = useState('First Term');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('ss_theme') === 'dark');

  useEffect(() => {
    if (!token() || !user) {
      navigate('/login', { replace: true });
      return;
    }
    let active = true;
    Promise.all([
      get('/dashboard/'),
      get('/settings'),
      get('/announcements', { limit: 4 }).catch(() => ({ data: [] })),
    ]).then(([summary, schoolSettings, latest]) => {
      if (!active) return;
      setDashboard(summary);
      setSettings(schoolSettings);
      setYear(schoolSettings.academicYear || '');
      setTerm(schoolSettings.currentTerm || 'First Term');
      setAnnouncements(latest.data || []);
    }).catch((err) => {
      if (active) setError(err.message || 'Unable to load your school dashboard.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [navigate, user]);

  function toggleTheme() {
    const next = darkMode ? 'light' : 'dark';
    localStorage.setItem('ss_theme', next);
    document.documentElement.dataset.theme = next;
    setDarkMode(next === 'dark');
  }

  async function signOut() {
    try { await post('/auth/logout'); } catch { /* local sign-out must still work */ }
    clearSession();
    navigate('/login', { replace: true });
  }

  async function saveAcademicSession(event) {
    event.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = { ...settings, academicYear: year.trim(), currentTerm: term };
      await put('/settings', updated);
      setSettings(updated);
      setNotice('Academic session updated.');
    } catch (err) {
      setError(err.message || 'Could not update the academic session.');
    } finally {
      setSaving(false);
    }
  }

  if (!token() || !user) return null;
  const isAdmin = user.role === 'admin';
  const stats = dashboard?.stats || {};
  const cards = (isAdmin ? moneylessStats : moneylessStats.filter(([key]) => key !== 'teachers')).filter(([key]) => key in stats);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Nextech SMS</p>
            <h1 className="text-lg font-bold">School workspace</h1>
          </div>
          <div className="flex items-center gap-3">
            <nav className="hidden items-center gap-1 md:flex">
              <Link to="/dashboard" className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800">Dashboard</Link>
              <Link to="/students" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Students</Link>
              <Link to="/classes" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Classes</Link>
              <Link to="/subjects" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Subjects</Link>
              <Link to="/attendance" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Attendance</Link>
              <Link to="/exam-papers" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Exam papers</Link>
              <Link to="/assessments" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Assessments</Link>
              <Link to="/reports" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Reports</Link>
              <Link to="/announcements" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Announcements</Link>
              <Link to="/activity" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Activity log</Link>
              {isAdmin && <>
                <Link to="/overview" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Needs attention</Link>
                <Link to="/teachers" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Teachers</Link>
                <Link to="/grading-settings" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Grading</Link>
                <Link to="/results-review" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Results review</Link>
                <Link to="/promotions" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Promotions</Link>
                <Link to="/settings" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Settings</Link>
                <Link to="/sms" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">SMS centre</Link>
                <Link to="/administrators" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Administrators</Link>
                <Link to="/subscriptions" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Subscriptions</Link>
              </>}
            </nav>
            <button type="button" onClick={toggleTheme} aria-label={darkMode ? "Switch to light theme" : "Switch to dark theme"} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">{darkMode ? "Light mode" : "Dark mode"}</button>
            <Link to="/account" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">My account</Link>
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">{user.name || 'User'}</p>
              <p className="text-xs capitalize text-slate-500">{user.role || 'Member'}</p>
            </div>
            <button onClick={signOut} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Sign out</button>
          </div>
        </div>
        <nav aria-label="Mobile school navigation" className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 md:hidden">
          <Link to="/dashboard" className="shrink-0 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800">Dashboard</Link>
          <Link to="/students" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Students</Link>
          <Link to="/classes" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Classes</Link>
          <Link to="/subjects" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Subjects</Link>
          <Link to="/attendance" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Attendance</Link>
          <Link to="/exam-papers" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Exam papers</Link>
          <Link to="/assessments" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Assessments</Link>
          <Link to="/reports" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Reports</Link>
          <Link to="/announcements" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Announcements</Link>
          <Link to="/activity" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Activity</Link>
          {isAdmin && <>
            <Link to="/overview" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Overview</Link>
            <Link to="/teachers" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Teachers</Link>
            <Link to="/grading-settings" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Grading</Link>
            <Link to="/results-review" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Results</Link>
            <Link to="/promotions" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Promotions</Link>
            <Link to="/settings" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Settings</Link>
            <Link to="/sms" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">SMS</Link>
            <Link to="/administrators" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Admins</Link>
            <Link to="/subscriptions" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">Subscriptions</Link>
          </>}
          <Link to="/account" className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600">My account</Link>
        </nav>
      </header>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-blue-700">Overview</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Welcome back, {user.name || 'User'}</h2>
            <p className="mt-2 text-sm text-slate-500">Your school's academic activity at a glance.</p>
          </div>
          {settings && <p className="rounded-full bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-800">{settings.academicYear} · {settings.currentTerm}</p>}
        </div>

        {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {notice && <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading school information…</div>
        ) : dashboard ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {cards.map(([key, label]) => <StatCard key={key} label={isAdmin ? label : (key === 'classes' ? 'My classes' : key === 'students' ? 'My students' : label)} value={stats[key]} />)}
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-bold">Latest announcements</h3>
                  <span className="text-xs text-slate-400">Recent updates</span>
                </div>
                {announcements.length ? <ul className="divide-y divide-slate-100">
                  {announcements.map((item) => <li key={item.id || item.title} className="py-3 first:pt-0 last:pb-0">
                    <p className="font-semibold">{item.title}</p>
                    <p className="mt-1 text-sm text-slate-500">{item.audienceLabel || 'School community'}{item.createdAt ? ' · ' + new Date(item.createdAt).toLocaleDateString() : ''}</p>
                  </li>)}
                </ul> : <p className="text-sm text-slate-500">There are no announcements to show.</p>}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="font-bold">Academic session</h3>
                {isAdmin ? <form onSubmit={saveAcademicSession} className="mt-4 space-y-3">
                  <label className="block text-sm font-medium text-slate-700">Academic year
                    <input value={year} onChange={(e) => setYear(e.target.value)} required className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">Current term
                    <select value={term} onChange={(e) => setTerm(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100">
                      {['First Term', 'Second Term', 'Third Term'].map((value) => <option key={value}>{value}</option>)}
                    </select>
                  </label>
                  <button disabled={saving} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60">{saving ? 'Saving…' : 'Save academic session'}</button>
                </form> : <p className="mt-3 text-sm text-slate-500">Your current academic session is managed by a school administrator.</p>}
              </section>
            </div>
          </>
        ) : <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Dashboard data is not available right now. Refresh the page to try again.</div>}
        <p className="mt-8 text-center text-xs text-slate-400">Nextech SMS · School data is loaded from your authenticated school session.</p>
      </section>
    </main>
  );
}
