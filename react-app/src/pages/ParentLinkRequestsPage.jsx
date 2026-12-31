import { useCallback, useEffect, useState } from 'react';
import ProfileAvatar from '../components/ProfileAvatar.jsx';
import { get, patch } from '../../../js/api.js';

function friendlyError(error, fallback) {
  const message = String(error?.message || '');
  if (!message || /\b(?:HTTP|SQLSTATE|stack trace|internal server)\b/i.test(message)) return fallback;
  return message;
}

export default function ParentLinkRequestsPage() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirmation, setConfirmation] = useState(null);
  const [reason, setReason] = useState('');
  const limit = 20;
  const pages = Math.max(1, Math.ceil(total / limit));

  const load = useCallback(async (nextPage = page, query = appliedSearch) => {
    setLoading(true); setError('');
    try {
      const result = await get('/parent-links/requests', { status: 'pending', q: query, page: nextPage, limit });
      setItems(result.data || []);
      setTotal(Number(result.total || 0));
      setPage(Number(result.page || nextPage));
    } catch (cause) {
      setError(friendlyError(cause, 'We could not load parent link requests. Please try again.'));
    } finally { setLoading(false); }
  }, [page, appliedSearch]);

  useEffect(() => { load(1, ''); }, []);

  async function decide() {
    if (!confirmation) return;
    setBusyId(confirmation.item.id); setError(''); setNotice('');
    try {
      await patch('/parent-links/' + encodeURIComponent(confirmation.item.id) + '/decision', {
        decision: confirmation.decision,
        note: confirmation.decision === 'rejected' ? reason.trim() : '',
      });
      setNotice(confirmation.decision === 'approved' ? 'The parent link has been approved.' : 'The parent link has been declined.');
      setConfirmation(null); setReason('');
      await load(page, appliedSearch);
    } catch (cause) {
      setError(friendlyError(cause, 'We could not update this request. Please try again.'));
    } finally { setBusyId(''); }
  }

  function openConfirmation(item, decision) {
    setReason('');
    setConfirmation({ item, decision });
  }

  function submitSearch(event) {
    event.preventDefault();
    setAppliedSearch(search.trim());
    load(1, search.trim());
  }

  return <main className="parent-admin-area mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
    <div className="mb-6"><p className="text-base font-semibold text-blue-700">School administration</p><h1 className="mt-1 text-2xl font-bold text-slate-950">Parent link requests</h1><p className="mt-2 text-base text-slate-600">Check each request against the student record before making a decision.</p></div>
    <form onSubmit={submitSearch} className="mb-5 flex flex-col gap-2 sm:flex-row">
      <label className="sr-only" htmlFor="parent-request-search">Search parent or child</label>
      <input id="parent-request-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search parent, phone, email or child" className="min-h-12 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-base" />
      <button type="submit" className="min-h-12 rounded-xl bg-blue-700 px-5 font-semibold text-white">Search</button>
    </form>
    {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-base text-red-700"><p>{error}</p><button type="button" onClick={() => load(page, appliedSearch)} className="mt-2 min-h-11 font-semibold underline">Try again</button></div>}
    {notice && <p role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-base text-emerald-800">{notice}</p>}
    {loading ? <p className="rounded-xl border border-slate-200 bg-white p-6 text-base text-slate-600" aria-live="polite">Loading requests…</p>
      : items.length ? <div className="space-y-3">{items.map(item => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-950">{item.studentName}</h2><p className="mt-1 text-base text-slate-700">{item.className} · Admission {item.admissionNumber}</p></div><span className="rounded-full bg-amber-50 px-3 py-1 text-base font-semibold text-amber-800">Waiting for approval</span></div>
        <div className="mt-4 grid gap-3 text-base sm:grid-cols-2">
          <p className="flex items-center gap-2"><ProfileAvatar person={{ id: item.parentId, name: item.parentName, hasProfilePhoto: item.hasProfilePhoto }} role="parent" size="sm"/><span><span className="text-slate-500">Parent: </span><strong>{item.parentName}</strong></span></p>
          <p><span className="text-slate-500">Relationship: </span>{item.relationship}</p>
          <p><span className="text-slate-500">Email: </span>{item.parentEmail}</p>
          <p><span className="text-slate-500">Phone: </span>{item.parentPhone || 'Not provided'}</p>
        </div>
        <div className="mt-5 flex flex-wrap gap-2"><button type="button" disabled={Boolean(busyId)} onClick={() => openConfirmation(item, 'approved')} className="min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:opacity-50">Approve link</button><button type="button" disabled={Boolean(busyId)} onClick={() => openConfirmation(item, 'rejected')} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold text-slate-700 disabled:opacity-50">Decline</button></div>
      </article>)}</div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"><h2 className="text-lg font-semibold text-slate-900">No pending requests</h2><p className="mt-2 text-base text-slate-600">There are no parent link requests waiting for a decision.</p></div>}
    {!loading && total > limit && <div className="mt-5 flex items-center justify-between gap-3"><button type="button" disabled={page <= 1} onClick={() => load(page - 1, appliedSearch)} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold disabled:opacity-40">Previous</button><p className="text-base text-slate-600">Page {page} of {pages}</p><button type="button" disabled={page >= pages} onClick={() => load(page + 1, appliedSearch)} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold disabled:opacity-40">Next</button></div>}
    {confirmation && <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="parent-link-confirm-title"><section className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"><h2 id="parent-link-confirm-title" className="text-xl font-bold text-slate-900">{confirmation.decision === 'approved' ? 'Approve this parent link?' : 'Decline this parent link?'}</h2><p className="mt-2 text-base text-slate-600">This decision is final. To change it later, an administrator must explicitly unlink the relationship.</p>{confirmation.decision === 'rejected' && <label className="mt-4 block text-base font-semibold text-slate-800">Reason (optional)<textarea rows={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-base" placeholder="Add a short reason for the parent." /></label>}<div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => setConfirmation(null)} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold">Cancel</button><button type="button" disabled={Boolean(busyId)} onClick={decide} className="min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white">{busyId ? 'Saving…' : 'Confirm decision'}</button></div></section></div>}
  </main>;
}
