import { isSchoolAdmin } from '../roles.js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, post, token, savedUser } from '../../../js/api.js';

const button = 'inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50';
const primary = button + ' bg-blue-700 text-white hover:bg-blue-800';
const secondary = button + ' border border-slate-300 bg-white text-slate-700 hover:bg-slate-50';
const money = (kobo) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(Number(kobo || 0) / 100);
const date = (value) => value ? new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)) : '—';

function Status({ value }) {
  const label = String(value || 'not subscribed').replaceAll('_', ' ');
  const tone = ['active', 'trial', 'due_soon', 'grace'].includes(value)
    ? 'bg-emerald-50 text-emerald-800'
    : value === 'payment_submitted' || value === 'pending_review'
      ? 'bg-amber-50 text-amber-800'
      : 'bg-slate-100 text-slate-700';
  return <span className={'inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ' + tone}>{label}</span>;
}

function escapeHtml(value) { return String(value ?? '').replace(/[&<>\"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;' }[character])); }

function downloadReceipt(invoice, schoolName) {
  const safe = Object.fromEntries(Object.entries(invoice).map(([key, value]) => [key, escapeHtml(value)]));
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${safe.receiptNumber}</title>
  <style>body{font:16px Arial,sans-serif;color:#0f172a;max-width:720px;margin:40px auto;padding:24px}h1{color:#1d4ed8}table{width:100%;border-collapse:collapse;margin:24px 0}td{padding:12px;border-bottom:1px solid #e2e8f0}td:last-child{text-align:right;font-weight:bold}.muted{color:#64748b}.total{font-size:22px;font-weight:bold}</style></head><body>
  <h1>NEXTECH SMS</h1><h2>Payment receipt</h2><p class="muted">${escapeHtml(schoolName || 'School')} · ${invoice.receiptIssuedAt ? date(invoice.receiptIssuedAt) : date(new Date())}</p>
  <table><tr><td>Receipt number</td><td>${safe.receiptNumber}</td></tr><tr><td>Invoice number</td><td>${safe.invoiceNumber}</td></tr><tr><td>Payment reference</td><td>${safe.paymentReference}</td></tr><tr><td>Plan</td><td>${safe.tierName}</td></tr><tr><td>Academic term</td><td>${safe.academicYear} · ${safe.term}</td></tr><tr><td>Students billed</td><td>${Number(invoice.studentCount || 0).toLocaleString('en-NG')}</td></tr><tr><td>Confirmed</td><td>${date(invoice.confirmedAt || invoice.receiptIssuedAt)}</td></tr></table>
  <p class="total">Amount paid: ${money(invoice.totalKobo)}</p><p class="muted">This receipt confirms payment recorded by NEXTECH SMS.</p></body></html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = (invoice.receiptNumber || 'nextech-receipt') + '.html';
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function FeatureSubscriptionsPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const [tiers, setTiers] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [lifecycle, setLifecycle] = useState(null);
  const [history, setHistory] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [instructions, setInstructions] = useState({});
  const [activeInvoice, setActiveInvoice] = useState(null);
  const [selectedTier, setSelectedTier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [catalogue, current, past, invoiceRows, paymentInstructions] = await Promise.all([
        get('/billing/tiers'),
        get('/billing/subscription'),
        get('/billing/history'),
        get('/billing/invoices'),
        get('/billing/payment-instructions'),
      ]);
      setTiers(catalogue.data || []);
      setSubscription(current.subscription || null);
      setLifecycle(current.lifecycle || current.subscription?.lifecycle || null);
      setHistory(past.data || []);
      const invoiceList = invoiceRows.data || [];
      setInvoices(invoiceList);
      const isOutstanding = row =>
        row.status === 'payment_submitted' || row.paymentStatus === 'pending_review' || row.status === 'invoiced';
      const isAvailable = row => row.tierAvailabilityStatus === 'live' && row.tierIsAvailable !== false;
      const outstandingInvoice = invoiceList.find(row => isOutstanding(row) && isAvailable(row))
        || invoiceList.find(isOutstanding);
      setActiveInvoice(outstandingInvoice || null);
      setInstructions(paymentInstructions || {});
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

  async function renewWithTier(tier) {
    if (activeInvoice && ['invoiced', 'payment_submitted'].includes(activeInvoice.status)) {
      setNotice('You already have an invoice for this term. Continue with the invoice below instead of creating another one.');
      return;
    }
    setSelectedTier(tier.id);
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const quote = await post('/billing/quote', { tierId: tier.id });
      const result = await post('/billing/invoices', { quoteId: quote.quoteId });
      const invoice = {
        ...result.invoice,
        tierName: tier.name,
        tierCode: tier.code,
        tierAvailabilityStatus: tier.availabilityStatus || 'live',
        tierIsAvailable: tier.isAvailable !== false,
      };
      setActiveInvoice(invoice);
      setNotice('Your renewal invoice is ready. The student count is fixed for this term; later admissions are billed next term.');
      await loadInvoicesOnly();
    } catch (err) {
      setError(err.message || 'Could not create your renewal invoice.');
    } finally {
      setSaving(false);
    }
  }

  async function loadInvoicesOnly() {
    try {
      const result = await get('/billing/invoices');
      setInvoices(result.data || []);
    } catch (err) {
      setError(err.message || 'Invoice history could not be refreshed.');
    }
  }

  async function markPaid(invoice) {
    if (!bankDetailsConfigured) {
      setError('NEXTECH has not configured bank transfer details yet. Do not transfer money or submit payment until the official details are available.');
      return;
    }
    if (invoice.tierAvailabilityStatus !== 'live' || invoice.tierIsAvailable === false) {
      setError('This subscription tier is not currently available. Contact NEXTECH before making a payment.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await post('/billing/invoices/' + invoice.id + '/paid', {});
      const waiting = { ...invoice, status: 'payment_submitted', paymentStatus: 'pending_review', paymentId: result.paymentId };
      setActiveInvoice(waiting);
      setInvoices(rows => rows.map(row => row.id === invoice.id ? { ...row, ...waiting } : row));
      setNotice('Your payment is waiting for Nextech confirmation. Send your transfer proof using the WhatsApp contact below.');
    } catch (err) {
      setError(err.message || 'Could not submit payment confirmation.');
    } finally {
      setSaving(false);
    }
  }

  function whatsappLink(invoice) {
    const number = String(instructions.whatsappNumber || '').replace(/[^0-9]/g, '');
    if (!number) return null;
    const message = 'Hello NEXTECH SMS. We have paid invoice ' + invoice.invoiceNumber + '. Payment reference: ' + invoice.paymentReference + '. School: ' + (instructions.schoolCode || user.schoolCode || '');
    return 'https://wa.me/' + number + '?text=' + encodeURIComponent(message);
  }

  if (!token() || !user || !isSchoolAdmin(user)) return null;

  const state = lifecycle?.state || 'read_only';
  const bankDetailsConfigured = Boolean(
    instructions.bankName?.trim() && instructions.accountName?.trim() && instructions.accountNumber?.trim()
  );
  const tierLabel = subscription?.tierName || (subscription?.tierCode ? subscription.tierCode.replaceAll('_', ' ') : 'No subscription');

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <section className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <p className="text-sm font-semibold text-blue-700">School billing</p>
          <h1 className="mt-1 text-3xl font-extrabold">Billing and subscription</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-600">Review your plan, renew by bank transfer and download confirmed receipts. New students added after an invoice is created are counted in the next term.</p>
        </div>

        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

        {loading ? <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading billing information…</p> : <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm text-slate-500">Current plan</p>
                <h2 className="mt-1 text-xl font-bold">{tierLabel}</h2>
                <div className="mt-2"><Status value={state}/></div>
              </div>
              <div className="text-sm text-slate-600">
                <p><strong>Trial ends:</strong> {date(subscription?.trialEndsAt)}</p>
                <p className="mt-1"><strong>Paid period ends:</strong> {date(subscription?.endsAt)}</p>
                <p className="mt-1"><strong>Read-only begins:</strong> {date(lifecycle?.readOnlyAt)}</p>
                {subscription?.pendingTierId && <p className="mt-2 font-semibold text-blue-700">A plan change is scheduled for renewal.</p>}
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <div><h2 className="text-xl font-bold">Renew your subscription</h2><p className="mt-1 text-sm text-slate-500">Choose the plan for the next term. The invoice records the student count and price at creation. {subscription?.pendingTierName ? ('Nextech has scheduled ' + subscription.pendingTierName + ' for this renewal.') : ''}</p></div>
            <div className="grid gap-4 lg:grid-cols-3">
              {tiers.map((tier) => {
                const availabilityStatus = tier.availabilityStatus || (tier.isAvailable ? 'live' : 'coming_soon');
                const planScheduled = Boolean(subscription?.pendingTierId);
                const available = availabilityStatus !== 'coming_soon' && (!planScheduled || tier.id === subscription.pendingTierId);
                const benefits = tier.code === 'tier_1'
                  ? ['Student records and admissions', 'Teacher and staff management', 'Classes, subjects and attendance', 'Published results']
                  : tier.code === 'tier_2'
                    ? ['Everything in Tier 1', 'Parent Portal tools', 'Parent-school communication', 'Teacher communication tools']
                    : ['Student passport photos', 'QR verification on result sheets', 'Staff, admin and parent profile pictures'];
                return <article key={tier.id} className={'flex flex-col rounded-2xl border bg-white p-5 shadow-sm ' + (selectedTier === tier.id ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200')}>
                  <div className="flex items-start justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-wider text-blue-700">{tier.code.replaceAll('_', ' ')}</p><h3 className="mt-1 text-lg font-bold">{tier.name}</h3></div><Status value={availabilityStatus}/></div>
                  <p className="mt-4 text-2xl font-bold">{money(tier.pricePerStudentKobo)}<span className="ml-1 text-xs font-medium text-slate-500">/ student / term</span></p>
                  <p className="mt-1 text-xs text-slate-500">Minimum invoice: {money(tier.minimumInvoiceKobo)}</p>
                  <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-600">{benefits.map(item => <li key={item}>✓ {item}</li>)}</ul>
                  <button type="button" className={available ? primary + ' mt-6 w-full' : secondary + ' mt-6 w-full'} disabled={!available || saving || Boolean(activeInvoice)} onClick={() => renewWithTier(tier)}>
                    {saving && selectedTier === tier.id ? 'Preparing invoice…' : activeInvoice ? 'Continue existing invoice below' : available ? (planScheduled ? 'Renew with scheduled plan' : 'Renew with this plan') : (planScheduled ? (tier.id === subscription.pendingTierId ? 'Renew with scheduled plan' : 'Not selected') : 'Coming soon')}
                  </button>
                </article>;
              })}
            </div>
          </section>

          {activeInvoice && <section className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-blue-700">Renewal invoice</p><h2 className="mt-1 text-xl font-bold">{activeInvoice.invoiceNumber}</h2><p className="mt-1 text-sm text-slate-500">{activeInvoice.tierName} · {activeInvoice.academicYear} · {activeInvoice.term}</p></div><Status value={activeInvoice.paymentStatus || activeInvoice.status}/></div>
            <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
              <p><span className="text-slate-500">Students counted:</span> <strong>{Number(activeInvoice.studentCount || 0).toLocaleString('en-NG')}</strong></p>
              <p><span className="text-slate-500">Per-student rate:</span> <strong>{money(activeInvoice.pricePerStudentKobo)}</strong></p>
              <p><span className="text-slate-500">Minimum invoice:</span> <strong>{money(activeInvoice.minimumInvoiceKobo)}</strong></p>
              <p><span className="text-slate-500">Due date:</span> <strong>{date(activeInvoice.dueDate || activeInvoice.termStartDate)}</strong></p>
              <p className="sm:col-span-2"><span className="text-slate-500">Payment reference:</span> <strong className="break-all">{activeInvoice.paymentReference}</strong></p>
              <p className="sm:col-span-2 text-xl font-extrabold">Amount due: {money(activeInvoice.totalKobo)}</p>
            </div>
            <div className="mt-4 rounded-xl border border-slate-200 p-4">
              <h3 className="font-bold">Bank transfer details</h3>
              {(activeInvoice.tierAvailabilityStatus !== 'live' || activeInvoice.tierIsAvailable === false) && <p role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">This plan is currently unavailable and cannot be activated. Contact NEXTECH before making or retrying a payment.</p>}
              {bankDetailsConfigured
                ? <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Bank</dt><dd className="font-semibold">{instructions.bankName}</dd></div><div><dt className="text-slate-500">Account name</dt><dd className="font-semibold">{instructions.accountName}</dd></div><div><dt className="text-slate-500">Account number</dt><dd className="font-semibold">{instructions.accountNumber}</dd></div></dl>
                : <p role="alert" className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Payment instructions are not configured yet. Do not transfer money. Contact NEXTECH to obtain the official bank details; payment submission will become available once they are configured.</p>}
              {bankDetailsConfigured && <p className="mt-3 text-xs text-slate-500">Use the exact payment reference above when making your transfer.</p>}
            </div>
            {activeInvoice.status === 'payment_submitted' || activeInvoice.paymentStatus === 'pending_review'
              ? <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="font-semibold text-amber-900">Waiting for NEXTECH</p><p className="mt-1 text-sm text-amber-800">Your payment notification has been received. NEXTECH must verify the transfer before your subscription becomes active.</p>{whatsappLink(activeInvoice) && <a className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white" href={whatsappLink(activeInvoice)} target="_blank" rel="noreferrer">Send transfer proof on WhatsApp</a>}</div>
              : activeInvoice.status === 'paid' || activeInvoice.paymentStatus === 'approved'
                ? <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="font-semibold text-emerald-900">Payment confirmed</p><p className="mt-1 text-sm text-emerald-800">Your subscription payment has been confirmed. Your receipt is available in payment history.</p></div>
                : <div className="mt-4 flex flex-wrap gap-3"><button type="button" className={primary} disabled={saving || !bankDetailsConfigured || activeInvoice.tierAvailabilityStatus !== 'live' || activeInvoice.tierIsAvailable === false} onClick={() => markPaid(activeInvoice)}>{saving ? 'Submitting…' : 'I have paid'}</button>{whatsappLink(activeInvoice) && <a className={secondary} href={whatsappLink(activeInvoice)} target="_blank" rel="noreferrer">Send proof on WhatsApp</a>}</div>}
          </section>}

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold">Payment history and receipts</h2>
            {invoices.length ? <div className="mt-3 space-y-3">{invoices.map(invoice => <article key={invoice.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{invoice.invoiceNumber}</p><p className="mt-1 text-sm text-slate-500">{invoice.tierName} · {invoice.academicYear} · {invoice.term} · {Number(invoice.studentCount || 0)} students</p></div><Status value={invoice.paymentStatus || invoice.status}/></div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3"><p className="font-bold">{money(invoice.totalKobo)} <span className="text-xs font-normal text-slate-500">Ref: {invoice.paymentReference}</span></p>{invoice.receiptNumber && <button type="button" className={secondary} onClick={() => downloadReceipt(invoice, user.schoolName)}>Download receipt</button>}
                {['invoiced', 'payment_submitted'].includes(invoice.status) && <button type="button" className={secondary} onClick={() => setActiveInvoice(invoice)}>View invoice</button>}</div>
            </article>)}</div> : <p className="mt-3 text-sm text-slate-500">No invoices or payments have been recorded yet.</p>}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-bold">Subscription history</h2>
            {history.length ? <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Plan</th><th className="p-3">Period</th><th className="p-3">Students</th><th className="p-3">Amount</th><th className="p-3">Status</th></tr></thead><tbody>{history.map(item => <tr key={item.id} className="border-t border-slate-100"><td className="p-3 font-semibold">{item.tierName}</td><td className="p-3">{item.academicYear || '—'} · {item.term || '—'}</td><td className="p-3">{Number(item.studentCountAtBilling || 0).toLocaleString('en-NG')}</td><td className="p-3">{money(item.amountDueKobo)}</td><td className="p-3"><Status value={item.status}/></td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-slate-500">No previous subscriptions found.</p>}
          </section>
        </>}
      </section>
    </main>
  );
}
