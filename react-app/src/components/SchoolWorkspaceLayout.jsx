import { useEffect, useMemo, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Activity, BarChart3, BookOpen, CalendarDays, CheckCircle2, FileText, GraduationCap, Layers, LayoutDashboard, LogOut, Megaphone, Menu, MessageCircle, Moon, School, Settings, ShieldCheck, Sun, TrendingUp, UserRound, Users, X, ClipboardPenLine } from 'lucide-react';
import { clearSession, get, post, savedUser, token } from '../../../js/api.js';
const NextechSymbol = '/brand/symbol-color.svg';
import ProfileAvatar from './ProfileAvatar.jsx';
import WorkspaceToastHost from './WorkspaceToastHost.jsx';

const GROUPS = [
  { title: 'Overview', links: [['Dashboard', '/dashboard', 'grid'], ['School overview', '/overview', 'chart']] },
  { title: 'People and classes', links: [['Students', '/students', 'users'], ['Teachers', '/teachers', 'teacher'], ['Classes', '/classes', 'class'], ['Parents', '/parents', 'users'], ['Subjects', '/subjects', 'book'], ['Promotions', '/promotions', 'trend']] },
  { title: 'Teaching and learning', links: [['Attendance', '/attendance', 'calendar'], ['Assessments', '/assessments', 'edit'], ['Results review', '/results-review', 'check'], ['Exam papers', '/exam-papers', 'file'], ['Reports', '/reports', 'chart']] },
  { title: 'Communication', links: [['Announcements', '/announcements', 'megaphone'], ['Parent-school chat', '/parent-school-chat', 'message'], ['SMS', '/sms', 'megaphone']] },
  { title: 'Workspace', links: [['Activity log', '/activity', 'activity'], ['Administrators', '/administrators', 'shield'], ['School / Grading Settings', '/settings', 'settings'], ['Subscriptions', '/subscriptions', 'layers'], ['Parent link requests', '/parent-link-requests', 'users'], ['My account', '/account', 'user']] },
];

const ICONS = {
  grid: LayoutDashboard,
  chart: BarChart3,
  users: Users,
  teacher: GraduationCap,
  class: School,
  book: BookOpen,
  trend: TrendingUp,
  calendar: CalendarDays,
  edit: ClipboardPenLine,
  check: CheckCircle2,
  file: FileText,
  megaphone: Megaphone,
  message: MessageCircle,
  activity: Activity,
  shield: ShieldCheck,
  settings: Settings,
  layers: Layers,
  user: UserRound,
  menu: Menu,
  close: X,
  moon: Moon,
  sun: Sun,
  logout: LogOut,
};

function Icon({ name, size = 19 }) {
  const IconComponent = ICONS[name] || LayoutDashboard;
  return <IconComponent aria-hidden="true" size={size} strokeWidth={1.8}/>;
}

export default function SchoolWorkspaceLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useMemo(() => savedUser(), []);
  const role = String(user?.role || '').trim().toLowerCase().replace(/[ -]+/g, '_');
  const isAdmin = ['admin', 'school_admin', 'administrator'].includes(role);
  const [menuOpen, setMenuOpen] = useState(false);
  const [subscriptionLifecycle, setSubscriptionLifecycle] = useState(null);
  const [subscriptionTierLevel, setSubscriptionTierLevel] = useState(0);
  const [billingNotices, setBillingNotices] = useState([]);
  const [dark, setDark] = useState(() => localStorage.getItem('ss_theme') === 'dark');

  useEffect(() => {
    if (!token()) { setSubscriptionLifecycle(null); setSubscriptionTierLevel(0); setBillingNotices([]); return undefined; }
    let active = true;
    const noticeRequest = isAdmin ? get('/billing/notifications') : Promise.resolve({ data: [] });
    Promise.all([get('/subscription/access'), noticeRequest])
      .then(([access, notices]) => {
        if (!active) return;
        setSubscriptionLifecycle(access);
        setSubscriptionTierLevel(Number(access.tierLevel || 0));
        setBillingNotices((notices.data || []).filter(item => !item.readAt).slice(0, 3));
      })
      .catch(() => { if (active) { setSubscriptionLifecycle(null); setSubscriptionTierLevel(0); setBillingNotices([]); } });
    return () => { active = false; };
  }, [isAdmin, location.pathname]);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    localStorage.setItem('ss_theme', dark ? 'dark' : 'light');
  }, [dark]);

  if (!token() || !user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (user.isPlatformAdmin || role === 'platform_admin') return <Navigate to="/access-denied" replace />;

  const adminOnlyLinks = new Set(['Teachers', 'Promotions', 'SMS', 'Administrators', 'School / Grading Settings', 'Subscriptions', 'Parent link requests', 'Grading settings']);
  const tierTwoLinks = new Set(['Parents', 'Exam papers', 'Parent-school chat', 'Parent link requests']);
  const tierTwoAvailable = subscriptionTierLevel >= 2
    && !['read_only', 'suspended'].includes(subscriptionLifecycle?.state);
  const groups = GROUPS.map((group) => ({
    ...group,
    links: (isAdmin ? group.links : group.links.filter(([label]) => !adminOnlyLinks.has(label)))
      .filter(([label]) => label !== 'SMS')
      .filter(([label]) => tierTwoAvailable || !tierTwoLinks.has(label)),
  })).filter((group) => group.links.length > 0);

  function signOut() {
    clearSession();
    navigate('/login', { replace: true });
  }

  return <div className="school-workspace min-h-screen w-full min-w-0 max-w-full bg-slate-50 text-slate-900">
    {menuOpen && <button type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-50 bg-slate-950/55 lg:hidden"/>}
    <aside className={'fixed inset-y-0 left-0 z-[60] flex w-[272px] flex-col bg-[#0B2D6B] text-white shadow-xl transition-transform duration-300 ' + (menuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0')}>
      <div className="flex h-[76px] items-center gap-3 border-b border-white/10 px-5">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white p-1.5 shadow-sm"><img src={user.schoolLogo || NextechSymbol} alt={user.schoolName || 'NEXTECH'} className="h-full w-full object-contain"/></span>
        <div className="min-w-0"><strong className="block truncate text-base tracking-wide">{user.schoolShortName || user.schoolName || 'NEXTECH SMS'}</strong><span className="block truncate text-xs text-sky-200">School workspace</span></div>
        <button type="button" onClick={() => setMenuOpen(false)} className="ml-auto rounded-lg p-2 text-white/75 hover:bg-white/10 lg:hidden" aria-label="Close menu"><Icon name="close"/></button>
      </div>
      <nav aria-label="School navigation" className="min-h-0 flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {groups.map((group) => <section key={group.title}>
          <h2 className="mb-2 px-3 text-xs font-bold uppercase tracking-[.14em] text-sky-200/80">{group.title}</h2>
          <div className="space-y-1">{group.links.map(([label, path, icon]) => <NavLink key={path} to={path} onClick={() => setMenuOpen(false)} className={({ isActive }) => 'flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-base font-semibold transition-colors ' + (isActive ? 'bg-[#2563EB] text-white shadow-sm ring-1 ring-[#38BDF8]/50' : 'text-white/80 hover:bg-[#173F83] hover:text-white')}><Icon name={icon}/><span>{label}</span></NavLink>)}</div>
        </section>)}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3"><ProfileAvatar person={user} role="self" size="sm"/><div className="min-w-0"><p className="truncate text-sm font-semibold">{user.name || 'User'}</p><p className="mt-0.5 text-xs capitalize text-sky-200/80">{user.role || 'Member'}</p></div></div>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => setDark((value) => !value)} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-white/10 px-3 py-2.5 text-sm text-white hover:bg-white/20"><Icon name={dark ? 'sun' : 'moon'} size={17}/>{dark ? 'Light theme' : 'Dark theme'}</button>
          <button type="button" onClick={signOut} aria-label="Sign out" className="rounded-lg bg-white/10 px-3 py-2.5 text-white hover:bg-white/20"><Icon name="logout" size={18}/></button>
        </div>
      </div>
    </aside>
    <div className="workspace-main min-h-screen w-full min-w-0 max-w-full lg:pl-[272px]">
      <header className="fixed top-0 right-0 left-0 z-40 flex h-14 items-center border-b border-slate-200 bg-white/95 px-4 shadow-sm backdrop-blur lg:left-[272px]">
        <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open navigation" className="mr-3 rounded-xl border border-slate-200 p-2.5 text-slate-700 hover:bg-slate-50 lg:hidden"><Icon name="menu"/></button>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-900">{user.schoolName || 'NEXTECH SMS'}</p>
          <p className="hidden text-[11px] text-slate-500 sm:block">School workspace</p>
        </div>
        <div className="ml-auto flex min-w-0 items-center gap-2.5">
          <ProfileAvatar person={user} role="self" size="sm"/>
          <div className="hidden min-w-0 sm:block"><p className="max-w-48 truncate text-xs font-semibold text-slate-800">{user.name || 'User'}</p><p className="text-[11px] capitalize text-slate-500">{user.role || 'Member'}</p></div>
        </div>
      </header>
      <div className="h-14 w-full" aria-hidden="true"/>
      <div className="workspace-outlet min-h-[calc(100vh-56px)] w-full min-w-0 max-w-full overflow-x-hidden">
      {isAdmin && billingNotices.length > 0 && <section aria-label="Subscription reminders" className="mx-4 mt-3 space-y-2 sm:mx-6 lg:mx-8">{billingNotices.map(item => <article key={item.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm"><div><p className="font-semibold">{item.title}</p><p className="mt-1 text-slate-600">{item.body}</p></div><button type="button" className="text-xs font-semibold text-blue-700" onClick={async () => { try { await post('/billing/notifications/' + item.id + '/read', {}); setBillingNotices(rows => rows.filter(row => row.id !== item.id)); } catch { /* keep the reminder visible if acknowledgement fails */ } }}>Dismiss</button></article>)}</section>}
      {isAdmin && subscriptionLifecycle && ['trial', 'due_soon', 'grace', 'read_only', 'suspended'].includes(subscriptionLifecycle.state) && <section aria-live="polite" className={'mx-4 mt-3 rounded-xl border px-4 py-3 sm:mx-6 lg:mx-8 ' + (subscriptionLifecycle.state === 'read_only' || subscriptionLifecycle.state === 'suspended' ? 'border-amber-300 bg-amber-50 text-amber-950' : subscriptionLifecycle.state === 'grace' ? 'border-orange-200 bg-orange-50 text-orange-950' : 'border-blue-200 bg-blue-50 text-blue-950')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold">{subscriptionLifecycle.state === 'trial'
              ? 'Your 14-day trial is active'
              : subscriptionLifecycle.state === 'due_soon'
                ? 'Your subscription is due soon'
                : subscriptionLifecycle.state === 'grace'
                  ? 'Your 14-day grace period is active'
                  : subscriptionLifecycle.state === 'suspended'
                    ? 'Your subscription is temporarily paused'
                    : 'Your school is in read-only mode'}</p>
            <p className="mt-1 text-sm">{subscriptionLifecycle.state === 'trial'
              ? (subscriptionLifecycle.daysLeft + ' day(s) left in your trial.')
              : subscriptionLifecycle.state === 'due_soon'
                ? (subscriptionLifecycle.daysLeft + ' day(s) left before the subscription period ends.')
                : subscriptionLifecycle.state === 'grace'
                  ? ('All features remain available until ' + new Date(subscriptionLifecycle.readOnlyAt).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', year: 'numeric' }) + '.')
                  : subscriptionLifecycle.state === 'suspended'
                    ? 'Your school data remains available to view, print and export. Contact Nextech for assistance.'
                    : 'Your school data remains available to view, print and export. Renew to restore changes and paused features.'}</p>
          </div>
          <NavLink to="/subscriptions" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">Renew</NavLink>
        </div>
      </section>}
        <Outlet/>
      </div>
      <WorkspaceToastHost/>
    </div>
  </div>;
}
