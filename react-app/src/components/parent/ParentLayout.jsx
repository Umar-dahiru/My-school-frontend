import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import NextechSymbol from '../../nextech-symbol.svg';

const navClass = ({ isActive }) => 'rounded-lg px-3 py-2 text-sm font-semibold transition ' + (isActive ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900');

export default function ParentLayout() {
  const location = useLocation();
  const onboarding = ['/parent/signup', '/parent/login', '/parent/verify', '/parent/link', '/parent/forgot-password', '/parent/reset-password'].includes(location.pathname);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link to="/parent/dashboard" className="flex min-w-0 items-center gap-3" aria-label="Nextech SMS Parent Portal home">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0B2D6B] p-2 shadow-sm"><img src={NextechSymbol} alt="" className="h-full w-full object-contain"/></span>
            <span className="min-w-0"><span className="nextech-heading block truncate text-sm font-extrabold tracking-tight text-[#0B2D6B]">NEXTECH SMS</span><span className="block text-xs font-medium text-slate-500">Parent Portal</span></span>
          </Link>
          {!onboarding && <nav aria-label="Parent navigation" className="flex items-center gap-1">
            <NavLink to="/parent/dashboard" className={navClass}>Home</NavLink>
            <NavLink to="/parent/link" className={navClass}>Link a school</NavLink>
          </nav>}
          {onboarding && <Link to="/login" className="text-sm font-semibold text-blue-700 hover:text-blue-900">School sign in</Link>}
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
