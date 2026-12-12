import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get, post, put, del, token, savedUser } from '../../../js/api.js';

const LEVELS = ['Nursery', 'Primary', 'JSS', 'SSS'];
const blank = { name: '', level: 'Primary', classTeacherId: '', status: 'active' };
function Field({ label, children }) { return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>; }
function Input(props) { return <input {...props} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />; }
function Select(props) { return <select {...props} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />; }

export default function ClassesPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const admin = user?.role === 'admin';
  const [rows, setRows] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const [detail, setDetail] = useState(null);
  const [saving, setSaving] = useState(false);
  const [subjectCatalog, setSubjectCatalog] = useState([]);
  const [subjectSelection, setSubjectSelection] = useState({});
  const [subjectBusy, setSubjectBusy] = useState(false);
  const [configureSubjects, setConfigureSubjects] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await get('/classes', { q: query, ...(level ? { level } : {}) });
      setRows(result.data || []);
    } catch (e) { setError(e.message || 'Unable to load classes.'); }
    finally { setLoading(false); }
  }, [query, level]);

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    if (admin) get('/teachers', { status: 'active' }).then(r => setTeachers(r.data || [])).catch(e => setError(e.message || 'Unable to load teachers.'));
  }, [admin, navigate, user]);
  useEffect(() => { load(); }, [load]);

  function openForm(row = null) {
    setError('');
    setDialog({ row, values: row ? { name: row.name, level: row.level, classTeacherId: row.classTeacherId || '', status: row.status } : { ...blank } });
  }
  async function save(event) {
    event.preventDefault(); setSaving(true); setError('');
    try {
      const payload = { ...dialog.values, classTeacherId: dialog.values.classTeacherId || null };
      if (dialog.row) await put('/classes/' + dialog.row.id, payload);
      else await post('/classes', payload);
      setDialog(null); setNotice('Class saved successfully.'); await load();
    } catch (e) { setError(e.message || 'Unable to save class.'); }
    finally { setSaving(false); }
  }
  async function view(row) {
    setConfigureSubjects(false);
    setError('');
    try { setDetail(await get('/classes/' + row.id)); }
    catch (e) { setError(e.message || 'Unable to load class details.'); }
  }
  async function editSubjects(row) {
    setConfigureSubjects(true);
    setError(''); setSubjectBusy(true);
    try {
      const [catalog, current] = await Promise.all([
        get('/subjects', { level: row.level, status: 'active' }),
        get('/classes/' + row.id),
      ]);
      setSubjectCatalog(catalog.data || []);
      const selected = {};
      (current.subjects || []).forEach(s => { selected[s.id] = s.type || 'general'; });
      setSubjectSelection(selected);
      setDetail(current);
    } catch (e) { setError(e.message || 'Unable to load subject assignments.'); }
    finally { setSubjectBusy(false); }
  }
  async function saveSubjects() {
    if (!detail) return;
    setSubjectBusy(true); setError('');
    try {
      const subjects = Object.entries(subjectSelection).filter(([, type]) => type).map(([subjectId, type]) => ({ subjectId, type }));
      await put('/classes/' + detail.id + '/subjects', { subjects });
      setNotice('Class subjects updated.'); await view({ id: detail.id });
    } catch (e) { setError(e.message || 'Unable to update class subjects.'); }
    finally { setSubjectBusy(false); }
  }
  async function remove(row) {
    if (!window.confirm('Delete ' + row.name + '? Classes with enrolled students cannot be deleted.')) return;
    setError('');
    try { await del('/classes/' + row.id); setNotice('Class deleted.'); await load(); }
    catch (e) { setError(e.message || 'Unable to delete class.'); }
  }

  if (!token() || !user) return null;
  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8">
    <div className="mx-auto max-w-7xl">
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div><p className="text-sm font-semibold text-blue-700">School management</p><h1 className="mt-1 text-3xl font-bold">Classes</h1><p className="mt-2 text-sm text-slate-500">Manage class groups, class teachers and subject offerings.</p></div>
        <div className="flex flex-wrap gap-2"><Link to="/dashboard" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Dashboard</Link><Link to="/students" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Students</Link><Link to="/subjects" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Subjects</Link><Link to="/teachers" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Teachers</Link>{admin && <button onClick={() => openForm()} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Add class</button>}</div>
      </header>
      {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <section className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2">
        <Field label="Search classes"><Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Class name…" /></Field>
        <Field label="Education level"><Select value={level} onChange={e => setLevel(e.target.value)}><option value="">All levels</option>{LEVELS.map(x => <option key={x}>{x}</option>)}</Select></Field>
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold">Class directory</h2><p className="mt-1 text-xs text-slate-500">{rows.length} classes returned</p></div>
        {loading ? <p className="p-8 text-sm text-slate-500">Loading classes…</p> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Class','Level','Class teacher','Students','Status','Actions'].map(x => <th key={x} className="px-4 py-3">{x}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{rows.map(row => <tr key={row.id} className="hover:bg-slate-50"><td className="px-4 py-3 font-semibold">{row.name}</td><td className="px-4 py-3">{row.level}</td><td className="px-4 py-3">{row.classTeacherName || 'Not assigned'}</td><td className="px-4 py-3 tabular-nums">{row.studentCount ?? 0}</td><td className="px-4 py-3"><span className={row.status === 'active' ? 'rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700' : 'rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600'}>{row.status}</span></td><td className="px-4 py-3"><div className="flex flex-wrap gap-3"><button onClick={() => view(row)} className="font-semibold text-blue-700 hover:underline">View</button>{admin && <><button onClick={() => editSubjects(row)} className="font-semibold text-blue-700 hover:underline">Subjects</button><button onClick={() => openForm(row)} className="font-semibold text-slate-700 hover:underline">Edit</button><button onClick={() => remove(row)} className="font-semibold text-red-600 hover:underline">Delete</button></>}</div></td></tr>)}</tbody>
        </table>{!rows.length && <p className="p-8 text-center text-sm text-slate-500">No classes found.</p>}</div>}
      </section>
    </div>
    {dialog && <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/50 p-4"><form onSubmit={save} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"><h2 className="mb-5 text-xl font-bold">{dialog.row ? 'Edit class' : 'Add class'}</h2><div className="grid gap-4"><Field label="Class name"><Input required value={dialog.values.name} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, name: e.target.value } }))} placeholder="e.g. Primary 3A" /></Field><Field label="Education level"><Select value={dialog.values.level} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, level: e.target.value } }))}>{LEVELS.map(x => <option key={x}>{x}</option>)}</Select></Field><Field label="Class teacher"><Select value={dialog.values.classTeacherId} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, classTeacherId: e.target.value } }))}><option value="">No class teacher</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field><Field label="Status"><Select value={dialog.values.status} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, status: e.target.value } }))}><option value="active">Active</option><option value="inactive">Inactive</option></Select></Field></div>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setDialog(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Cancel</button><button disabled={saving} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save class'}</button></div></form></div>}
    {detail && <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-6"><section role="dialog" aria-modal="true" className="my-auto max-h-[95vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between"><div><h2 className="text-xl font-bold">{detail.name}</h2><p className="mt-1 text-sm text-slate-500">{detail.level} · {detail.classTeacherName || 'No class teacher'}</p></div><button onClick={() => { setDetail(null); setConfigureSubjects(false); }} className="rounded-lg px-3 py-1 text-xl text-slate-500 hover:bg-slate-100" aria-label="Close">×</button></div>
      <div className="mt-5 grid gap-5 md:grid-cols-2"><div><h3 className="mb-2 font-semibold">Students ({detail.students?.length || 0})</h3><div className="max-h-64 overflow-auto rounded-xl border border-slate-200">{detail.students?.length ? detail.students.map(s => <div key={s.id} className="border-b border-slate-100 px-3 py-2 text-sm last:border-0"><strong>{s.name}</strong><p className="text-xs text-slate-500">{s.admissionNo} · {s.status}</p></div>) : <p className="p-4 text-sm text-slate-500">No students enrolled.</p>}</div></div><div><h3 className="mb-2 font-semibold">Assigned subjects and teachers</h3><div className="rounded-xl border border-slate-200">{detail.teachers?.length ? detail.teachers.map((t, i) => <div key={t.teacherId + t.subjectId + i} className="border-b border-slate-100 px-3 py-2 text-sm last:border-0"><strong>{t.subjectName}</strong><p className="text-xs text-slate-500">{t.teacherName}</p></div>) : <p className="p-4 text-sm text-slate-500">No subject teachers assigned.</p>}</div><h3 className="mb-2 mt-4 font-semibold">Subjects offered</h3><div className="flex flex-wrap gap-2">{detail.subjects?.length ? detail.subjects.map(s => <span key={s.id} className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800">{s.name} · {s.type}</span>) : <span className="text-sm text-slate-500">No subjects selected.</span>}</div></div></div>
      {admin && configureSubjects && <div className="mt-6 border-t border-slate-100 pt-4"><h3 className="font-semibold">Configure offered subjects</h3><p className="mt-1 text-xs text-slate-500">{detail.electivesEnabled ? 'Select the subjects taught in this class and mark each as General or Elective.' : 'Electives are disabled for this level in School settings. Selected subjects will be General.'}</p>{subjectCatalog.length > 0 && <div className="mt-3 max-h-56 overflow-auto rounded-xl border border-slate-200">{subjectCatalog.map(s => <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 last:border-0"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(subjectSelection[s.id])} onChange={e => setSubjectSelection(v => { const next = { ...v }; if (e.target.checked) next[s.id] = 'general'; else delete next[s.id]; return next; })} />{s.name} <span className="text-xs text-slate-400">{s.code}</span></label>{subjectSelection[s.id] && (detail.electivesEnabled ? <Select value={subjectSelection[s.id]} onChange={e => setSubjectSelection(v => ({ ...v, [s.id]: e.target.value }))}><option value="general">General</option><option value="elective">Elective</option></Select> : <span className="text-xs text-slate-500">General</span>)}</div>)}</div>}{subjectCatalog.length === 0 && <p className="mt-3 text-sm text-slate-500">No active subjects are configured for this level yet. Add them in Subjects.</p>}<button disabled={subjectBusy} onClick={saveSubjects} className="mt-3 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{subjectBusy ? 'Saving…' : 'Save offered subjects'}</button></div>}
    </section></div>}
  </main>;
}
