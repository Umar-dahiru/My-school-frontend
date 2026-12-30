import { isSchoolAdmin } from '../roles.js';
import { Eye, Pencil, UserPlus, UserCheck, UserX, Trash2 } from 'lucide-react';
import { useConfirmDialog } from '../components/ConfirmDialog.jsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, post, put, patch, del, token, savedUser } from '../../../js/api.js';
import ProfileAvatar from '../components/ProfileAvatar.jsx';



function Field({ label, children }) { return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>; }
function Input(props) { return <input {...props} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />; }
const dateText = value => value ? new Date(String(value).slice(0, 10) + 'T00:00:00').toLocaleDateString() : '—';
const blank = { name: '', email: '', phone: '', gender: 'Male', qualification: '', employmentDate: '', status: 'active', password: '' };

export default function TeachersPage() {
  const { confirm: confirmAction } = useConfirmDialog();

  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const admin = isSchoolAdmin(user);
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const [profile, setProfile] = useState(null);
  const [assigning, setAssigning] = useState(null);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [classIds, setClassIds] = useState([]);
  const [subjectIds, setSubjectIds] = useState([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const result = await get('/teachers', { q: query, ...(status ? { status } : {}) }); setRows(result.data || []); }
    catch (e) { setError(e.message || 'Unable to load teachers.'); }
    finally { setLoading(false); }
  }, [query, status]);
  useEffect(() => { if (!token() || !user) navigate('/login', { replace: true }); }, [navigate, user]);
  useEffect(() => { if (admin) load(); }, [admin, load]);

  function openForm(teacher = null) {
    setError('');
    setDialog({ teacher, values: teacher ? { name: teacher.name, email: teacher.email, phone: teacher.phone, gender: teacher.gender || 'Male', qualification: teacher.qualification || '', employmentDate: teacher.employmentDate ? String(teacher.employmentDate).slice(0, 10) : '', status: teacher.status, password: '' } : { ...blank } });
  }
  async function saveTeacher(e) {
    e.preventDefault(); setSaving(true); setError('');
    try {
      const payload = { ...dialog.values };
      if (!payload.password) delete payload.password;
      if (dialog.teacher) { delete payload.password; await put('/teachers/' + dialog.teacher.id, payload); }
      else await post('/teachers', payload);
      setDialog(null); setNotice(dialog.teacher ? 'Teacher profile updated.' : 'Teacher added to this school.'); await load();
    } catch (err) { setError(err.message || 'Unable to save teacher.'); }
    finally { setSaving(false); }
  }
  async function viewProfile(id) {
    setError('');
    try { setProfile(await get('/teachers/' + id)); }
    catch (e) { setError(e.message || 'Unable to load teacher profile.'); }
  }
  async function openAssignment(teacher) {
    if (teacher.status !== 'active') { setError('Disabled teachers cannot receive assignments.'); return; }
    setError('');
    try {
      const [c, s] = await Promise.all([get('/classes'), get('/subjects', { status: 'active' })]);
      setClasses(c.data || []); setSubjects(s.data || []);
      setClassIds([]); setSubjectIds([]); setAssigning(teacher);
    } catch (e) { setError(e.message || 'Unable to load classes and subjects.'); }
  }
  async function saveAssignments(e) {
    e.preventDefault(); setSaving(true); setError('');
    try {
      const result = await post('/assignments', { teacherId: assigning.id, classIds, subjectIds });
      setAssigning(null); setNotice(result.added + ' assignment(s) added; ' + result.skipped + ' skipped because they were duplicates or did not match the class level.');
      await load();
    } catch (e) { setError(e.message || 'Unable to assign classes and subjects.'); }
    finally { setSaving(false); }
  }
  async function changeStatus(teacher) {
    const next = teacher.status === 'active' ? 'disabled' : 'active';
    const enabling = next === 'active';
    if (!(await confirmAction({
      title: enabling ? 'Enable this teacher?' : 'Disable this teacher?',
      message: (enabling ? 'Enable ' : 'Disable ') + teacher.name + ' for this school?',
      confirmLabel: enabling ? 'Enable teacher' : 'Disable teacher',
      tone: enabling ? 'success' : 'danger',
    }))) return;
    try { await patch('/teachers/' + teacher.id + '/status', { status: next }); setNotice('Teacher ' + (next === 'active' ? 'enabled' : 'disabled') + ' for this school.'); await load(); if (profile?.id === teacher.id) await viewProfile(teacher.id); }
    catch (e) { setError(e.message || 'Unable to update teacher status.'); }
  }
  async function removeTeacher(teacher) {
    if (!(await confirmAction({ title: 'Remove this teacher?', message: 'Remove ' + teacher.name + ' from this school? This removes this school membership and its assignments only. The global sign-in identity and other school memberships are preserved; past assessment scores are kept.', confirmLabel: 'Remove teacher', tone: 'danger' }))) return;
    try { await del('/teachers/' + teacher.id); setProfile(null); setNotice('Teacher removed from this school.'); await load(); }
    catch (e) { setError(e.message || 'Unable to remove teacher.'); }
  }
  async function removeAssignment(assignment) {
    if (!(await confirmAction({ title: 'Remove teaching assignment?', message: 'This teacher will no longer be assigned to this class and subject.', confirmLabel: 'Remove assignment', tone: 'danger' }))) return;
    try { await del('/assignments/' + assignment.id); await viewProfile(profile.id); setNotice('Teaching assignment removed.'); await load(); }
    catch (e) { setError(e.message || 'Unable to remove assignment.'); }
  }
  if (!token() || !user) return null;
  if (!admin) return <main className="min-h-screen bg-slate-50 p-8"><p className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Teacher directory management is available to school administrators.</p></main>;

  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">School management</p><h1 className="mt-1 text-3xl font-bold">Teachers</h1><p className="mt-2 text-sm text-slate-500">Manage school memberships, teacher profiles and teaching assignments.</p></div><div className="flex flex-wrap gap-2"><button onClick={() => openForm()} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Add teacher</button></div></header>
    {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}{error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <section className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2"><Field label="Search name or email"><Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search teachers…" /></Field><Field label="Account status"><select value={status} onChange={e => setStatus(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"><option value="">All statuses</option><option value="active">Active</option><option value="disabled">Disabled</option></select></Field></section>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold">Teacher directory</h2><p className="mt-1 text-xs text-slate-500">{rows.length} teachers returned</p></div>{loading ? <p className="p-8 text-sm text-slate-500">Loading teachers…</p> : <div className="overflow-x-auto"><table className="w-full min-w-[950px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Teacher','Contact','Classes','Subjects','Status','Actions'].map(x => <th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map(t => <tr key={t.id} className="hover:bg-slate-50"><td className="px-4 py-3"><div className="flex items-center gap-3"><ProfileAvatar person={t} role="teacher" size="sm"/><div className="font-semibold">{t.name}<p className="text-xs font-normal text-slate-500">{t.qualification || 'Qualification not provided'}</p></div></div></td><td className="px-4 py-3">{t.email}<p className="text-xs text-slate-500">{t.phone}</p></td><td className="px-4 py-3">{t.classes?.length ? t.classes.join(', ') : '—'}</td><td className="px-4 py-3">{t.subjects?.length ? t.subjects.join(', ') : '—'}</td><td className="px-4 py-3"><span className={t.status === 'active' ? 'rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700' : 'rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600'}>{t.status}</span></td><td className="px-4 py-3"><div className="flex items-center gap-1.5"><button type="button" onClick={() => viewProfile(t.id)} title="View teacher" aria-label={'View ' + t.name} className="grid h-9 w-9 place-items-center rounded-lg text-blue-700 transition hover:bg-blue-50"><Eye size={17}/></button><button type="button" onClick={() => openForm(t)} title="Edit teacher" aria-label={'Edit ' + t.name} className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100"><Pencil size={16}/></button><button type="button" onClick={() => openAssignment(t)} title="Assign classes and subjects" aria-label={'Assign classes and subjects to ' + t.name} className="grid h-9 w-9 place-items-center rounded-lg text-blue-700 transition hover:bg-blue-50"><UserPlus size={16}/></button><button type="button" onClick={() => changeStatus(t)} title={t.status === 'active' ? 'Disable teacher' : 'Enable teacher'} aria-label={(t.status === 'active' ? 'Disable ' : 'Enable ') + t.name} className="grid h-9 w-9 place-items-center rounded-lg text-amber-700 transition hover:bg-amber-50">{t.status === 'active' ? <UserX size={16}/> : <UserCheck size={16}/>}</button><button type="button" onClick={() => removeTeacher(t)} title="Remove teacher" aria-label={'Remove ' + t.name} className="grid h-9 w-9 place-items-center rounded-lg text-red-600 transition hover:bg-red-50"><Trash2 size={16}/></button></div></td></tr>)}</tbody></table>{!rows.length && <p className="p-8 text-center text-sm text-slate-500">No teachers match your search.</p>}</div>}</section>
  </div>
  {dialog && <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"><form onSubmit={saveTeacher} className="my-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl"><h2 className="mb-5 text-xl font-bold">{dialog.teacher ? 'Edit teacher' : 'Add teacher'}</h2><div className="grid gap-4 sm:grid-cols-2"><Field label="Full name"><Input required value={dialog.values.name} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, name: e.target.value } }))} /></Field><Field label="Email address"><Input type="email" required value={dialog.values.email} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, email: e.target.value } }))} /></Field><Field label="Phone"><Input type="tel" required value={dialog.values.phone} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, phone: e.target.value } }))} /></Field><Field label="Gender"><select value={dialog.values.gender} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, gender: e.target.value } }))} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"><option>Male</option><option>Female</option></select></Field><Field label="Qualification"><Input value={dialog.values.qualification} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, qualification: e.target.value } }))} /></Field><Field label="Employment date"><Input type="date" value={dialog.values.employmentDate} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, employmentDate: e.target.value } }))} /></Field>{!dialog.teacher && <Field label="Initial password (optional)"><Input type="password" minLength="8" value={dialog.values.password} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, password: e.target.value } }))} /><span className="mt-1 block text-xs text-slate-500">Leave blank to use the configured initial teacher password policy.</span></Field>}<Field label="Membership status"><select value={dialog.values.status} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, status: e.target.value } }))} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"><option value="active">Active</option><option value="disabled">Disabled</option></select></Field></div>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setDialog(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Cancel</button><button disabled={saving} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save teacher'}</button></div></form></div>}
  {assigning && <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"><form onSubmit={saveAssignments} className="my-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl"><h2 className="text-xl font-bold">Assign classes and subjects</h2><p className="mt-1 text-sm text-slate-500">{assigning.name} · Select one or more classes and subjects. Only subjects matching each class level are assigned.</p><div className="mt-5 grid gap-4 sm:grid-cols-2"><Field label="Classes"><select multiple required size="9" value={classIds} onChange={e => setClassIds(Array.from(e.target.selectedOptions, o => o.value))} className="mt-1.5 w-full rounded-xl border border-slate-300 p-2 text-sm">{classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.level})</option>)}</select><span className="mt-1 block text-xs text-slate-500">Use Ctrl or Cmd to select multiple.</span></Field><Field label="Subjects"><select multiple required size="9" value={subjectIds} onChange={e => setSubjectIds(Array.from(e.target.selectedOptions, o => o.value))} className="mt-1.5 w-full rounded-xl border border-slate-300 p-2 text-sm">{subjects.map(s => <option key={s.id} value={s.id}>{s.name} · {(s.levels || []).join(', ')}</option>)}</select><span className="mt-1 block text-xs text-slate-500">Wrong-level and duplicate combinations are skipped by the backend.</span></Field></div>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setAssigning(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Cancel</button><button disabled={saving} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Assigning…' : 'Create assignments'}</button></div></form></div>}
  {profile && <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"><section role="dialog" aria-modal="true" className="my-auto max-h-[95vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between"><div><h2 className="text-xl font-bold">{profile.name}</h2><p className="mt-1 text-sm text-slate-500">Teacher profile · {profile.status}</p></div><button onClick={() => setProfile(null)} aria-label="Close" className="px-2 text-xl text-slate-500">×</button></div><div className="mt-5"><div className="flex items-center gap-3"><ProfileAvatar person={profile} role="teacher" size="lg"/><p className="text-sm text-slate-600">Teachers manage their own profile picture from their personal profile.</p></div></div><dl className="mt-5 grid gap-4 sm:grid-cols-2">{[['Email',profile.email],['Phone',profile.phone],['Gender',profile.gender],['Qualification',profile.qualification],['Employment date',dateText(profile.employmentDate)],['Assessments submitted',profile.assessments?.submitted ?? 0]].map(([k,v]) => <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="mt-1 text-sm font-semibold">{v || '—'}</dd></div>)}</dl><div className="mt-6 flex flex-wrap gap-2"><button onClick={() => openAssignment(profile)} className="rounded-xl bg-blue-700 px-3 py-2 text-sm font-semibold text-white">Add assignments</button><button onClick={() => changeStatus(profile)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">{profile.status === 'active' ? 'Disable teacher' : 'Enable teacher'}</button></div><h3 className="mb-2 mt-6 font-semibold">Teaching assignments</h3><div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Class</th><th className="px-3 py-2">Subject</th><th className="px-3 py-2">Academic year</th><th className="px-3 py-2">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{profile.assignments?.map(a => <tr key={a.id}><td className="px-3 py-2">{a.className}</td><td className="px-3 py-2">{a.subjectName}</td><td className="px-3 py-2">{a.academicYear}</td><td className="px-3 py-2"><button type="button" onClick={() => removeAssignment(a)} title="Remove assignment" aria-label="Remove teaching assignment" className="grid h-8 w-8 place-items-center rounded-lg text-red-600 hover:bg-red-50"><Trash2 size={15}/></button></td></tr>)}</tbody></table>{!profile.assignments?.length && <p className="p-4 text-sm text-slate-500">No teaching assignments yet.</p>}</div><p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Password resets are intentionally not available from a school profile: the sign-in identity may be shared across schools. Teachers must use the account-level password recovery process.</p></section></div>}
  </main>;
}
