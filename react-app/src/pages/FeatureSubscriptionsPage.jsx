import { isSchoolAdmin } from '../roles.js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get, post, token, savedUser } from '../../../js/api.js';

const field = 'mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100';
const primary = 'rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50';
const secondary = 'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const money = (kobo) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(Number(kobo || 0) / 100);
const date = (value) => value ? new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

function Status({ value }) {
  const tone = value === 'active' || value === 'trial'
    ? 'bg-emerald-50 text-emerald-800'
    : value === 'grace' ? 'bg-amber-50 text-amber-800'
      : 'bg-slate-100 text-slate-700';
  return <span className={'inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ' + tone}>{String(value || 'not subscribed').replaceAll('_', ' ')}</span>;
}

export default function FeatureSubscriptionsPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const [settings, setSettings] = useState({ academicYear: '', currentTerm: 'First Term' });
  const [tiers, setTiers] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [history, setHistory] = useState([]);
  const [quote, setQuote] = useState(null);
  const [selectedTier, setSelectedTier] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [schoolSettings, catalogue, current, past] = await Promise.all([
        get('/settings'),
        get('/billing/tiers'),
        get('/billing/subscription'),
        get('/billing/history'),
      ]);
      setSettings(schoolSettings);
      setTiers(catalogue.data || []);
      setSubscription(current.subscription || null);
      setHistory(past.data || []);
    } catch (err) {
      setError(err.message || 'Unable to load subscription information.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    if (!isSchoolAdmin(user)) { navigate('/dashboard', { replace: true }); return; }
    load();
  }, [navigate, user, load]);

  async function requestQuote(tier) {
    setSelectedTier(tier.id);
    setSaving(true);
    setError('');
    setNotice('');
    setQuote(null);
    try {
      const result = await post('/billing/quote', { tierId: tier.id });
      setQuote({ ...result, tier });
      setNotice('Your term subscription quote has been calculated from your school records.');
    } catch (err) {
      setError(err.message || 'Could not calculate a subscription quote.');
    } finally {
      setSaving(false);
    }
  }

  if (!token() || !user || !isSchoolAdmin(user)) return null;

  const isReadOnly = subscription?.status === 'grace';
  const tierLabel = subscription?.tierName || (subscription?.tierCode ? subscription.tierCode.replaceAll('_', ' ') : 'No subscription');

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Nextech SMS</p>
            <h1 className="text-lg font-bold">School subscription</h1>
          </div>
          <Link to="/dashboard" className="text-sm font-semibold text-slate-600 hover:text-blue-700">Back to dashboard</Link>
        </div>
      </header>

      <section className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <div>
          <p className="text-sm font-semibold text-blue-700">Billing and access</p>
          <h2 className="mt-1 text-2xl font-bold">Choose the right plan for your school</h2>
          <p className="mt-2 max-w-3xl text-sm text-slate-500">Nextech subscriptions are priced per enrolled student, per term. Your quote uses the term start date and the student records held by your school.</p>
        </div>

        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

        {loading ? <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading your subscription…</p> : <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm text-slate-500">Current subscription</p>
                <h3 className="mt-1 text-xl font-bold">{tierLabel}</h3>
                <div className="mt-2"><Status value={subscription?.status} /></div>
              </div>
              <div className="text-sm text-slate-600">
                <p><strong>Academic period:</strong> {subscription?.academicYear || settings.academicYear || 'Not set'} · {subscription?.term || settings.currentTerm || 'Term not set'}</p>
                <p className="mt-1"><strong>Trial ends:</strong> {date(subscription?.trialEndsAt)}</p>
                <p className="mt-1"><strong>Subscription ends:</strong> {date(subscription?.endsAt)}</p>
                {isReadOnly && <p className="mt-2 font-semibold text-amber-700">Your subscription is in its grace period. School data is read-only until renewal.</p>}
              </div>
            </div>
            {!subscription && <p className="mt-3 text-sm text-slate-500">No subscription record was found for this school. Select Tier 1 or Tier 2 to request a quote.</p>}
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            {tiers.map((tier) => {
              const available = tier.isAvailable && tier.code !== 'tier_3';
              const isSelected = selectedTier === tier.id;
              const tierPrice = money(tier.pricePerStudentKobo);
              const minimum = money(tier.minimumInvoiceKobo);
              const benefits = tier.code === 'tier_1'
                ? ['Student records and admissions', 'Teacher and staff management', 'Classes, subjects and attendance', 'Assessments and standard results']
                : tier.code === 'tier_2'
                  ? ['Everything in Tier 1', 'Examination paper workflows', 'School email communications', 'Parent Portal and teacher tools']
                  : ['Advanced automation', 'Customisation and analytics', 'Additional premium capabilities'];
              return (
                <article key={tier.id} className={'flex flex-col rounded-2xl border bg-white p-5 shadow-sm ' + (isSelected ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200')}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-blue-700">{tier.code.replaceAll('_', ' ')}</p>
                      <h3 className="mt-1 text-lg font-bold">{tier.name}</h3>
                    </div>
                    {!available && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">Coming soon</span>}
                  </div>
                  <p className="mt-4 text-3xl font-bold">{tierPrice}<span className="ml-1 text-xs font-medium text-slate-500">/ student / term</span></p>
                  <p className="mt-1 text-xs text-slate-500">Minimum invoice: {minimum} per term</p>
                  <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-600">
                    {benefits.map(item => <li key={item} className="flex gap-2"><span className="text-emerald-600">✓</span><span>{item}</span></li>)}
                  </ul>
                  <button type="button" className={available ? primary + ' mt-6' : secondary + ' mt-6'} disabled={!available || saving} onClick={() => requestQuote(tier)}>
                    {saving && isSelected ? 'Calculating…' : available ? 'Calculate term quote' : 'Coming soon'}
                  </button>
                </article>
              );
            })}
          </section>

          {quote && <section className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-800">Subscription quote</p>
                <h3 className="mt-1 text-xl font-bold text-slate-900">{quote.tier?.name}</h3>
                <p className="mt-1 text-sm text-slate-600">{quote.academicYear} · {quote.term} · Term began {date(quote.termStartDate)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Total for this term</p>
                <p className="text-3xl font-bold text-slate-900">{money(quote.totalKobo)}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 rounded-xl bg-white p-4 text-sm sm:grid-cols-3">
              <div><p className="text-slate-500">Students counted</p><p className="mt-1 font-bold">{Number(quote.studentCount || 0).toLocaleString('en-NG')}</p></div>
              <div><p className="text-slate-500">Per-student rate</p><p className="mt-1 font-bold">{money(quote.pricePerStudentKobo)}</p></div>
              <div><p className="text-slate-500">Minimum invoice</p><p className="mt-1 font-bold">{money(quote.minimumInvoiceKobo)}</p></div>
            </div>
            {quote.minimumApplied && <p className="mt-3 text-xs text-blue-800">The minimum term invoice applies because the per-student total is below the minimum.</p>}
            <p className="mt-3 text-sm text-slate-700">This quote expires at {date(quote.expiresAt)}. Payment submission is not yet available in this screen; do not treat this quote as a payment confirmation.</p>
          </section>}

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-bold">Subscription history</h3>
            {history.length ? <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Plan</th><th className="p-3">Period</th><th className="p-3">Student count</th><th className="p-3">Amount</th><th className="p-3">Status</th><th className="p-3">Created</th></tr></thead>
              <tbody>{history.map(item => <tr key={item.id} className="border-t border-slate-100"><td className="p-3 font-semibold">{item.tierName}</td><td className="p-3">{item.academicYear || '—'} · {item.term || '—'}</td><td className="p-3">{Number(item.studentCountAtBilling || 0).toLocaleString('en-NG')}</td><td className="p-3">{money(item.amountDueKobo)}</td><td className="p-3"><Status value={item.status} /></td><td className="p-3">{date(item.createdAt)}</td></tr>)}</tbody>
            </table></div> : <p className="mt-3 text-sm text-slate-500">No previous subscriptions found.</p>}
          </section>
        </>}
      </section>
    </main>
  );
}
