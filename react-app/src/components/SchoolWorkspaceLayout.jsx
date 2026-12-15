import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { clearSession, savedUser, token, post } from '../../../js/api.js';

const GROUPS = [
  { title: 'Overview', links: [['Dashboard', '/dashboard', 'grid'], ['School overview', '/overview', 'chart']] },
  { title: 'People and classes', links: [['Students', '/students', 'users'], ['Teachers', '/teachers', 'teacher'], ['Classes', '/classes', 'class'], ['Subjects', '/subjects', 'book'], ['Promotions', '/promotions', 'trend']] },
  { title: 'Teaching and learning', links: [['Attendance', '/attendance', 'calendar'], ['Assessments', '/assessments', 'edit'], ['Results review', '/results-review', 'check'], ['Exam papers', '/exam-papers', 'file'], ['Reports', '/reports', 'chart']] },
  { title: 'Communication', links: [['Announcements', '/announcements', 'megaphone'], ['SMS', '/sms', 'megaphone']] },
  { title: 'Workspace', links: [['Activity log', '/activity', 'activity'], ['Administrators', '/administrators', 'shield'], ['Settings', '/settings', 'settings'], ['Subscriptions', '/subscriptions', 'layers'], ['Parent link requests', '/parent-link-requests', 'users'], ['Grading settings', '/grading-settings', 'settings'], ['My account', '/account', 'user']] },
];

const ICONS = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  chart: <><path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 6-7"/></>,
  users: <><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M16 4a4 4 0 0 1 0 8m2 3a5 5 0 0 1 4 5v1"/></>,
  teacher: <><circle cx="12" cy="7" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2M19 8h3m-1.5-1.5v3"/></>,
  class: <><path d="m3 6 9-4 9 4v12l-9 4-9-4z"/><path d="m3 6 9 4 9-4M12 10v12"/></>,
  book: <><path d="M4 4a2 2 0 0 1 2-2h14v18H6a2 2 0 0 0-2 2z"/><path d="M4 4v18m4-14h8"/></>,
  trend: <><path d="m3 17 6-6 4 4 8-9"/><path d="M15 6h6v6"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
  edit: <><path d="M12 20h9"/><path d="m16 4 4 4L8 20l-4 1 1-4z"/></>,
  check: <><circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7"/></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8m-8 4h8"/></>,
  megaphone: <><path d="m3 11 18-5v12L3 13z"/><path d="m8 14 2 7h4l-2-8"/></>,
  activity: <path d="M3 12h4l3-8 4 16 3-8h4"/>,
  shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="m19 13 2 1-2 4-2-1-2 1v2h-5v-2l-2-1-2 1-2-4 2-1v-2l-2-1 2-4 2 1 2-1V4h5v2l2 1 2-1 2 4-2 1z"/></>,
  layers: <><path d="m12 2 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5m-18 5 9 5 9-5"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  close: <path d="m18 6-12 12M6 6l12 12"/>,
  moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"/></>,
  logout: <><path d="m10 17 5-5-5-5m5 5H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></>,
};

function Icon({ name, size = 19 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONS[name] || ICONS.grid}</svg>;
}

export default function SchoolWorkspaceLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem('ss_theme') === 'dark');

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);

  // Dashboard retains its dedicated analytics sidebar; every other school page
  // shares this navigation shell so there is only one sidebar at a time.
  if (location.pathname === '/dashboard') return <Outlet />;
  if (!token() || !user) return null;

  const adminOnlyLinks = new Set(['Teachers', 'Promotions', 'SMS', 'Administrators', 'Settings', 'Subscriptions', 'Parent link requests', 'Grading settings']);
  const groups = GROUPS.map((group) => ({
    ...group,
    links: user.role === 'admin'
      ? group.links
      : group.links.filter(([label]) => !adminOnlyLinks.has(label)),
  })).filter((group) => group.links.length > 0);

  async function signOut() {
    try { await post('/auth/logout'); } catch { /* Local sign-out remains authoritative. */ }
    clearSession();
    navigate('/login', { replace: true });
  }

  return <div className="school-workspace min-h-screen bg-slate-50 text-slate-900">
    {menuOpen && <button type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-30 bg-slate-950/55 lg:hidden"/>}
    <aside className={'fixed inset-y-0 left-0 z-40 flex w-[272px] flex-col bg-[#0B2D6B] text-white shadow-xl transition-transform duration-300 ' + (menuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0')}>
      <div className="flex h-[76px] items-center gap-3 border-b border-white/10 px-5">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-xl font-extrabold">N</span>
        <div className="min-w-0"><strong className="block truncate text-base tracking-wide">NEXTECH SMS</strong><span className="block truncate text-xs text-emerald-200">{user.schoolName || 'School workspace'}</span></div>
        <button type="button" onClick={() => setMenuOpen(false)} className="ml-auto rounded-lg p-2 text-white/75 hover:bg-white/10 lg:hidden" aria-label="Close menu"><Icon name="close"/></button>
      </div>
      <nav aria-label="School navigation" className="min-h-0 flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {groups.map((group) => <section key={group.title}>
          <h2 className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[.14em] text-emerald-200/75">{group.title}</h2>
          <div className="space-y-1">{group.links.map(([label, path, icon]) => <NavLink key={path} to={path} onClick={() => setMenuOpen(false)} className={({ isActive }) => 'flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors ' + (isActive ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-300/20' : 'text-white/80 hover:bg-white/10 hover:text-white')}><Icon name={icon}/><span>{label}</span></NavLink>)}</div>
        </section>)}
      </nav>
      <div className="border-t border-white/10 p-4">
        <p className="truncate text-sm font-semibold">{user.name || 'User'}</p>
        <p className="mt-0.5 text-xs capitalize text-emerald-200/80">{user.role || 'Member'}</p>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => setDark((value) => !value)} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-white/10 px-3 py-2.5 text-sm text-white hover:bg-white/15"><Icon name={dark ? 'sun' : 'moon'} size={17}/>{dark ? 'Light theme' : 'Dark theme'}</button>
          <button type="button" onClick={signOut} aria-label="Sign out" className="rounded-lg bg-white/10 px-3 py-2.5 text-white hover:bg-white/15"><Icon name="logout" size={18}/></button>
        </div>
      </div>
    </aside>
    <div className="min-h-screen lg:pl-[272px]">
      <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open navigation" className="rounded-xl border border-slate-200 p-2.5 text-slate-700 hover:bg-slate-50 lg:hidden"><Icon name="menu"/></button>
          <h1 className="truncate text-lg font-bold text-slate-900 sm:text-xl">{user.schoolName || 'School workspace'}</h1>
        </div>
        <span className="hidden text-sm font-semibold text-slate-600 sm:block">{user.name || 'User'}</span>
      </header>
      <div className="min-h-[calc(100vh-68px)]"><Outlet/></div>
    </div>
  </div>;
}
