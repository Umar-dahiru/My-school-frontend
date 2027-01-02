import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clearPlatformSession, platformRequest, platformToken, platformUser } from '../services/platformApi.js';
import ToggleSwitch from '../components/ToggleSwitch.jsx';

const inputClass = 'mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100';
const primary = 'rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50';
const secondary = 'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const naira = (kobo) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(Number(kobo || 0) / 100);
const fromKobo = (kobo) => (Number(kobo || 0) / 100).toFixed(2);

export default function PlatformTiersPage() {
  const navigate = useNavigate();
  const user = platformUser();
  const [tiers, setTiers] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await platformRequest('/platform/tiers');
      const rows = result.data || [];
      setTiers(rows);
      setDrafts(Object.fromEntries(rows.map(tier => [tier.id, {
        pricePerStudent: fromKobo(tier.pricePerStudentKobo),
        minimumInvoice: fromKobo(tier.minimumInvoiceKobo),
        isAvailable: Boolean(tier.isAvailable),
        availabilityStatus: tier.availabilityStatus || (tier.code === 'tier_3' ? 'in_development' : 'live'),
      }])));
    } catch (err) {
      if (err?.name === 'SessionExpiredError') {
        navigate('/platform/login', { replace: true });
        return;
      }
      setError(err.message || 'Unable to load subscription tiers.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    if (!platformToken() || !user?.isPlatformAdmin) { navigate('/platform/login', { replace: true }); return; }
    load();
  }, [load, navigate, user?.isPlatformAdmin]);

  function update(id, key, value) {
    setDrafts(current => ({ ...current, [id]: { ...current[id], [key]: value } }));
  }

  async function save(tier) {
    const draft = drafts[tier.id];
    const price = Number(draft?.pricePerStudent);
    const minimum = Number(draft?.minimumInvoice);
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(minimum) || minimum < 0) {
      setError('Enter valid non-negative Naira amounts.');
      return;
    }
    setSaving(tier.id);
    setError('');
    setNotice('');
    try {
      const result = await platformRequest('/platform/tiers/' + tier.id, {
        method: 'PATCH',
        body: {
          pricePerStudentKobo: Math.round(price * 100),
          minimumInvoiceKobo: Math.round(minimum * 100),
          availabilityStatus: tier.code === 'tier_3' ? draft.availabilityStatus : (draft.isAvailable ? 'live' : 'coming_soon'),
        },
      });
      setTiers(rows => rows.map(row => row.id === tier.id ? result : row));
      setDrafts(current => ({ ...current, [tier.id]: {
        pricePerStudent: fromKobo(result.pricePerStudentKobo),
        minimumInvoice: fromKobo(result.minimumInvoiceKobo),
        isAvailable: Boolean(result.isAvailable),
        availabilityStatus: result.availabilityStatus,
      } }));
      setNotice(tier.name + ' pricing saved.');
    } catch (err) {
      setError(err.message || 'Unable to save tier pricing.');
    } finally {
      setSaving('');
    }
  }

  function signOut() {
    clearPlatformSession();
    navigate('/platform/login', { replace: true });
  }

  if (!platformToken() || !user?.isPlatformAdmin) return null;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div><p className="text-xs font-bold uppercase tracking-widest text-blue-700">Nextech SMS</p><h1 className="text-lg font-bold">Subscription tier pricing</h1></div>
          <div className="flex items-center gap-3"><Link to="/platform/billing" className="text-sm font-semibold text-blue-700">Subscription billing</Link><Link to="/platform/operations" className="text-sm font-semibold text-slate-600">Platform operations</Link><Link to="/platform/enrollment-snapshots" className="text-sm font-semibold text-blue-700">Enrollment snapshots</Link><button onClick={signOut} className={secondary}>Sign out</button></div>
        </div>
      </header>
      <section className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <div><p className="text-sm font-semibold text-blue-700">Platform configuration</p><h2 className="mt-1 text-2xl font-bold">Manage per-student pricing</h2><p className="mt-2 max-w-3xl text-sm text-slate-500">Prices are stored in integer kobo. Enter amounts in Nigerian naira. Changes affect new quotes; existing quote and subscription snapshots remain unchanged.</p></div>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        {loading ? <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading tier catalogue…</p> : <div className="grid gap-4 lg:grid-cols-3">
          {tiers.map(tier => {
            const draft = drafts[tier.id] || {};
            const status = draft.availabilityStatus || tier.availabilityStatus || 'live';
            const statusLabel = status.replaceAll('_', ' ');
            return <article key={tier.id} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-wider text-blue-700">{tier.code.replaceAll('_', ' ')}</p><h3 className="mt-1 text-lg font-bold">{tier.name}</h3></div><span className={'rounded-full px-3 py-1 text-xs font-semibold ' + (status === 'live' ? 'bg-emerald-50 text-emerald-800' : status === 'in_development' ? 'bg-blue-50 text-blue-800' : 'bg-slate-100 text-slate-600')}>{statusLabel}</span></div>
              <label className="block text-sm font-medium">Price per student / term (₦)<input className={inputClass} type="number" min="0" step="0.01" value={draft.pricePerStudent ?? ''} onChange={e => update(tier.id, 'pricePerStudent', e.target.value)} /></label>
              <label className="block text-sm font-medium">Minimum invoice / term (₦)<input className={inputClass} type="number" min="0" step="0.01" value={draft.minimumInvoice ?? ''} onChange={e => update(tier.id, 'minimumInvoice', e.target.value)} /></label>
              {tier.code === 'tier_3' ? <label className="block text-sm font-medium">Tier 3 status<select className={inputClass} value={status} onChange={e => update(tier.id, 'availabilityStatus', e.target.value)}><option value="coming_soon">Coming soon</option><option value="in_development">In development</option><option value="live">Live</option></select></label> : <ToggleSwitch checked={Boolean(draft.isAvailable)} onChange={value => { update(tier.id, 'isAvailable', value); update(tier.id, 'availabilityStatus', value ? 'live' : 'coming_soon'); }} label="Available for new subscriptions" />}
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500"><p>Current per-student price: <strong>{naira(tier.pricePerStudentKobo)}</strong></p><p className="mt-1">Current minimum invoice: <strong>{naira(tier.minimumInvoiceKobo)}</strong></p></div>
              <button className={primary + ' w-full'} disabled={saving === tier.id} onClick={() => save(tier)}>{saving === tier.id ? 'Saving…' : 'Save pricing'}</button>
            </article>;
          })}
        </div>}
      </section>
    </main>
  );
}
