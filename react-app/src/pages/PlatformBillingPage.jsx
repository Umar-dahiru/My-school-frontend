import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { platformRequest, platformToken, platformUser } from '../services/platformApi.js';
import { useConfirmDialog } from '../components/ConfirmDialog.jsx';

const primary = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50';
const secondary = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const money = (kobo) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(Number(kobo || 0) / 100);
const date = (value) => value ? new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)) : '—';

function stateLabel(state) {
  return String(state || 'read_only').replaceAll('_', ' ');
}

export default function PlatformBillingPage() {
  const navigate = useNavigate();
  const user = platformUser();
  const { confirm, prompt } = useConfirmDialog();
  const [schools, setSchools] = useState([]);
  const [waiting, setWaiting] = useState([]);
  const [tiers, setTiers] = useState([]);
  const [plans, setPlans] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [billing, catalogue] = await Promise.all([
        platformRequest('/platform/billing'),
        platformRequest('/platform/tiers'),
      ]);
      setSchools(billing.schools || []);
      setWaiting(billing.waitingPayments || []);
      setTiers(catalogue.data || []);
    } catch (err) {
      if (err?.name === 'SessionExpiredError') {
        navigate('/platform/login', { replace: true });
        return;
      }
      setError(err.message || 'Unable to load subscription billing.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    if (!platformToken() || !user?.isPlatformAdmin) { navigate('/platform/login', { replace: true }); return; }
    load();
  }, [load, navigate, user?.isPlatformAdmin]);

  async function act(key, path, method, body, success) {
    setSaving(key);
    setError('');
    setNotice('');
    try {
      await platformRequest(path, { method, body });
      setNotice(success);
      await load();
    } catch (err) {
      setError(err.message || 'The billing action could not be completed.');
    } finally {
      setSaving('');
    }
  }

  async function confirmPayment(payment) {
    const approved = await confirm({ title: 'Confirm bank transfer', message: 'Confirm that the transfer for invoice ' + payment.invoiceNumber + ' has reached the NEXTECH account? This activates the subscription and issues a receipt.', confirmLabel: 'Confirm payment' });
    if (!approved) return;
    const note = await prompt({ title: 'Payment review note', message: 'Add an optional note for the audit record.', label: 'Review note', placeholder: 'Optional note', skipLabel: 'No note', skipValue: '' });
    if (note === null) return;
    await act(payment.paymentId, '/platform/billing/payments/' + payment.paymentId + '/confirm', 'POST', { note }, 'Payment confirmed. The school subscription is active and a receipt has been issued.');
  }

  async function extendTrial(school) {
    const rawDays = await prompt({ title: 'Extend school trial', message: 'Enter the number of extra days (1 to 14). This is available only once per school.', label: 'Extra days', placeholder: '7', requiredMinLength: 1, validationMessage: 'Enter 1 to 14 days.' });
    if (rawDays === null) return;
    const days = Number(rawDays);
    if (!Number.isInteger(days) || days < 1 || days > 14) { setError('Enter a whole number from 1 to 14 days.'); return; }
    const reason = await prompt({ title: 'Reason for extension', message: 'This reason is saved in the platform audit record.', label: 'Reason', requiredMinLength: 3 });
    if (reason === null) return;
    const approved = await confirm({ title: 'Confirm trial extension', message: 'Extend ' + school.schoolName + ' by ' + days + ' day(s)? This can only be done once.', confirmLabel: 'Extend trial' });
    if (!approved) return;
    await act(school.schoolId, '/platform/billing/schools/' + school.schoolId + '/trial-extension', 'POST', { days, reason }, 'Trial extended.');
  }

  async function changePlan(school) {
    const tierId = plans[school.schoolId];
    if (!tierId) { setError('Choose a plan first.'); return; }
    const tier = tiers.find(item => item.id === tierId);
    const reason = await prompt({ title: 'Reason for plan change', message: 'The selected plan starts at the next confirmed renewal.', label: 'Reason', requiredMinLength: 3 });
    if (reason === null) return;
    const approved = await confirm({ title: 'Schedule plan change', message: 'Schedule ' + (tier?.name || 'the selected plan') + ' for ' + school.schoolName + ' at its next confirmed renewal?', confirmLabel: 'Schedule change' });
    if (!approved) return;
    await act(school.schoolId, '/platform/billing/schools/' + school.schoolId + '/plan', 'PATCH', { tierId, reason }, 'Plan change scheduled for the next confirmed renewal.');
  }

  async function suspend(school) {
    const reason = await prompt({ title: 'Reason for suspension', message: 'The school will keep access to safe read-only information. No school data is deleted.', label: 'Reason', requiredMinLength: 3 });
    if (reason === null) return;
    const approved = await confirm({ title: 'Suspend school', tone: 'danger', message: 'Suspend ' + school.schoolName + '? The school will move to read-only access.', confirmLabel: 'Suspend school' });
    if (!approved) return;
    await act(school.schoolId, '/platform/billing/schools/' + school.schoolId + '/suspend', 'POST', { reason }, 'Subscription suspended. School data remains readable.');
  }

  async function reactivate(school) {
    const reason = await prompt({ title: 'Reason for reactivation', message: 'The stored subscription dates will remain unchanged.', label: 'Reason', requiredMinLength: 3 });
    if (reason === null) return;
    const approved = await confirm({ title: 'Reactivate school', message: 'Reactivate ' + school.schoolName + ' using its existing subscription dates?', confirmLabel: 'Reactivate' });
    if (!approved) return;
    await act(school.schoolId, '/platform/billing/schools/' + school.schoolId + '/reactivate', 'POST', { reason }, 'Subscription reactivated using its existing dates.');
  }

  if (!platformToken() || !user?.isPlatformAdmin) return null;

  return <main className="min-h-screen bg-slate-50 text-slate-900">
    <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4">
      <div><p className="text-xs font-bold uppercase tracking-widest text-blue-700">NEXTECH SMS</p><h1 className="text-lg font-bold">Subscription billing</h1></div>
      <nav className="flex flex-wrap items-center gap-3 text-sm font-semibold"><Link to="/platform/operations" className="text-slate-600">Platform operations</Link><Link to="/platform/tiers" className="text-slate-600">Tier pricing</Link><Link to="/platform" className="text-blue-700">Overview</Link></nav>
    </div></header>
    <section className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <div><h2 className="text-2xl font-bold">Renewals and payment review</h2><p className="mt-1 text-sm text-slate-500">Waiting payments appear first. Every action requires confirmation and is written to the platform audit trail.</p></div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <div className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={load}>Refresh</button><span className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">{waiting.length} waiting for confirmation</span></div>
      {loading ? <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading billing queue…</p> : <>
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Waiting for confirmation</h2>
          {waiting.length ? waiting.map(payment => <article key={payment.paymentId} className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold">{payment.schoolName}</h3><p className="mt-1 text-sm text-slate-500">{payment.schoolCode} · {payment.invoiceNumber} · {payment.tierName}</p><p className="mt-1 text-sm text-slate-600">{payment.academicYear} · {payment.term} · {Number(payment.studentCount || 0)} students</p><p className="mt-1 break-all text-xs text-slate-500">Reference: {payment.paymentReference}</p></div><div className="text-right"><p className="text-xl font-extrabold">{money(payment.amountKobo)}</p><p className="text-xs text-slate-500">Submitted {date(payment.submittedAt)}</p></div></div>
            {(payment.tierAvailabilityStatus !== 'live' || payment.tierIsAvailable === false) && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">This plan is not currently available. Do not activate this payment; contact the school before taking further action.</p>}
            <div className="mt-3 flex justify-end"><button type="button" className={primary} disabled={saving === payment.paymentId || payment.tierAvailabilityStatus !== 'live' || payment.tierIsAvailable === false} onClick={() => confirmPayment(payment)}>{saving === payment.paymentId ? 'Confirming…' : payment.tierAvailabilityStatus !== 'live' || payment.tierIsAvailable === false ? 'Plan unavailable' : 'Confirm payment'}</button></div>
          </article>) : <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">No payments are waiting for confirmation.</p>}
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold">Schools and subscription status</h2>
          {schools.map(school => <article key={school.schoolId} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold">{school.schoolName}</h3><p className="mt-1 text-sm text-slate-500">{school.schoolCode}</p><p className="mt-1 text-sm text-slate-700">Plan: <strong>{school.tierName || 'No plan'}</strong>{school.pendingTierName && <span className="text-blue-700"> · Next: {school.pendingTierName}</span>}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize">{stateLabel(school.lifecycle?.state)}</span></div>
            <div className="grid gap-2 text-sm sm:grid-cols-3"><p><span className="text-slate-500">Trial end:</span> <strong>{date(school.trialEndsAt)}</strong></p><p><span className="text-slate-500">Period end:</span> <strong>{date(school.endsAt)}</strong></p><p><span className="text-slate-500">Days left:</span> <strong>{Number(school.lifecycle?.daysLeft || 0)}</strong></p><p><span className="text-slate-500">Amount due:</span> <strong>{money(school.amountDueKobo)}</strong></p></div>
            <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
              <label className="text-sm font-medium">Change plan at next renewal<select className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5" value={plans[school.schoolId] || school.pendingTierId || ''} onChange={e => setPlans(current => ({ ...current, [school.schoolId]: e.target.value }))}><option value="">Choose a plan</option>{tiers.filter(t => t.availabilityStatus !== 'coming_soon').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              <div className="flex flex-wrap items-end gap-2"><button type="button" className={secondary} disabled={saving === school.schoolId} onClick={() => changePlan(school)}>Save plan change</button>{school.storedStatus === 'trial' && !school.trialExtendedAt && <button type="button" className={secondary} disabled={saving === school.schoolId} onClick={() => extendTrial(school)}>Extend trial</button>}</div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">{school.adminSuspendedAt ? <button type="button" className={primary} disabled={saving === school.schoolId} onClick={() => reactivate(school)}>Reactivate</button> : <button type="button" className={secondary} disabled={saving === school.schoolId} onClick={() => suspend(school)}>Suspend</button>}</div>
          </article>)}
          {!schools.length && <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">No schools found.</p>}
        </section>
      </>}
    </section>
  </main>;
}
