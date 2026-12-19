import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_URL } from '../../../js/config.js';

const input = 'mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100';
const money = (minorUnits, currency = 'NGN') => new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency,
  maximumFractionDigits: 2,
}).format(Number(minorUnits || 0) / 100);

export default function SchoolRegistrationPage() {
  const [form, setForm] = useState({ schoolName: '', academicYear: '', address: '', principal: '', applicantName: '', applicantEmail: '', applicantPhone: '', password: '' });
  const [tiers, setTiers] = useState([]);
  const [pricingLoading, setPricingLoading] = useState(true);
  const [pricingError, setPricingError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    fetch(API_URL + '/public/tiers')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Subscription plans are temporarily unavailable.')))
      .then(payload => { if (active) setTiers(Array.isArray(payload.data) ? payload.data : []); })
      .catch(err => { if (active) setPricingError(err.message || 'Unable to load subscription plans.'); })
      .finally(() => { if (active) setPricingLoading(false); });
    return () => { active = false; };
  }, []);

  function update(event) {
    setForm(current => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(API_URL + '/public/school-applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Could not submit your application.');
      setResult(payload);
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 flex items-center justify-between">
          <div><p className="text-xs font-bold uppercase tracking-widest text-blue-700">Nextech SMS</p><h1 className="text-2xl font-bold">Register your school</h1></div>
          <Link to="/login" className="text-sm font-semibold text-blue-700">School sign in</Link>
        </header>
        {result ? (
          <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
            <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-xl text-emerald-700">✓</div>
            <h2 className="text-xl font-bold">Application submitted successfully</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{result.message || 'Your registration is awaiting review by the Nextech platform team.'}</p>
            <p className="mt-4 text-sm text-slate-500">Application reference: <strong>{result.application?.id || 'Submitted'}</strong></p>
            <p className="mt-2 text-sm text-slate-500">Your school account and school code will be created after approval. Please keep your registration email and password secure.</p>
            <Link to="/login" className="mt-5 inline-block rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white">Go to sign in</Link>
          </section>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(260px,.8fr)]">
            <form onSubmit={submit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <div><h2 className="text-lg font-bold">School information</h2><p className="mt-1 text-sm text-slate-500">Submit your school details and administrator account for review.</p></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium sm:col-span-2">School name<input required maxLength={160} name="schoolName" value={form.schoolName} onChange={update} className={input} /></label>
                <label className="text-sm font-medium">Academic year<input required maxLength={20} name="academicYear" placeholder="2026/2027" value={form.academicYear} onChange={update} className={input} /></label>
                <label className="text-sm font-medium">Principal's name<input maxLength={160} name="principal" value={form.principal} onChange={update} className={input} placeholder="The Principal" /></label>
                <label className="text-sm font-medium sm:col-span-2">School address<textarea maxLength={500} rows="2" name="address" value={form.address} onChange={update} className={input} /></label>
              </div>
              <div className="border-t border-slate-100 pt-4">
                <h2 className="text-lg font-bold">School administrator</h2>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-medium">Full name<input required minLength={2} maxLength={160} name="applicantName" value={form.applicantName} onChange={update} className={input} /></label>
                  <label className="text-sm font-medium">Phone number<input maxLength={40} name="applicantPhone" value={form.applicantPhone} onChange={update} className={input} /></label>
                  <label className="text-sm font-medium sm:col-span-2">Email address<input required type="email" maxLength={254} name="applicantEmail" value={form.applicantEmail} onChange={update} className={input} /></label>
                  <label className="text-sm font-medium sm:col-span-2">Create password<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" name="password" value={form.password} onChange={update} className={input} /><span className="mt-1 block text-xs text-slate-500">Use at least 12 characters. You will use this password after your school is approved.</span></label>
                </div>
              </div>
              {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              <button disabled={busy} className="w-full rounded-xl bg-blue-700 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Submitting application…' : 'Submit school application'}</button>
              <p className="text-xs leading-5 text-slate-500">Submitting an application does not immediately create an active school account. The Nextech platform team reviews applications before provisioning.</p>
            </form>
            <aside className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div><h2 className="font-bold">Subscription plans</h2><p className="mt-1 text-sm leading-6 text-slate-500">Nextech offers three school-management tiers, priced per student each term.</p></div>
              {pricingLoading ? <p className="text-sm text-slate-500">Loading subscription plans…</p>
                : pricingError ? <p role="status" className="text-sm text-amber-700">{pricingError}</p>
                  : tiers.length ? <div className="space-y-3">{tiers.map(tier => {
                    const status = tier.availabilityStatus || (tier.isAvailable ? 'live' : 'coming_soon');
                    return <div key={tier.code} className="border-t border-slate-100 pt-3">
                      <div className="flex items-start justify-between gap-3"><strong className="text-sm">{tier.name}</strong><span className="text-xs capitalize text-slate-500">{status.replaceAll('_', ' ')}</span></div>
                      <p className="mt-1 text-sm font-bold">{money(tier.pricePerStudentKobo, tier.currency)} <span className="font-normal text-slate-500">/ student / term</span></p>
                      <p className="mt-1 text-xs text-slate-500">Minimum invoice: {money(tier.minimumInvoiceKobo, tier.currency)}</p>
                    </div>;
                  })}</div>
                  : <p className="text-sm text-slate-500">Subscription plans are not available at the moment.</p>}
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
