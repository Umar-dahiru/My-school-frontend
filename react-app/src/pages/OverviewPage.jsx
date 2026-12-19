import { isSchoolAdmin } from '../roles.js';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, savedUser, token } from '../../../js/api.js';
import { useEffect, useState } from 'react';

export default function OverviewPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const [tierStatus, setTierStatus] = useState('in_development');
  useEffect(() => { get('/billing/tiers').then(result => { const tier = (result.data || []).find(item => item.code === 'tier_3'); if (tier?.availabilityStatus) setTierStatus(tier.availabilityStatus); }).catch(() => {}); }, []);
  if (!token() || !user) { navigate('/login', { replace: true }); return null; }
  if (!isSchoolAdmin(user)) { navigate('/dashboard', { replace: true }); return null; }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <section className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="mb-6 text-3xl font-extrabold tracking-tight">School analytics</h1>
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-xl font-bold text-blue-700">N</span>
          <p className="mt-5 text-xs font-bold uppercase tracking-widest text-blue-700">Tier 3 capability</p>
          <h2 className="mt-2 text-2xl font-bold">Advanced school analytics</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600">Operational insights, coverage analysis and advanced reporting are Tier 3 capabilities. Their release state is managed centrally by Nextech.</p>
          <span className={'mt-5 inline-flex rounded-full px-4 py-2 text-xs font-semibold ' + (tierStatus === 'live' ? 'bg-emerald-50 text-emerald-800' : tierStatus === 'in_development' ? 'bg-blue-50 text-blue-800' : 'bg-slate-100 text-slate-600')}>{tierStatus.replaceAll('_', ' ')}</span>
        </div>
      </section>
    </main>
  );
}
