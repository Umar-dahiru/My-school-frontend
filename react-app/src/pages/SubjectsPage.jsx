import { isSchoolAdmin } from '../roles.js';
import { Eye, Pencil, Trash2, School } from 'lucide-react';
import { useConfirmDialog } from '../components/ConfirmDialog.jsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, post, put, del, token, savedUser } from '../../../js/api.js';
import { useConfirmDialog } from '../components/ConfirmDialog.jsx';

function Field({ label, children }) { return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>; }
function Input(props) { return <input {...props} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />; }
export default function SubjectsPage() {
  const { confirm: confirmAction } = useConfirmDialog();
  const { confirm: confirmAction } = useConfirmDialog();
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const admin = isSchoolAdmin(user);
  const [rows, setRows] = useState([]);
  const [sections, setSections] = useState([]);
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const [classes, setClasses] = useState(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const result = await get('/subjects', { q: query, ...(level ? { level } : {}) }); setRows(result.data || []); }
    catch (e) { setError(e.message || 'Unable to load subjects.'); }
    finally { setLoading(false); }
  }, [query, level]);
  useEffect(() => { if (!token() || !user) navigate('/login', { replace: true }); else get('/sections').then(r => setSections(r.data || [])).catch(e => setError(e.message || 'Unable to load school sections.')); }, [navigate, user]);
  useEffect(() => { load(); }, [load]);
  function open(row = null) { setDialog({ row, values: row ? { name: row.name, code: row.code, description: row.description || '', levels: row.levels || [], status: row.status } : { name: '', code: '', description: '', levels: sections.filter(section => section.status === 'active').slice(0, 1).map(section => section.name), status: 'active' } }); setError(''); }
  async function save(e) {
    e.preventDefault(); setSaving(true); setError('');
    try {
      const payload = { ...dialog.values, code: dialog.values.code.trim().toUpperCase() };
      if (dialog.row) await put('/subjects/' + dialog.row.id, payload); else await post('/subjects', payload);
      setDialog(null); setNotice('Subject saved successfully.'); await load();
    } catch (err) { setError(err.message || 'Unable to save subject.'); }
    finally { setSaving(false); }
  }
  async function showClasses(subject) {
    setError('');
    try { const result = await get('/subjects/' + subject.id + '/classes'); setClasses({ subject, rows: result.data || [] }); }
    catch (e) { setError(e.message || 'Unable to load classes offering this subject.'); }
  }
  async function remove(subject) {
    if (!(await confirmAction({ title: 'Delete this subject?', message: 'Delete ' + subject.name + '? Subjects with assessment records cannot be deleted; mark them inactive instead.', confirmLabel: 'Delete subject', tone: 'danger' }))) return;
    try { await del('/subjects/' + subject.id); setNotice('Subject deleted.'); await load(); }
    catch (e) { setError(e.message || 'Unable to delete subject.'); }
  }
  if (!token() || !user) return null;
  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">School management</p><h1 className="mt-1 text-3xl font-bold">Subjects</h1><p className="mt-2 text-sm text-slate-500">Manage the subject catalogue and choose which school sections offer each subject.</p></div><div>{admin && <button onClick={() => open()} className="rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white">Add subject</button>}</div></header>
    {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}{error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <section className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2"><Field label="Search name or code"><Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search subjects…" /></Field><Field label="School section"><select value={level} onChange={e => setLevel(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"><option value="">All levels</option>{sections.filter(section => section.status === 'active').map(section => <option key={section.id} value={section.name}>{section.name}</option>)}</select></Field></section>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold">Subject catalogue</h2><p className="mt-1 text-xs text-slate-500">{rows.length} subjects returned</p></div>{loading ? <p className="p-8 text-sm text-slate-500">Loading subjects…</p> : <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Subject','Code','Applicable sections','Status','Actions'].map(x => <th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map(s => <tr key={s.id} className="hover:bg-slate-50"><td className="px-4 py-3 font-semibold">{s.name}<p className="text-xs font-normal text-slate-500">{s.description || ''}</p></td><td className="px-4 py-3 font-mono text-xs">{s.code}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-1">{(s.levels || []).map(x => <span key={x} className="rounded-full bg-blue-50 px-2 py-1 text-xs text-blue-800">{x}</span>)}</div></td><td className="px-4 py-3">{s.status}</td><td className="px-4 py-3"><div className="flex items-center gap-1.5"><button type="button" onClick={() => showClasses(s)} title="View classes offering this subject" aria-label={'View classes for ' + s.name} className="grid h-9 w-9 place-items-center rounded-lg text-blue-700 transition hover:bg-blue-50"><School size={17}/></button>{admin && <><button type="button" onClick={() => open(s)} title="Edit subject" aria-label={'Edit ' + s.name} className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100"><Pencil size={16}/></button><button type="button" onClick={() => remove(s)} title="Delete subject" aria-label={'Delete ' + s.name} className="grid h-9 w-9 place-items-center rounded-lg text-red-600 transition hover:bg-red-50"><Trash2 size={16}/></button></>}</div></td></tr>)}</tbody></table>{!rows.length && <p className="p-8 text-center text-sm text-slate-500">No subjects found.</p>}</div>}</section>
  </div>
  {dialog && <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"><form onSubmit={save} className="my-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"><h2 className="mb-5 text-xl font-bold">{dialog.row ? 'Edit subject' : 'Add subject'}</h2><div className="grid gap-4"><Field label="Subject name"><Input required value={dialog.values.name} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, name: e.target.value } }))} /></Field><Field label="Subject code"><Input required value={dialog.values.code} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, code: e.target.value } }))} /></Field><Field label="Description"><textarea rows="3" value={dialog.values.description} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, description: e.target.value } }))} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></Field><fieldset><legend className="text-sm font-medium text-slate-700">Applicable sections</legend><div className="mt-2 flex flex-wrap gap-4">{sections.filter(section => section.status === 'active').map(section => <label key={section.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={dialog.values.levels.includes(section.name)} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, levels: e.target.checked ? [...d.values.levels, section.name] : d.values.levels.filter(v => v !== section.name) } }))} />{section.name}</label>)}</div></fieldset><Field label="Status"><select value={dialog.values.status} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, status: e.target.value } }))} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"><option value="active">Active</option><option value="inactive">Inactive</option></select></Field></div>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setDialog(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Cancel</button><button disabled={saving || !dialog.values.levels.length} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save subject'}</button></div></form></div>}
  {classes && <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/50 p-4"><section role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"><div className="flex justify-between"><h2 className="text-xl font-bold">{classes.subject.name}</h2><button onClick={() => setClasses(null)} aria-label="Close" className="px-2 text-xl text-slate-500">×</button></div><h3 className="mt-5 font-semibold">Classes offering this subject</h3>{classes.rows.length ? <ul className="mt-2 divide-y divide-slate-100">{classes.rows.map(c => <li key={c.id} className="py-2 text-sm"><strong>{c.name}</strong><span className="ml-2 text-slate-500">{c.level}</span></li>)}</ul> : <p className="mt-2 text-sm text-slate-500">This subject is not currently offered by any class.</p>}<div className="mt-5 flex justify-end"><button onClick={() => setClasses(null)} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Close</button></div></section></div>}
  </main>;
}
