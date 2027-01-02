import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Activity, Bell, ChevronDown, CircleDollarSign, CreditCard, Home, LogOut, MoreHorizontal, School, Settings2, ShieldCheck, Tags, ClipboardCheck } from 'lucide-react';
import { clearPlatformSession, platformRequest, platformToken, platformUser } from '../services/platformApi.js';

const primaryItems = [
  { label: 'Home', to: '/platform', icon: Home, exact: true },
  { label: 'Schools', to: '/platform/operations?view=schools', icon: School, match: ['/platform/operations'] , badge: 'schools' },
  { label: 'Billing', to: '/platform/billing', icon: CreditCard, badge: 'billing' },
  { label: 'Review', to: '/platform/operations?view=applications', icon: ClipboardCheck, badge: 'review' },
];
const moreItems = [
  { label: 'Tiers and pricing', to: '/platform/tiers', icon: Tags },
  { label: 'Enrollment snapshots', to: '/platform/enrollment-snapshots', icon: Settings2 },
  { label: 'Activity log', to: '/platform/operations?view=audit', icon: Activity },
];

export default function PlatformLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = platformUser();
  const [counts, setCounts] = useState({ review: 0, billing: 0 });
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!platformToken() || !user?.isPlatformAdmin) {
      navigate('/platform/login', { replace: true });
      return undefined;
    }
    let active = true;
    Promise.all([
      platformRequest('/platform/school-applications?status=pending'),
      platformRequest('/platform/billing'),
    ]).then(([applications, billing]) => {
      if (!active) return;
      setCounts({
        review: (applications.data || []).length,
        billing: (billing.waitingPayments || []).length,
      });
    }).catch(error => {
      if (error?.name === 'SessionExpiredError' && active) navigate('/platform/login', { replace: true });
    });
    return () => { active = false; };
  }, [navigate, location.pathname, user?.isPlatformAdmin]);

  useEffect(() => { setMoreOpen(false); }, [location.pathname, location.search]);

  if (!platformToken() || !user?.isPlatformAdmin) return null;

  function signOut() {
    clearPlatformSession();
    navigate('/platform/login', { replace: true });
  }

  const badgeFor = key => key === 'billing' ? counts.billing : key === 'review' ? counts.review : 0;
  const active = item => item.exact ? location.pathname === item.to : item.to.startsWith('/platform/operations') ? location.pathname === '/platform/operations' && (item.badge === 'schools' ? new URLSearchParams(location.search).get('view') === 'schools' : new URLSearchParams(location.search).get('view') !== 'schools' && new URLSearchParams(location.search).get('view') !== 'audit') : location.pathname === item.to;

  return <div className="min-h-screen bg-slate-50 text-slate-900 lg:pl-64">
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-[#0B2D6B] text-white lg:flex">
      <div className="flex h-20 items-center gap-3 border-b border-white/10 px-6">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-blue-800"><ShieldCheck size={22}/></span>
        <div><p className="text-sm font-bold tracking-wide">NEXTECH SMS</p><p className="text-xs text-blue-200">Platform owner</p></div>
      </div>
      <nav aria-label="Platform navigation" className="flex-1 space-y-2 px-3 py-6">
        {primaryItems.map(item => <NavLink key={item.label} to={item.to} end={item.exact} className={() => 'flex min-h-12 items-center gap-3 rounded-xl px-4 text-base font-semibold ' + (active(item) ? 'bg-blue-600 text-white' : 'text-blue-100 hover:bg-white/10')}>
          <item.icon size={20}/><span className="flex-1">{item.label}</span>{badgeFor(item.badge) > 0 && <span className="min-w-6 rounded-full bg-white px-2 py-0.5 text-center text-xs font-bold text-blue-800">{badgeFor(item.badge)}</span>}
        </NavLink>)}
        <div className="my-5 border-t border-white/15"/>
        <p className="px-4 pb-2 text-xs font-bold uppercase tracking-wider text-blue-200">More</p>
        {moreItems.map(item => <NavLink key={item.label} to={item.to} className={({isActive}) => 'flex min-h-12 items-center gap-3 rounded-xl px-4 text-base font-semibold ' + (isActive ? 'bg-blue-600 text-white' : 'text-blue-100 hover:bg-white/10')}><item.icon size={20}/>{item.label}</NavLink>)}
      </nav>
      <div className="border-t border-white/10 p-4">
        <p className="truncate px-2 text-sm font-semibold">{user.name || 'Platform administrator'}</p>
        <button type="button" onClick={signOut} className="mt-3 flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-blue-100 hover:bg-white/10"><LogOut size={18}/> Sign out</button>
      </div>
    </aside>
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm sm:px-6">
      <div><p className="text-xs font-semibold text-blue-700">NEXTECH SMS</p><p className="text-base font-bold">Platform administration</p></div>
      <div className="hidden text-sm text-slate-500 sm:block">{user.name || 'Platform owner'}</div>
      <button type="button" onClick={signOut} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Sign out"><LogOut size={18}/></button>
    </header>
    <main className="min-h-[calc(100vh-4rem)] min-w-0 pb-24 lg:pb-8"><Outlet/></main>
    <nav aria-label="Platform navigation" className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-slate-200 bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,23,42,.08)] backdrop-blur lg:hidden">
      {primaryItems.map(item => <NavLink key={item.label} to={item.to} end={item.exact} className={() => 'relative flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-xs font-semibold ' + (active(item) ? 'text-blue-700' : 'text-slate-500')}>
        <span className="relative"><item.icon size={21}/>{badgeFor(item.badge) > 0 && <span className="absolute -right-3 -top-2 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] leading-5 text-white">{badgeFor(item.badge)}</span>}</span><span>{item.label}</span>
      </NavLink>)}
      <div className="relative flex items-center justify-center">
        <button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen(value => !value)} className={'flex min-h-16 w-full flex-col items-center justify-center gap-1 text-xs font-semibold ' + (moreOpen ? 'text-blue-700' : 'text-slate-500')}><MoreHorizontal size={21}/><span>More</span></button>
        {moreOpen && <div className="absolute bottom-[calc(100%+8px)] right-1 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
          {moreItems.map(item => <NavLink key={item.label} to={item.to} className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><item.icon size={18}/>{item.label}</NavLink>)}
          <button type="button" onClick={() => navigate('/account?scope=platform')} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Settings2 size={18}/> My account</button>
          <button type="button" onClick={signOut} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-red-700 hover:bg-red-50"><LogOut size={18}/> Sign out</button>
        </div>}
      </div>
    </nav>
  </div>;
}
