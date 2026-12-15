import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clearPlatformSession, platformRequest, platformToken, platformUser } from '../services/platformApi.js';

export default function PlatformDashboard() {
  const navigate = useNavigate();
  const [user] = useState(() => platformUser());
  const [data, setData] = useState({ schools: [], tiers: [], audit: [] });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!platformToken() || !user?.isPlatformAdmin) { navigate('/platform/login', { replace: true }); return; }
    let active = true;
    Promise.all([
      platformRequest('/auth/me'),
      platformRequest('/platform/schools?limit=100'),
      platformRequest('/platform/tiers'),
      platformRequest('/platform/audit-logs?limit=10'),
     ]).then(([identity, schools, tiers, audit]) => {
      if (!identity.user?.isPlatformAdmin) throw new Error('This account is not authorised for platform administration.');
      if (active) setData({ schools: schools.data || [], tiers: tiers.data || [], audit: audit.data || [] });
    }).catch(err => { if (active) setError(err.message || 'Unable to load platform data.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [navigate, user]);
  function signOut() { clearPlatformSession(); navigate('/platform/login', { replace: true }); }
  if (!platformToken() || !user?.isPlatformAdmin) return null;
  const activeSchools = data.schools.filter(s => s.status === 'active').length;
  const cards = [['Schools', data.schools.length], ['Active schools', activeSchools], ['Subscription tiers', data.tiers.length], ['Recent audit events', data.audit.length]];
  return <main className="min-h-screen bg-slate-50">
    <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
      <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Nextech SMS</p><h1 className="text-lg font-bold">Platform administration</h1></div>
      <div className="flex items-center gap-3"><Link to="/platform/tiers" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700">Subscription tiers</Link><Link to="/platform/operations" className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800">Manage platform</Link><span className="hidden text-sm text-slate-600 sm:inline">{user.name || 'Platform administrator'}</span><button onClick={signOut} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">Sign out</button></div>
    </div></header>
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h2 className="text-2xl font-bold">Platform overview</h2><p className="mt-1 text-sm text-slate-500">Tenant operations and platform activity.</p>
      {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading ? <p className="mt-6 rounded-xl bg-white p-6 text-sm text-slate-500">Loading platform data…</p> : <>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label,value])=><article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></article>)}</div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="font-bold">Recently provisioned schools</h3><div className="mt-3 divide-y divide-slate-100">{data.schools.slice(0,8).map(s=><div key={s.id} className="flex items-center justify-between gap-3 py-3 text-sm"><div><p className="font-semibold">{s.name}</p><p className="text-xs text-slate-500">{s.schoolCode}</p></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs capitalize">{String(s.status).replaceAll('_',' ')}</span></div>)}{!data.schools.length && <p className="py-4 text-sm text-slate-500">No schools have been provisioned.</p>}</div></section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="font-bold">Recent platform activity</h3><div className="mt-3 divide-y divide-slate-100">{data.audit.slice(0,8).map((a,i)=><div key={a.id || i} className="py-3"><p className="text-sm font-semibold">{a.action}</p><p className="mt-1 text-xs text-slate-500">{a.entityType || 'Platform event'} · {a.createdAt ? new Date(a.createdAt).toLocaleString() : 'Date unavailable'}</p></div>)}{!data.audit.length && <p className="py-4 text-sm text-slate-500">No audit events found.</p>}</div></section>
        </div>
      </>}
      <p className="mt-8 text-center text-xs text-slate-400">Administrative changes will be enabled after the full platform workflows are migrated and verified.</p>
    </section>
  </main>;
}
