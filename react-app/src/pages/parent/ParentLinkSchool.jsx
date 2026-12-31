import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { parentApi } from '../../services/parentApi.js';
import { ParentAlert, ParentField, ParentPrimaryButton, friendlyParentError } from '../../components/parent/ParentUi.jsx';

export default function ParentLinkSchool() {
  const [form, setForm] = useState({ schoolCode: '', admissionNumber: '', relationship: 'Parent' });
  const [links, setLinks] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingLinks, setLoadingLinks] = useState(true);
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  async function refreshLinks() {
    setLoadingLinks(true);
    setError('');
    try { const result = await parentApi.getSchoolLinks(); setLinks(result.data || []); }
    catch { setError('We could not load your school link requests. Check your connection and try again.'); }
    finally { setLoadingLinks(false); }
  }
  useEffect(() => { refreshLinks(); }, []);
  async function submit(event) {
    event.preventDefault(); setError(''); setNotice('');
    if (!form.schoolCode.trim() || !form.admissionNumber.trim()) return setError('Enter the school code and admission number.');
    setBusy(true);
    try {
      const result = await parentApi.requestSchoolLink(form);
      setNotice('Your request was sent to ' + result.school.name + '. It is pending school approval.');
      setForm((current) => ({ ...current, admissionNumber: '' }));
      await refreshLinks();
    } catch (err) { setError(friendlyParentError(err, 'We could not send the link request. Please try again.')); }
    finally { setBusy(false); }
  }
  const statusStyle = (status) => status === 'approved' ? 'bg-emerald-50 text-emerald-700' : status === 'rejected' ? 'bg-red-50 text-red-700' : status === 'unlinked' ? 'bg-slate-100 text-slate-700' : 'bg-amber-50 text-amber-800';
  const statusLabel = status => status === 'pending' ? 'Waiting for school approval' : status === 'approved' ? 'Approved' : status === 'rejected' ? 'Declined' : status === 'unlinked' ? 'Unlinked' : 'Status unavailable';
  return <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-9">
      <p className="text-sm font-semibold text-blue-700">Connect your family</p>
      <h1 className="mt-1 text-2xl font-bold text-slate-950">Link your child to a school</h1>
      <p className="mt-2 text-sm leading-6 text-slate-500">Enter the school code and admission number. Your email or phone must match the guardian contact held by the school.</p>
      {error && <div className="mt-5"><ParentAlert>{error}</ParentAlert></div>}
      {notice && <div className="mt-5"><ParentAlert tone="success">{notice}</ParentAlert></div>}
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <ParentField label="School code" name="schoolCode" value={form.schoolCode} onChange={update} placeholder="Enter the school code" autoComplete="off" />
        <ParentField label="Student admission number" name="admissionNumber" value={form.admissionNumber} onChange={update} placeholder="Enter the full admission number" autoComplete="off" />
        <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Relationship to student</span><select name="relationship" value={form.relationship} onChange={update} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm"><option>Parent</option><option>Mother</option><option>Father</option><option>Guardian</option></select></label>
        <ParentPrimaryButton type="submit" disabled={busy} className="w-full">{busy ? 'Sending request…' : 'Request to link student'}</ParentPrimaryButton>
      </form>
    </section>
    <section className="mt-7 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
      <h2 className="text-lg font-bold text-slate-950">Your link requests</h2>
      <p className="mt-1 text-sm text-slate-500">Requests become active only after the school approves them.</p>
      <div className="mt-4 space-y-3">{loadingLinks ? <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-base text-slate-600" aria-live="polite">Loading your link requests…</p> : links.length ? links.map((item) => <article key={item.id} className="rounded-xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-slate-900">{item.studentName}</h3><span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + statusStyle(item.status)}>{statusLabel(item.status)}</span></div>
        <p className="mt-1 text-sm text-slate-600">{item.schoolName} · {item.className}</p><p className="mt-1 text-xs text-slate-500">Admission: {item.admissionNumber} · {item.relationship}</p>
        {item.reviewNote && <p className="mt-2 text-sm text-slate-600">School note: {item.reviewNote}</p>}
      </article>) : <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-base text-slate-600">No student link requests yet.</p>}</div>
      {error && !loadingLinks && <button type="button" onClick={refreshLinks} className="mt-3 min-h-11 rounded-lg border border-slate-300 px-4 font-semibold text-slate-700">Retry loading requests</button>}
    </section>
    <p className="mt-5 text-center text-sm text-slate-500"><Link to="/parent/dashboard" className="font-semibold text-blue-700 hover:underline">Return to Parent Portal</Link></p>
  </main>;
}
