import { isSchoolAdmin } from '../roles.js';
import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { savedUser, token } from '../../../js/api.js';

export default function OverviewPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  if (!token() || !user) { navigate('/login', { replace: true }); return null; }
  if (!isSchoolAdmin(user)) { navigate('/dashboard', { replace: true }); return null; }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-700">Nextech SMS</p><h1 className="text-lg font-bold">School analytics</h1></div><Link to="/dashboard" className="text-sm font-semibold text-blue-700">Back to dashboard</Link></div></header>
      <section className="mx-auto max-w-3xl px-4 py-16">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-xl font-bold text-blue-700">N</span>
          <p className="mt-5 text-xs font-bold uppercase tracking-widest text-blue-700">Tier 3 capability</p>
          <h2 className="mt-2 text-2xl font-bold">Advanced school analytics</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600">Operational insights, coverage analysis and advanced reporting are planned for Tier 3. This tier is not yet available in the Nextech MVP.</p>
          <span className="mt-5 inline-flex rounded-full bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-600">Coming soon</span>
        </div>
      </section>
    </main>
  );
}
