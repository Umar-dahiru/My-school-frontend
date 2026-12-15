import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { savedUser, token } from '../../../js/api.js';

export default function GradingSettingsPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  if (!token() || !user) { navigate('/login', { replace: true }); return null; }
  if (user.role !== 'admin') { navigate('/dashboard', { replace: true }); return null; }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-700">Nextech SMS</p><h1 className="mt-1 text-xl font-bold">Grading settings</h1></div><Link to="/dashboard" className="text-sm font-semibold text-blue-700">Back to dashboard</Link></header>
        <section className="mt-10 rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Tier 3 capability</p>
          <h2 className="mt-2 text-2xl font-bold">Custom grading configuration</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600">The Nextech MVP uses the standard grading configuration for new schools. Custom assessment structures and grade boundaries are planned for Tier 3 and are not available yet.</p>
          <span className="mt-5 inline-flex rounded-full bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-600">Coming soon</span>
          <p className="mt-5 text-xs leading-5 text-slate-500">Previously saved grading settings are retained and continue to be used for existing school records to avoid changing historical result calculations. New custom changes are disabled.</p>
        </section>
      </div>
    </main>
  );
}
