import { useEffect, useState } from 'react';
import ProfileAvatar from '../components/ProfileAvatar.jsx';
import { parentApi } from '../services/parentApi.js';
export default function ParentLinkRequestsPage() {
  const [items, setItems] = useState([]); const [error, setError] = useState(''); const [busyId, setBusyId] = useState(''); const [loading, setLoading] = useState(true);
  async function load() { setError(''); try { const result = await parentApi.getLinkRequests(); setItems(result.data || []); } catch (err) { setError(err.message || 'Could not load parent link requests.'); } finally { setLoading(false); } }
  useEffect(() => { load(); }, []);
  async function decide(item, decision) { setBusyId(item.id); setError(''); try { await parentApi.decideLinkRequest(item.id, decision); await load(); } catch (err) { setError(err.message || 'Could not update this request.'); } finally { setBusyId(''); } }
  return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
    <div className="mb-6"><p className="text-sm font-semibold text-blue-700">School administration</p><h1 className="mt-1 text-2xl font-bold text-slate-950">Parent link requests</h1><p className="mt-2 text-sm text-slate-500">Review requests to connect parent accounts with students in this school.</p></div>
    {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
    {loading ? <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading requests…</p> : items.length ? <div className="space-y-3">{items.map((item) => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-950">{item.studentName}</h2><p className="mt-1 text-sm text-slate-600">{item.className} · Admission {item.admissionNumber}</p></div><span className={'rounded-full px-3 py-1 text-xs font-semibold capitalize ' + (item.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : item.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800')}>{item.status}</span></div>
      <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2"><p className="flex items-center gap-2"><ProfileAvatar person={{ id: item.parentId, name: item.parentName, hasProfilePhoto: item.hasProfilePhoto }} role="parent" size="sm"/><span><span className="text-slate-500">Parent:</span> <strong>{item.parentName}</strong></span></p><p><span className="text-slate-500">Relationship:</span> {item.relationship}</p><p><span className="text-slate-500">Email:</span> {item.parentEmail}</p><p><span className="text-slate-500">Phone:</span> {item.parentPhone || 'Not provided'}</p></div>
      {item.status === 'pending' && <div className="mt-5 flex flex-wrap gap-2"><button disabled={busyId === item.id} onClick={() => decide(item, 'approved')} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busyId === item.id ? 'Updating…' : 'Approve link'}</button><button disabled={busyId === item.id} onClick={() => decide(item, 'rejected')} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Reject</button></div>}
    </article>)}</div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">There are no parent link requests for this school.</div>}
  </main>;
}
