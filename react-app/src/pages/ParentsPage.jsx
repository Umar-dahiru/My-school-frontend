import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get, savedUser } from '../../../js/api.js';

function roleOf(user) {
  return String(user?.membershipRole || user?.role || '').trim().toLowerCase().replace(/[ -]+/g, '_');
}
function friendlyError(error) {
  const message = String(error?.message || '');
  return !message || /\b(?:HTTP|SQLSTATE|stack trace|internal server)\b/i.test(message) ? 'We could not load parent records. Please try again.' : message;
}

export default function ParentListPage() {
  const navigate = useNavigate();
  const user = savedUser();
  const role = roleOf(user);
  const isAdmin = ['admin', 'school_admin', 'administrator'].includes(role);
  const isTeacher = role === 'teacher';
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const limit = 25;
  const pageCount = Math.max(1, Math.ceil(total / limit));

  const load = useCallback(async (nextPage = page, query = appliedSearch, nextStatus = status) => {
    setLoading(true); setError('');
    try {
      if (isAdmin) {
        const result = await get('/parent-links/parents', { q: query, status: nextStatus, page: nextPage, limit });
        setRows(result.data || []);
        setTotal(Number(result.total || 0));
        setPage(Number(result.page || nextPage));
      } else if (isTeacher) {
        const result = await get('/parent-links/class-parents');
        const searchTerm = query.toLowerCase();
        const filtered = (result.data || []).filter(item => !searchTerm || [item.parentName, item.parentEmail, item.parentPhone, item.studentName, item.className].some(value => String(value || '').toLowerCase().includes(searchTerm)));
        setRows(filtered);
        setTotal(filtered.length);
        setPage(1);
      } else {
        throw new Error('You do not have access to parent records.');
      }
    } catch (cause) {
      setError(friendlyError(cause));
    } finally { setLoading(false); }
  }, [isAdmin, isTeacher, page, appliedSearch, status]);

  useEffect(() => { load(1, '', ''); }, []);

  function submitSearch(event) {
    event.preventDefault();
    const query = search.trim();
    setAppliedSearch(query);
    load(1, query, status);
  }

  function chooseParent(parentId) {
    sessionStorage.setItem('nextech_admin_selected_parent', parentId);
    navigate('/parents/detail');
  }

  const visibleRows = useMemo(() => rows, [rows]);
  if (!isAdmin && !isTeacher) return <main className="parent-admin-area mx-auto max-w-3xl px-4 py-10"><h1 className="text-2xl font-bold text-slate-900">You don’t have access</h1><p className="mt-2 text-base text-slate-600">Only school administrators and teachers can view parent contact details.</p></main>;

  return <main className="parent-admin-area mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
    <div className="mb-6"><p className="text-base font-semibold text-blue-700">School administration</p><h1 className="mt-1 text-2xl font-bold text-slate-950">Parents</h1><p className="mt-2 text-base text-slate-600">{isAdmin ? 'Find parents, review their linked children and open a parent record.' : 'Contact details for parents of students in your assigned classes.'}</p></div>
    <form onSubmit={submitSearch} className="mb-4 grid gap-2 sm:grid-cols-[1fr_220px_auto]">
      <label className="sr-only" htmlFor="parents-search">Search parents</label>
      <input id="parents-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, phone, email or child" className="min-h-12 min-w-0 rounded-xl border border-slate-300 bg-white px-4 text-base" />
      {isAdmin && <label className="sr-only" htmlFor="parents-status">Filter parents</label>}
      {isAdmin && <select id="parents-status" value={status} onChange={event => { setStatus(event.target.value); load(1, appliedSearch, event.target.value); }} className="min-h-12 rounded-xl border border-slate-300 bg-white px-3 text-base"><option value="">All parent records</option><option value="pending">Pending link request</option><option value="approved">Approved link</option><option value="disabled">Suspended account (all schools)</option><option value="no_linked_child">No approved child link</option></select>}
      <button type="submit" className="min-h-12 rounded-xl bg-blue-700 px-5 font-semibold text-white">Search</button>
    </form>
    {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-base text-red-800" role="alert"><p>{error}</p><button type="button" onClick={() => load(page, appliedSearch, status)} className="mt-2 min-h-11 font-semibold underline">Try again</button></div>}
    {loading ? <p className="rounded-xl border border-slate-200 bg-white p-6 text-base text-slate-600" aria-live="polite">Loading parents…</p>
      : visibleRows.length ? <div className="space-y-3">{visibleRows.map((item, index) => isAdmin ? <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-950">{item.name}</h2><p className="mt-1 text-base text-slate-700">{item.email || 'No email'} · {item.phone || 'No phone'}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-base font-semibold text-slate-700">{item.status === 'suspended' ? 'Suspended account (global)' : item.approvedChildren ? 'Approved link' : item.pendingRequests ? 'Pending request' : 'No approved child'}</span></div>
        <p className="mt-3 text-base text-slate-600">{item.approvedChildren || 0} approved children · {item.pendingRequests || 0} pending requests</p>
        <button type="button" onClick={() => chooseParent(item.id)} className="mt-4 min-h-11 rounded-lg border border-blue-700 px-4 font-semibold text-blue-700">Open parent details</button>
      </article> : <article key={item.parentId + ':' + item.studentId + ':' + index} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="text-lg font-bold text-slate-950">{item.parentName}</h2><p className="mt-1 text-base text-slate-700">{item.parentEmail || 'No email'} · {item.parentPhone || 'No phone'}</p><p className="mt-3 text-base text-slate-600">Child: {item.studentName} · {item.className}</p>
      </article>)}</div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"><h2 className="text-lg font-semibold text-slate-900">No parents found</h2><p className="mt-2 text-base text-slate-600">Try another search or filter.</p></div>}
    {isAdmin && !loading && total > limit && <div className="mt-5 flex items-center justify-between gap-3"><button type="button" disabled={page <= 1} onClick={() => load(page - 1)} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold disabled:opacity-40">Previous</button><p className="text-base text-slate-600">Page {page} of {pageCount}</p><button type="button" disabled={page >= pageCount} onClick={() => load(page + 1)} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold disabled:opacity-40">Next</button></div>}
  </main>;
}
