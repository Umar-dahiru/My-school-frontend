import { isSchoolAdmin } from '../roles.js';
import { BookOpen, Eye, Pencil, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, post, put, del, token, savedUser } from '../../../js/api.js';
import { useConfirmDialog } from '../components/ConfirmDialog.jsx';

const blankClass = { name: '', level: '', classTeacherId: '', status: 'active' };
const blankSection = { name: '', sortOrder: 10, status: 'active', electivesEnabled: false };

function Field({ label, children }) {
  return <label className="block text-sm font-semibold text-slate-700">{label}{children}</label>;
}
function Input(props) {
  return <input {...props} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />;
}
function Select(props) {
  return <select {...props} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />;
}
function Modal({ title, onClose, children }) {
  return <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/55 p-3 sm:p-6">
    <section role="dialog" aria-modal="true" className="my-auto max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
      <div className="mb-5 flex items-center justify-between gap-3"><h2 className="text-xl font-bold text-slate-900">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="rounded-lg px-3 py-1 text-2xl text-slate-500 hover:bg-slate-100">×</button></div>
      {children}
    </section>
  </div>;
}

export default function ClassesPage() {
  const { confirm: confirmAction } = useConfirmDialog();
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const admin = isSchoolAdmin(user);
  const [rows, setRows] = useState([]);
  const [sections, setSections] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const [sectionDialog, setSectionDialog] = useState(null);
  const [detail, setDetail] = useState(null);
  const [saving, setSaving] = useState(false);
  const [subjectCatalog, setSubjectCatalog] = useState([]);
  const [subjectSelection, setSubjectSelection] = useState({});
  const [subjectBusy, setSubjectBusy] = useState(false);
  const [configureSubjects, setConfigureSubjects] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [classResult, sectionResult] = await Promise.all([
        get('/classes', { q: query, ...(level ? { level } : {}) }),
        get('/sections'),
      ]);
      setRows(classResult.data || []);
      setSections(sectionResult.data || []);
    } catch (e) {
      setError(e.message || 'Unable to load classes and sections.');
    } finally {
      setLoading(false);
    }
  }, [query, level]);

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    if (admin) get('/teachers', { status: 'active' }).then(r => setTeachers(r.data || [])).catch(e => setError(e.message || 'Unable to load teachers.'));
  }, [admin, navigate, user]);
  useEffect(() => { load(); }, [load]);

  function openClassForm(row = null) {
    setError('');
    setDialog({
      row,
      values: row
        ? { name: row.name, level: row.level, classTeacherId: row.classTeacherId || '', status: row.status }
        : { ...blankClass, level: sections.find(section => section.status === 'active')?.name || '' },
    });
  }

  async function saveClass(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = { ...dialog.values, classTeacherId: dialog.values.classTeacherId || null };
      if (dialog.row) await put('/classes/' + dialog.row.id, payload);
      else await post('/classes', payload);
      setDialog(null);
      setNotice('Class saved successfully.');
      await load();
    } catch (e) { setError(e.message || 'Unable to save class.'); }
    finally { setSaving(false); }
  }

  function openSectionForm(row = null) {
    setError('');
    setSectionDialog({
      row,
      values: row
        ? { name: row.name, sortOrder: row.sortOrder, status: row.status, electivesEnabled: row.electivesEnabled }
        : { ...blankSection, sortOrder: (sections.reduce((max, item) => Math.max(max, item.sortOrder || 0), 0) + 10) },
    });
  }

  async function saveSection(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...sectionDialog.values,
        sortOrder: Number(sectionDialog.values.sortOrder),
      };
      if (sectionDialog.row) await put('/sections/' + sectionDialog.row.id, payload);
      else await post('/sections', payload);
      setSectionDialog(null);
      setNotice('Section settings saved.');
      await load();
    } catch (e) { setError(e.message || 'Unable to save section.'); }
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
    setError('');
    setSubjectBusy(true);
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
    setSubjectBusy(true);
    setError('');
    try {
      const subjects = Object.entries(subjectSelection).filter(([, type]) => type).map(([subjectId, type]) => ({ subjectId, type }));
      await put('/classes/' + detail.id + '/subjects', { subjects });
      setNotice('Class subjects updated.');
      await view({ id: detail.id });
    } catch (e) { setError(e.message || 'Unable to update class subjects.'); }
    finally { setSubjectBusy(false); }
  }

  async function remove(row) {
    if (!(await confirmAction({ title: 'Delete this class?', message: 'Delete ' + row.name + '? Classes with enrolled students cannot be deleted.', confirmLabel: 'Delete class', tone: 'danger' }))) return;
    setError('');
    try { await del('/classes/' + row.id); setNotice('Class deleted.'); await load(); }
    catch (e) { setError(e.message || 'Unable to delete class.'); }
  }

  if (!token() || !user) return null;
  const activeSections = sections.filter(section => section.status === 'active');

  return <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm font-bold uppercase tracking-wide text-blue-700">School structure</p><h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">Classes & sections</h1><p className="mt-2 text-base text-slate-600">Create the education sections your school uses, configure their policies, and organise classes.</p></div>
        {admin && <div className="flex flex-wrap gap-2"><button onClick={() => openSectionForm()} className="rounded-xl border border-blue-700 bg-white px-4 py-3 text-base font-bold text-blue-800 hover:bg-blue-50">Add section</button><button onClick={() => openClassForm()} disabled={!activeSections.length} className="rounded-xl bg-blue-700 px-4 py-3 text-base font-bold text-white hover:bg-blue-800 disabled:opacity-50">Add class</button></div>}
      </header>

      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-base text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-base text-red-700">{error}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Your school sections</h2><p className="mt-1 text-sm text-slate-500">Section names and policies are private to this school.</p></div>{admin && <button onClick={() => openSectionForm()} className="rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1D4ED8]">+ New section</button>}</div>
        {loading ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[1,2,3,4].map(x => <div key={x} className="h-28 animate-pulse rounded-xl bg-slate-100"/>)}</div>
          : sections.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{sections.map(section => <article key={section.id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-2"><h3 className="text-lg font-bold">{section.name}</h3><span className={section.status === 'active' ? 'rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800' : 'rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600'}>{section.status}</span></div>
            <p className="mt-2 text-sm text-slate-600">{section.classCount || 0} class(es) · {section.electivesEnabled ? 'Electives enabled' : 'General subjects only'}</p>
            <p className="mt-1 text-xs text-slate-500">Order {section.sortOrder}</p>
            {admin && <div className="mt-3 flex flex-wrap gap-3"><button onClick={() => openSectionForm(section)} className="text-sm font-bold text-blue-700 hover:underline">Configure section</button><button onClick={() => navigate('/grading-settings?section=' + encodeURIComponent(section.name))} className="text-sm font-bold text-emerald-700 hover:underline">Grading scale</button></div>}
          </article>)}</div>
          : <div className="rounded-xl border border-dashed border-slate-300 p-7 text-center"><p className="text-base font-semibold">No sections have been created.</p><p className="mt-1 text-sm text-slate-500">Create your first section before adding classes.</p>{admin && <button onClick={() => openSectionForm()} className="mt-4 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white">Create first section</button>}</div>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4"><h2 className="text-xl font-bold">Class directory</h2><p className="mt-1 text-sm text-slate-500">{rows.length} classes returned</p></div>
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <Field label="Search classes"><Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by class name…" /></Field>
          <Field label="Filter by section"><Select value={level} onChange={e => setLevel(e.target.value)}><option value="">All sections</option>{activeSections.map(section => <option key={section.id} value={section.name}>{section.name}</option>)}</Select></Field>
        </div>
        {loading ? <div className="space-y-3">{[1,2,3].map(x => <div key={x} className="h-14 animate-pulse rounded-lg bg-slate-100"/>)}</div>
          : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600"><tr>{['Class','Section','Class teacher','Students','Status','Actions'].map(x => <th key={x} className="px-4 py-3.5">{x}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{rows.map(row => <tr key={row.id} className="hover:bg-slate-50"><td className="px-4 py-3.5 text-base font-semibold">{row.name}</td><td className="px-4 py-3.5 text-base">{row.level}</td><td className="px-4 py-3.5 text-base">{row.classTeacherName || 'Not assigned'}</td><td className="px-4 py-3.5 text-base tabular-nums">{row.studentCount ?? 0}</td><td className="px-4 py-3.5"><span className={row.status === 'active' ? 'rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700' : 'rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600'}>{row.status}</span></td><td className="px-4 py-3.5"><div className="flex items-center gap-1.5"><button type="button" onClick={() => view(row)} title="View class" aria-label={'View ' + row.name} className="grid h-9 w-9 place-items-center rounded-lg text-blue-700 transition hover:bg-blue-50"><Eye size={17}/></button>{admin && <><button type="button" onClick={() => editSubjects(row)} title="Manage subjects" aria-label={'Manage subjects for ' + row.name} className="grid h-9 w-9 place-items-center rounded-lg text-blue-700 transition hover:bg-blue-50"><BookOpen size={16}/></button><button type="button" onClick={() => openClassForm(row)} title="Edit class" aria-label={'Edit ' + row.name} className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100"><Pencil size={16}/></button><button type="button" onClick={() => remove(row)} title="Delete class" aria-label={'Delete ' + row.name} className="grid h-9 w-9 place-items-center rounded-lg text-red-600 transition hover:bg-red-50"><Trash2 size={16}/></button></>}</div></td></tr>)}</tbody>
          </table>{!rows.length && <p className="p-8 text-center text-base text-slate-500">No classes found.</p>}</div>}
      </section>
    </div>

    {dialog && <Modal title={dialog.row ? 'Edit class' : 'Add class'} onClose={() => setDialog(null)}>
      <form onSubmit={saveClass} className="space-y-4">
        <Field label="Class name"><Input required value={dialog.values.name} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, name: e.target.value } }))} placeholder="e.g. Grade 3A" /></Field>
        <Field label="Section"><Select required value={dialog.values.level} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, level: e.target.value } }))}><option value="">Choose a section</option>{activeSections.map(section => <option key={section.id} value={section.name}>{section.name}</option>)}</Select></Field>
        <Field label="Class teacher"><Select value={dialog.values.classTeacherId} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, classTeacherId: e.target.value } }))}><option value="">No class teacher</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
        <Field label="Status"><Select value={dialog.values.status} onChange={e => setDialog(d => ({ ...d, values: { ...d.values, status: e.target.value } }))}><option value="active">Active</option><option value="inactive">Inactive</option></Select></Field>
        <div className="flex justify-end gap-2 pt-3"><button type="button" onClick={() => setDialog(null)} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold">Cancel</button><button disabled={saving || !activeSections.length} className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save class'}</button></div>
      </form>
    </Modal>}

    {sectionDialog && <Modal title={sectionDialog.row ? 'Configure section' : 'Create school section'} onClose={() => setSectionDialog(null)}>
      <form onSubmit={saveSection} className="space-y-4">
        <Field label="Section name"><Input required maxLength={60} value={sectionDialog.values.name} onChange={e => setSectionDialog(d => ({ ...d, values: { ...d.values, name: e.target.value } }))} placeholder="e.g. Early Years, Basic, Senior Secondary" /></Field>
        <Field label="Display order"><Input required type="number" min="0" max="10000" value={sectionDialog.values.sortOrder} onChange={e => setSectionDialog(d => ({ ...d, values: { ...d.values, sortOrder: e.target.value } }))} /></Field>
        <Field label="Section status"><Select value={sectionDialog.values.status} onChange={e => setSectionDialog(d => ({ ...d, values: { ...d.values, status: e.target.value } }))}><option value="active">Active</option><option value="inactive">Inactive</option></Select></Field>
        <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4"><input type="checkbox" className="mt-1 h-4 w-4" checked={sectionDialog.values.electivesEnabled} onChange={e => setSectionDialog(d => ({ ...d, values: { ...d.values, electivesEnabled: e.target.checked } }))} /><span><strong className="block text-sm">Allow elective subjects</strong><span className="mt-1 block text-xs text-slate-500">When enabled, classes in this section can offer elective subjects to students.</span></span></label>
        {sectionDialog.row && <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">Renaming a section updates its class and section-setting references within this school. Deactivation is blocked while the section still has active classes.</p>}
        <div className="flex justify-end gap-2 pt-3"><button type="button" onClick={() => setSectionDialog(null)} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold">Cancel</button><button disabled={saving} className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save section'}</button></div>
      </form>
    </Modal>}

    {detail && <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/55 p-3 sm:p-6"><section role="dialog" aria-modal="true" className="my-auto max-h-[95vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
      <div className="flex items-start justify-between gap-4"><div><h2 className="text-2xl font-bold">{detail.name}</h2><p className="mt-1 text-base text-slate-600">{detail.level} · {detail.classTeacherName || 'No class teacher'}</p></div><button onClick={() => { setDetail(null); setConfigureSubjects(false); }} className="rounded-lg px-3 py-1 text-2xl text-slate-500 hover:bg-slate-100" aria-label="Close">×</button></div>
      <div className="mt-5 grid gap-5 md:grid-cols-2"><div><h3 className="mb-2 text-lg font-bold">Students ({detail.students?.length || 0})</h3><div className="max-h-64 overflow-auto rounded-xl border border-slate-200">{detail.students?.length ? detail.students.map(s => <div key={s.id} className="border-b border-slate-100 px-3 py-2.5 text-sm last:border-0"><strong>{s.name}</strong><p className="text-xs text-slate-500">{s.admissionNo} · {s.status}</p></div>) : <p className="p-4 text-sm text-slate-500">No students enrolled.</p>}</div></div><div><h3 className="mb-2 text-lg font-bold">Assigned subjects and teachers</h3><div className="rounded-xl border border-slate-200">{detail.teachers?.length ? detail.teachers.map((t, i) => <div key={t.teacherId + t.subjectId + i} className="border-b border-slate-100 px-3 py-2.5 text-sm last:border-0"><strong>{t.subjectName}</strong><p className="text-xs text-slate-500">{t.teacherName}</p></div>) : <p className="p-4 text-sm text-slate-500">No subject teachers assigned.</p>}</div><h3 className="mb-2 mt-4 font-bold">Subjects offered</h3><div className="flex flex-wrap gap-2">{detail.subjects?.length ? detail.subjects.map(s => <span key={s.id} className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800">{s.name} · {s.type}</span>) : <span className="text-sm text-slate-500">No subjects selected.</span>}</div></div></div>
      {admin && configureSubjects && <div className="mt-6 border-t border-slate-100 pt-4"><h3 className="text-lg font-bold">Configure offered subjects</h3><p className="mt-1 text-sm text-slate-600">{detail.electivesEnabled ? 'Select subjects taught in this class and mark each as General or Elective.' : 'Electives are disabled for this section. Selected subjects will be General.'}</p>{subjectCatalog.length > 0 && <div className="mt-3 max-h-56 overflow-auto rounded-xl border border-slate-200">{subjectCatalog.map(subject => <div key={subject.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5 last:border-0"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(subjectSelection[subject.id])} onChange={e => setSubjectSelection(v => { const next = { ...v }; if (e.target.checked) next[subject.id] = 'general'; else delete next[subject.id]; return next; })} />{subject.name} <span className="text-xs text-slate-500">{subject.code}</span></label>{subjectSelection[subject.id] && (detail.electivesEnabled ? <Select value={subjectSelection[subject.id]} onChange={e => setSubjectSelection(v => ({ ...v, [subject.id]: e.target.value }))}><option value="general">General</option><option value="elective">Elective</option></Select> : <span className="text-xs text-slate-500">General</span>)}</div>)}</div>}{subjectCatalog.length === 0 && <p className="mt-3 text-sm text-slate-500">No active subjects are configured for this section yet. Add them in Subjects.</p>}<button disabled={subjectBusy} onClick={saveSubjects} className="mt-3 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{subjectBusy ? 'Saving…' : 'Save offered subjects'}</button></div>}
    </section></div>}
  </main>;
}
