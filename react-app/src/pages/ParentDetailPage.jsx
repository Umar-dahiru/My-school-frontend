import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, patch, post } from '../../../js/api.js';

function friendlyError(error, fallback) {
  const message = String(error?.message || '');
  return !message || /\b(?:HTTP|SQLSTATE|stack trace|internal server)\b/i.test(message) ? fallback : message;
}
function dateLabel(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export default function ParentDetailPage() {
  const [parentId] = useState(() => sessionStorage.getItem('nextech_admin_selected_parent') || '');
  const [parent, setParent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [eligibleStudents, setEligibleStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState('');
  const [relationship, setRelationship] = useState('Parent');
  const [confirmation, setConfirmation] = useState(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    if (!parentId) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const result = await get('/parent-links/parents/' + encodeURIComponent(parentId));
      setParent(result.data || null);
    } catch (cause) {
      setError(friendlyError(cause, 'We could not load this parent record. Please try again.'));
    } finally { setLoading(false); }
  }, [parentId]);

  useEffect(() => { load(); }, [load]);

  async function searchStudents(event) {
    event?.preventDefault();
    setError('');
    try {
      const result = await get('/parent-links/parents/' + encodeURIComponent(parentId) + '/eligible-students', { q: studentSearch.trim() });
      setEligibleStudents(result.data || []);
      setSelectedStudent('');
    } catch (cause) {
      setError(friendlyError(cause, 'We could not search for students. Please try again.'));
    }
  }

  function ask(action, extra = {}) {
    setReason('');
    setConfirmation({ action, ...extra });
  }

  async function performAction() {
    if (!confirmation || !parentId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (confirmation.action === 'unlink') {
        await patch('/parent-links/parents/' + encodeURIComponent(parentId) + '/links/' + encodeURIComponent(confirmation.link.id) + '/unlink', { reason: reason.trim() });
        setNotice('The parent-child link has been unlinked. The record was kept for audit history.');
      } else if (confirmation.action === 'link') {
        await post('/parent-links/parents/' + encodeURIComponent(parentId) + '/links', { studentId: confirmation.student.id, relationship });
        setNotice('The child has been linked to this parent.');
      } else if (confirmation.action === 'reset') {
        await post('/auth/admin-parent-password-reset', { parentId });
        setNotice('A password reset email has been sent to the parent.');
      } else if (confirmation.action === 'verification') {
        await post('/auth/admin-parent-resend-verification', { parentId });
        setNotice('A new verification email has been sent to the parent.');
      }
      setConfirmation(null);
      await load();
    } catch (cause) {
      setError(friendlyError(cause, 'We could not complete this action. Please try again.'));
    } finally { setBusy(false); }
  }

  if (!parentId) return <main className="parent-admin-area mx-auto max-w-3xl px-4 py-10"><h1 className="text-2xl font-bold text-slate-900">Choose a parent</h1><p className="mt-2 text-base text-slate-600">Open a parent record from the Parents list to view its details.</p><Link to="/parents" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-blue-700 px-5 font-semibold text-white">Back to parents</Link></main>;
  if (loading) return <main className="parent-admin-area mx-auto max-w-4xl px-4 py-8"><p className="rounded-xl border border-slate-200 bg-white p-5 text-base" aria-live="polite">Loading parent record…</p></main>;
  if (error && !parent) return <main className="parent-admin-area mx-auto max-w-4xl px-4 py-8"><div className="rounded-xl border border-red-200 bg-white p-5" role="alert"><p className="text-base text-red-800">{error}</p><button type="button" onClick={load} className="mt-3 min-h-11 font-semibold underline">Try again</button><Link to="/parents" className="ml-4 font-semibold text-blue-700">Back to parents</Link></div></main>;
  if (!parent) return null;

  return <main className="parent-admin-area mx-auto max-w-5xl px-4 py-7 sm:px-6 lg:px-8">
    <Link to="/parents" className="inline-flex min-h-11 items-center font-semibold text-blue-700">← Back to parents</Link>
    <div className="mt-3"><p className="text-base font-semibold text-blue-700">School administration</p><h1 className="mt-1 text-2xl font-bold text-slate-950">{parent.name}</h1><p className="mt-2 text-base text-slate-600">Parent account details and school link history.</p></div>
    {error && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-base text-red-800" role="alert">{error}</p>}
    {notice && <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-base text-emerald-800" role="status">{notice}</p>}
    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Contact details</h2>
      <dl className="mt-3 grid gap-3 text-base sm:grid-cols-2"><div><dt className="font-semibold text-slate-500">Email</dt><dd className="mt-1 text-slate-900">{parent.email || 'Not provided'}</dd></div><div><dt className="font-semibold text-slate-500">Phone</dt><dd className="mt-1 text-slate-900">{parent.phone || 'Not provided'}</dd></div><div><dt className="font-semibold text-slate-500">Account status</dt><dd className="mt-1 text-slate-900">{parent.status === 'suspended' ? 'Suspended globally (affects every linked school)' : parent.status}</dd></div><div><dt className="font-semibold text-slate-500">Last sign-in</dt><dd className="mt-1 text-slate-900">{dateLabel(parent.lastSignInAt)}</dd></div></dl>
      <div className="mt-5 flex flex-wrap gap-2"><button type="button" onClick={() => ask('reset')} className="min-h-11 rounded-lg border border-blue-700 px-4 font-semibold text-blue-700">Send password reset email</button>{parent.status === 'pending' && <button type="button" onClick={() => ask('verification')} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold text-slate-700">Resend verification</button>}</div>
    </section>

    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Linked children</h2>
      {parent.links?.length ? <div className="mt-3 space-y-3">{parent.links.map(link => <article key={link.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">{link.studentName}</h3><p className="mt-1 text-base text-slate-600">{link.className} · Admission {link.admissionNumber}</p><p className="mt-1 text-base text-slate-600">Relationship: {link.relationship}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-base font-semibold text-slate-700">{link.status}</span></div>{link.reviewNote && <p className="mt-2 text-base text-slate-600">School note: {link.reviewNote}</p>}{link.status !== 'unlinked' && <button type="button" onClick={() => ask('unlink', { link })} className="mt-3 min-h-11 rounded-lg border border-red-300 px-4 font-semibold text-red-700">Unlink child</button>}</article>)}</div> : <p className="mt-3 text-base text-slate-600">No child link records were found for this parent in this school.</p>}
    </section>

    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Link another child</h2>
      <form onSubmit={searchStudents} className="mt-3 flex flex-col gap-2 sm:flex-row"><label htmlFor="eligible-student-search" className="sr-only">Search active students</label><input id="eligible-student-search" value={studentSearch} onChange={event => setStudentSearch(event.target.value)} placeholder="Search student name or admission number" className="min-h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-3 text-base"/><button type="submit" className="min-h-12 rounded-xl bg-blue-700 px-5 font-semibold text-white">Find student</button></form>
      {eligibleStudents.length > 0 && <div className="mt-3 space-y-2">{eligibleStudents.map(student => <button type="button" key={student.id} onClick={() => { setSelectedStudent(student.id); ask('link', { student }); }} className="flex min-h-12 w-full items-center justify-between rounded-xl border border-slate-200 px-4 text-left text-base"><span><strong>{student.name}</strong><span className="block text-slate-600">{student.className} · {student.admissionNumber}</span></span><span className="font-semibold text-blue-700">Select</span></button>)}</div>}
      {eligibleStudents.length === 0 && studentSearch && <p className="mt-3 text-base text-slate-600">Search for an active student to link.</p>}
      <label className="mt-4 block text-base font-semibold text-slate-800">Relationship<select value={relationship} onChange={event => setRelationship(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"><option>Parent</option><option>Mother</option><option>Father</option><option>Guardian</option></select></label>
    </section>

    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Activity history</h2>
      {parent.activity?.length ? <ol className="mt-3 space-y-3">{parent.activity.map(item => <li key={item.id} className="border-l-2 border-blue-200 pl-3"><p className="font-semibold text-slate-900">{item.action}</p><p className="mt-1 text-base text-slate-600">{item.userName || 'System'} · {dateLabel(item.createdAt)}</p>{item.details && <p className="mt-1 break-words text-base text-slate-600">{item.details}</p>}</li>)}</ol> : <p className="mt-3 text-base text-slate-600">No activity has been recorded for this parent in this school yet.</p>}
    </section>

    {confirmation && <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="parent-action-confirm-title"><section className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"><h2 id="parent-action-confirm-title" className="text-xl font-bold text-slate-900">{confirmation.action === 'unlink' ? 'Unlink this child?' : confirmation.action === 'link' ? 'Link this child?' : confirmation.action === 'reset' ? 'Send password reset email?' : 'Resend verification email?'}</h2><p className="mt-2 text-base text-slate-600">{confirmation.action === 'unlink' ? 'The relationship record will be kept and marked unlinked. The parent can submit a new request later.' : confirmation.action === 'link' ? 'This will approve the selected parent-child link.' : 'The parent will receive an email with the next steps. No password or token will be shown here.'}</p>{confirmation.action === 'unlink' && <label className="mt-4 block text-base font-semibold text-slate-800">Reason (optional)<textarea value={reason} onChange={event => setReason(event.target.value)} rows={3} maxLength={500} className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-base"/></label>}<div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setConfirmation(null)} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold">Cancel</button><button type="button" disabled={busy} onClick={performAction} className="min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white">{busy ? 'Working…' : 'Confirm'}</button></div></section></div>}
  </main>;
}
