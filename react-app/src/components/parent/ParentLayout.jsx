import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import NextechSymbol from '../../nextech-symbol.svg';
import { token as schoolSessionToken } from '../../../../js/api.js';
import { parentApi } from '../../services/parentApi.js';

const navClass = ({ isActive }) => 'rounded-lg px-3 py-2 text-sm font-semibold transition ' + (isActive ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900');

export default function ParentLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const onboarding = ['/parent/signup', '/parent/register', '/parent/login', '/parent/verify', '/parent/forgot-password', '/parent/reset-password'].includes(location.pathname);
  let parentSession = null;
  try { parentSession = JSON.parse(sessionStorage.getItem('nextech_parent_session') || 'null'); } catch { parentSession = null; }
  const protectedRoute = !onboarding;
  const hasParentSession = Boolean(parentSession?.token && parentSession?.user?.role === 'parent');
  const hasOtherSession = !hasParentSession && Boolean(schoolSessionToken() || parentSession?.token);
  const returnTo = { pathname: location.pathname, search: location.search, hash: location.hash };
  const [parentName, setParentName] = useState('');
  const [photo, setPhoto] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (onboarding) return undefined;
    const onExpired = () => navigate('/parent/login', { replace: true, state: { from: returnTo, accountType: 'parent', sessionExpired: true } });
    window.addEventListener('nextech:parent-session-expired', onExpired);
    return () => window.removeEventListener('nextech:parent-session-expired', onExpired);
  }, [onboarding, navigate, location.pathname, location.search, location.hash]);

  useEffect(() => {
    if (onboarding || !hasParentSession) return undefined;
    let active = true;
    try {
      const session = JSON.parse(sessionStorage.getItem('nextech_parent_session') || 'null');
      setParentName(session?.user?.name || '');
    } catch { setParentName(''); }
    let approvedSchools = [];
    const refreshUnread = async () => {
      if (!approvedSchools.length || !active) return;
      const counts = await Promise.all(approvedSchools.map(async school => {
        try {
          const response = await parentApi.getChatConversations(school.schoolId);
          return (response.data || []).reduce((sum, item) => sum + Number(item.unreadCount || 0), 0);
        } catch { return 0; }
      }));
      if (active) setUnreadCount(counts.reduce((sum, value) => sum + value, 0));
    };
    parentApi.getSchoolLinks().then(async result => {
      const schools = result.data || [];
      approvedSchools = schools.filter(item => item.status === 'approved');
      const school = approvedSchools.find(item => item.hasProfilePhoto) || approvedSchools[0];
      await refreshUnread();
      if (!school) return;
      try {
        const image = await parentApi.getProfilePhoto(school.schoolId);
        if (active) setPhoto(image.dataUrl || '');
      } catch { if (active) setPhoto(''); }
    }).catch(() => {});
    const timer = window.setInterval(() => { if (!document.hidden) refreshUnread(); }, 30000);
    window.addEventListener('nextech:parent-chat-read', refreshUnread);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('nextech:parent-chat-read', refreshUnread); };
  }, [onboarding, hasParentSession]);

  if (protectedRoute && hasOtherSession) return <Navigate to="/access-denied" replace />;
  if (protectedRoute && !hasParentSession) return <Navigate to="/parent/login" replace state={{ from: returnTo, accountType: 'parent' }} />;

  const initials = parentName.trim().split(/\\s+/).filter(Boolean).map(part => part[0]).slice(0, 2).join('').toUpperCase() || 'P';
  return (
    <div className="parent-portal min-h-screen overflow-x-hidden bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link to="/parent/dashboard" className="flex min-w-0 items-center gap-3" aria-label="Nextech SMS Parent Portal home">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0B2D6B] p-2 shadow-sm"><img src={NextechSymbol} alt="" className="h-full w-full object-contain"/></span>
            <span className="min-w-0"><span className="nextech-heading block truncate text-sm font-extrabold tracking-tight text-[#0B2D6B]">NEXTECH SMS</span><span className="block text-xs font-medium text-slate-500">Parent Portal</span></span>
          </Link>
          {!onboarding && <div className="flex items-center gap-3">
            <nav aria-label="Parent navigation" className="flex flex-wrap items-center justify-end gap-1">
              <NavLink to="/parent/dashboard" className={navClass}>Home</NavLink>
              <NavLink to="/parent/chat" className={navClass}>Messages {unreadCount > 0 && <span aria-label={unreadCount + " unread messages"} className="ml-1 inline-flex min-w-6 items-center justify-center rounded-full bg-blue-700 px-1.5 text-sm font-bold text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}</NavLink>
              <NavLink to="/parent/link" className={navClass}>Link a school</NavLink>
              <NavLink to="/parent/fees" className={navClass}>Fees</NavLink>
              <NavLink to="/parent/school-information" className={navClass}>School info</NavLink>
              <NavLink to="/parent/account" className={navClass}>My account</NavLink>
            </nav>
            <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-blue-100 text-xs font-bold text-blue-800 ring-1 ring-slate-200" aria-label={parentName ? parentName + ' profile picture' : 'Parent profile'}>
              {photo ? <img src={photo} alt="" className="h-full w-full object-cover" onError={() => setPhoto('')} /> : initials}
            </span>
          </div>}
          {onboarding && <Link to="/login" className="text-sm font-semibold text-blue-700 hover:text-blue-900">Sign in</Link>}
        </div>
      </header>
      <Outlet />
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:px-6">
          <span>© {new Date().getFullYear()} Nextech SMS</span>
          <span>Parent communication, made simpler.</span>
        </div>
      </footer>
    </div>
  );
}
