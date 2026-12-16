import { isSchoolAdmin } from '../roles.js';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, post, put, del, token, savedUser } from '../../../js/api.js';

const STATUSES = ['Active', 'Inactive', 'Graduated', 'Withdrawn'];
const COLUMNS = ['AdmissionNo', 'Name', 'Gender', 'DOB', 'Class', 'ElectiveSubjectCode', 'GuardianName', 'GuardianPhone', 'GuardianEmail', 'AdmissionDate', 'Status'];

function Field({ label, children, className = '' }) {
  return <label className={`block text-sm font-medium text-slate-700 ${className}`}>{label}{children}</label>;
}
function Input(props) {
  return <input {...props} className={`mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100 disabled:bg-slate-100 ${props.className || ''}`} />;
}
function Select(props) {
  return <select {...props} className={`mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100 ${props.className || ''}`} />;
}
const dateText = (value) => value ? new Date(value + (String(value).length === 10 ? 'T00:00:00' : '')).toLocaleDateString() : '—';

export default function StudentsPage() {
  const user = useMemo(() => savedUser(), []);
  const isAdmin = isSchoolAdmin(user);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [settings, setSettings] = useState({});
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ q: '', classId: '', level: '', status: '' });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const [saving, setSaving] = useState(false);
  const [electives, setElectives] = useState([]);
  const [nextAdmission, setNextAdmission] = useState(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const pageSize = 20;

  const loadReferenceData = useCallback(async () => {
    const [classResult, schoolSettings, sectionResult] = await Promise.all([get('/classes'), get('/settings'), get('/sections')]);
    setClasses(classResult.data || []);
    setSettings(schoolSettings || {});
    setSections(sectionResult.data || []);
  }, []);

  const loadStudents = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await get('/students', { ...filters, page, limit: pageSize });
      setRows(result.data || []); setTotal(result.total || 0);
    } catch (err) { setError(err.message || 'Unable to load students.'); }
    finally { setLoading(false); }
  }, [filters, page]);

  useEffect(() => {
    if (!token() || !user) { window.location.assign('/login'); return; }
    loadReferenceData().catch(err => setError(err.message || 'Could not load school settings.'));
  }, [loadReferenceData, user]);

  useEffect(() => { loadStudents(); }, [loadStudents]);

  const fetchLastAdmission = useCallback(async (classId) => {
    if (!isAdmin) return;
    try { setNextAdmission(await get('/students/last-admission', classId ? { classId } : {})); }
    catch (err) { setError(err.message || 'Could not retrieve the next admission number.'); }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin && classes.length) fetchLastAdmission(filters.classId || classes[0].id);
  }, [isAdmin, classes, filters.classId, fetchLastAdmission]);

  async function loadElectives(classId) {
    if (!classId) { setElectives([]); return; }
    const result = await get(`/classes/${classId}/subjects`);
    setElectives(result.electives || []);
  }

  async function openStudentForm(student = null) {
    const initial = student ? {
      ...student,
      admissionNumber: '',
      admissionNo: student.admissionNo || '',
      dob: student.dob || '',
      admissionDate: student.admissionDate || '',
      guardianName: student.guardianName || '',
      guardianPhone: student.guardianPhone || '',
      guardianEmail: student.guardianEmail || '',
      electiveSubjectId: student.electiveSubjectId || '',
      classId: student.classId || '',
      status: student.status || 'Active',
    } : {
      admissionNumber: nextAdmission?.nextNumber || '0001',
      name: '', gender: 'Male', dob: '', classId: classes[0]?.id || '',
      electiveSubjectId: '', status: 'Active', guardianName: '', guardianPhone: '',
      guardianEmail: '', admissionDate: new Date().toISOString().slice(0, 10),
    };
    setError('');
    try { await loadElectives(initial.classId); }
    catch (err) { setError(err.message || 'Could not load class electives.'); }
    setDialog({ mode: student ? 'edit' : 'create', student, values: initial });
  }

  async function changeFormField(name, value) {
    setDialog(current => ({ ...current, values: { ...current.values, [name]: value } }));
    if (name === 'classId') {
      try {
        await loadElectives(value);
        if (isAdmin && dialog?.mode === 'create') {
          const info = await get('/students/last-admission', { classId: value });
          setNextAdmission(info);
          setDialog(current => current ? ({ ...current, values: { ...current.values, classId: value, admissionNumber: info.nextNumber, electiveSubjectId: '' } }) : current);
        }
      } catch (err) { setError(err.message || 'Could not load class details.'); }
    }
  }

  async function saveStudent(event) {
    event.preventDefault();
    const value = dialog.values;
    setSaving(true); setError('');
    try {
      const payload = {
        name: value.name.trim(), gender: value.gender, dob: value.dob || null,
        classId: value.classId, electiveSubjectId: value.electiveSubjectId || null,
        status: value.status, guardianName: value.guardianName.trim(),
        guardianPhone: value.guardianPhone.trim(), guardianEmail: value.guardianEmail.trim(),
        admissionDate: value.admissionDate || null,
      };
      if (dialog.mode === 'create') {
        payload.admissionNumber = value.admissionNumber.trim();
        await post('/students', payload);
      } else {
        payload.admissionNo = value.admissionNo.trim();
        await put('/students/' + dialog.student.id, payload);
      }
      setDialog(null); setNotice('Student record saved successfully.');
      await Promise.all([loadStudents(), fetchLastAdmission(filters.classId || classes[0]?.id)]);
    } catch (err) { setError(err.message || 'Could not save this student.'); }
    finally { setSaving(false); }
  }

  async function deleteStudent(student) {
    if (!window.confirm(`Delete ${student.name}? Their assessment records will also be deleted.`)) return;
    try {
      await del('/students/' + student.id);
      setNotice('Student deleted.'); await loadStudents();
    } catch (err) { setError(err.message || 'Could not delete student.'); }
  }

  async function exportStudents() {
    setError('');
    try {
      const XLSX = await import('xlsx');
      const result = await get('/students', { ...filters, page: 1, limit: 2000 });
      if (!result.data?.length) { setNotice('There are no students to export for these filters.'); return; }
      const sheet = XLSX.utils.json_to_sheet(result.data.map(s => ({
        AdmissionNo: s.admissionNo, Name: s.name, Gender: s.gender, DOB: s.dob || '',
        Class: s.className, ElectiveSubjectCode: '', GuardianName: s.guardianName,
        GuardianPhone: s.guardianPhone, GuardianEmail: s.guardianEmail,
        AdmissionDate: s.admissionDate || '', Status: s.status,
      })), { header: COLUMNS });
      const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, sheet, 'Students');
      XLSX.writeFile(book, 'nextech-students.xlsx');
    } catch (err) { setError(err.message || 'Could not export students.'); }
  }

  async function downloadTemplate() {
    const XLSX = await import('xlsx');
    const book = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([COLUMNS, ['0001', 'Aisha Musa Bello', 'Female', '2015-04-12', 'Primary 3A', '', 'Musa Bello', '08031234567', 'parent@example.com', '2026-09-08', 'Active']]);
    XLSX.utils.book_append_sheet(book, sheet, 'Students');
    XLSX.writeFile(book, 'nextech-student-template.xlsx');
  }

  async function importFile(file) {
    if (!file) return;
    setImportBusy(true); setError(''); setImportResult(null);
    try {
      const XLSX = await import('xlsx');
      const book = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      const sheet = book.Sheets[book.SheetNames[0]];
      const source = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });
      const rowsToSend = source.map(row => ({
        admissionNo: String(row.AdmissionNo ?? row.admissionNo ?? '').trim(),
        name: String(row.Name ?? row.name ?? '').trim(),
        gender: String(row.Gender ?? row.gender ?? '').trim(),
        dob: row.DOB || row.dob || null,
        className: String(row.Class ?? row.className ?? '').trim(),
        electiveSubjectCode: String(row.ElectiveSubjectCode ?? '').trim(),
        guardianName: String(row.GuardianName ?? '').trim(),
        guardianPhone: String(row.GuardianPhone ?? '').trim(),
        guardianEmail: String(row.GuardianEmail ?? '').trim(),
        admissionDate: row.AdmissionDate || null,
        status: String(row.Status || 'Active').trim(),
      }));
      if (!rowsToSend.length) throw new Error('The selected spreadsheet contains no student rows.');
      const result = await post('/students/import', { rows: rowsToSend });
      setImportResult({ result, sent: rowsToSend });
      setNotice(`Import completed: ${result.imported} saved, ${result.rejected?.length || 0} rejected.`);
      await loadStudents();
    } catch (err) { setError(err.message || 'Student import failed.'); }
    finally { setImportBusy(false); }
  }

  async function downloadRejected() {
    if (!importResult) return;
    const XLSX = await import('xlsx');
    const { result, sent } = importResult;
    const failed = (result.rejected || []).map(item => {
      const row = sent[item.row - 2] || {};
      return { AdmissionNo: row.admissionNo, Name: row.name, Gender: row.gender, DOB: row.dob, Class: row.className, GuardianName: row.guardianName, GuardianPhone: row.guardianPhone, GuardianEmail: row.guardianEmail, AdmissionDate: row.admissionDate, Status: row.status, Problem: (item.errors || []).join('; ') };
    });
    const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(failed), 'Rejected rows'); XLSX.writeFile(book, 'nextech-student-import-errors.xlsx');
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));


  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8">
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm font-semibold text-blue-700">School management</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Students</h1><p className="mt-2 text-sm text-slate-500">Manage student records, admissions and guardian details.</p></div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && <><button onClick={() => openStudentForm()} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">Add student</button><button onClick={downloadTemplate} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold">Template</button><label className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold">{importBusy ? 'Importing…' : 'Import Excel'}<input type="file" accept=".xlsx,.xls,.csv" className="hidden" disabled={importBusy} onChange={e => { importFile(e.target.files?.[0]); e.target.value = ''; }} /></label></>}
          <button onClick={exportStudents} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50">Export Excel</button>
        </div>
      </div>

      {notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
      {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {isAdmin && nextAdmission && <div className="mb-5 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">Latest admission: <strong>{nextAdmission.lastAdmissionNo || 'None yet'}</strong> · Next number: <strong>{nextAdmission.nextNumber}</strong> · Academic year: {settings.academicYear || 'Not set'}</div>}

      <section className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-4">
        <Field label="Search by name or admission number"><Input value={filters.q} placeholder="Search students…" onChange={e => { setPage(1); setFilters(f => ({ ...f, q: e.target.value })); }} /></Field>
        <Field label="Class"><Select value={filters.classId} onChange={e => { setPage(1); setFilters(f => ({ ...f, classId: e.target.value })); }}><option value="">All classes</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="School section"><Select value={filters.level} onChange={e => { setPage(1); setFilters(f => ({ ...f, level: e.target.value })); }}><option value="">All levels</option>{sections.filter(section => section.status === 'active').map(section => <option key={section.id} value={section.name}>{section.name}</option>)}</Select></Field>
        <Field label="Student status"><Select value={filters.status} onChange={e => { setPage(1); setFilters(f => ({ ...f, status: e.target.value })); }}><option value="">All statuses</option>{STATUSES.map(status => <option key={status}>{status}</option>)}</Select></Field>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold">Student directory</h2><p className="mt-1 text-xs text-slate-500">{total.toLocaleString()} records</p></div><span className="text-xs text-slate-400">Page {page} of {totalPages}</span></div>
        {loading ? <p className="p-8 text-sm text-slate-500">Loading student records…</p> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>{['Admission no.','Student','Gender','Class','Guardian phone','Status','Actions'].map(x=><th key={x} className="px-4 py-3 font-semibold">{x}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{rows.map(s=><tr key={s.id} className="hover:bg-slate-50/70"><td className="px-4 py-3 font-medium">{s.admissionNo}</td><td className="px-4 py-3"><p className="font-semibold">{s.name}</p><p className="text-xs text-slate-500">{s.guardianEmail || 'No guardian email'}</p></td><td className="px-4 py-3">{s.gender}</td><td className="px-4 py-3">{s.className}</td><td className="px-4 py-3">{s.guardianPhone || '—'}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{s.status}</span></td><td className="px-4 py-3"><div className="flex items-center gap-1.5"><button type="button" onClick={() => setDialog({ mode: 'view', student: s, values: s })} title="View student" aria-label={'View ' + s.name} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"><Eye size={16}/><span>View</span></button>{isAdmin && <><button type="button" onClick={() => openStudentForm(s)} title="Edit student" aria-label={'Edit ' + s.name} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"><Pencil size={15}/><span>Edit</span></button><button type="button" onClick={() => deleteStudent(s)} title="Delete student" aria-label={'Delete ' + s.name} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-red-600 transition hover:bg-red-50"><Trash2 size={15}/><span>Delete</span></button></>}</div></td></tr>)}</tbody>
        </table>{!rows.length && <p className="p-8 text-center text-sm text-slate-500">No students match your search or filters.</p>}</div>}
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3"><p className="text-xs text-slate-500">Showing {rows.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, total)} of {total}</p><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-40">Previous</button><button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-40">Next</button></div></div>
      </section>

      {dialog && <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-6" onMouseDown={e => { if (e.target === e.currentTarget) setDialog(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="student-dialog-title" className="my-auto max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
          <div className="mb-5 flex items-start justify-between"><div><h2 id="student-dialog-title" className="text-xl font-bold">{dialog.mode === 'view' ? 'Student details' : dialog.mode === 'edit' ? 'Edit student' : 'Add student'}</h2><p className="mt-1 text-sm text-slate-500">{dialog.mode === 'view' ? 'Student profile and guardian information.' : 'Complete the required student information.'}</p></div><button onClick={() => setDialog(null)} aria-label="Close" className="rounded-lg px-2 py-1 text-xl text-slate-400 hover:bg-slate-100">×</button></div>
          {dialog.mode === 'view' ? <dl className="grid gap-4 sm:grid-cols-2">{[['Admission number',dialog.student.admissionNo],['Full name',dialog.student.name],['Gender',dialog.student.gender],['Date of birth',dateText(dialog.student.dob)],['Class',dialog.student.className],['Elective subject',dialog.student.electiveSubjectName || '—'],['Status',dialog.student.status],['Guardian name',dialog.student.guardianName || '—'],['Guardian phone',dialog.student.guardianPhone || '—'],['Guardian email',dialog.student.guardianEmail || '—'],['Admission date',dateText(dialog.student.admissionDate)]].map(([k,v])=><div key={k}><dt className="text-xs font-medium text-slate-500">{k}</dt><dd className="mt-1 text-sm font-semibold">{v || '—'}</dd></div>)}</dl> : <form onSubmit={saveStudent} className="grid gap-4 sm:grid-cols-2">
            {dialog.mode === 'create' ? <Field label="Admission number"><Input required value={dialog.values.admissionNumber || ''} onChange={e => changeFormField('admissionNumber', e.target.value)} placeholder="Enter admission number" /></Field> : <Field label="Admission number"><Input required value={dialog.values.admissionNo || ''} onChange={e => changeFormField('admissionNo',e.target.value)} /></Field>}
            <Field label="Full name"><Input required minLength={2} value={dialog.values.name || ''} onChange={e => changeFormField('name',e.target.value)} placeholder="Surname and other names" /></Field>
            <Field label="Gender"><Select value={dialog.values.gender || 'Male'} onChange={e => changeFormField('gender',e.target.value)}><option>Male</option><option>Female</option></Select></Field>
            <Field label="Date of birth"><Input type="date" value={dialog.values.dob || ''} onChange={e => changeFormField('dob',e.target.value)} /></Field>
            <Field label="Class"><Select required value={dialog.values.classId || ''} onChange={e => changeFormField('classId',e.target.value)}><option value="">Select class</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            <Field label="Elective subject"><Select value={dialog.values.electiveSubjectId || ''} onChange={e => changeFormField('electiveSubjectId',e.target.value)}><option value="">{electives.length ? 'Select one elective subject' : 'No elective subjects for this class'}</option>{electives.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</Select><span className="mt-1 block text-xs text-slate-500">General subjects are assigned automatically.</span></Field>
            <Field label="Status"><Select value={dialog.values.status || 'Active'} onChange={e => changeFormField('status',e.target.value)}>{STATUSES.map(s=><option key={s}>{s}</option>)}</Select></Field>
            <Field label="Guardian name"><Input value={dialog.values.guardianName || ''} onChange={e => changeFormField('guardianName',e.target.value)} /></Field>
            <Field label="Guardian phone"><Input type="tel" value={dialog.values.guardianPhone || ''} onChange={e => changeFormField('guardianPhone',e.target.value)} /></Field>
            <Field label="Guardian email"><Input type="email" value={dialog.values.guardianEmail || ''} onChange={e => changeFormField('guardianEmail',e.target.value)} /></Field>
            <Field label="Admission date"><Input type="date" value={dialog.values.admissionDate || ''} onChange={e => changeFormField('admissionDate',e.target.value)} /></Field>
            {error && <p role="alert" className="sm:col-span-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2"><button type="button" onClick={() => setDialog(null)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold">Cancel</button><button disabled={saving} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : 'Save student'}</button></div>
          </form>}
        </section>
      </div>}

      {importResult && <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4"><section className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl"><h2 className="text-xl font-bold">Student import results</h2><div className="mt-4 grid grid-cols-3 gap-3 text-center"><div className="rounded-xl bg-slate-50 p-3"><p className="text-2xl font-bold">{importResult.sent.length}</p><p className="text-xs text-slate-500">Rows</p></div><div className="rounded-xl bg-emerald-50 p-3"><p className="text-2xl font-bold text-emerald-700">{importResult.result.imported}</p><p className="text-xs text-slate-500">Saved</p></div><div className="rounded-xl bg-red-50 p-3"><p className="text-2xl font-bold text-red-700">{importResult.result.rejected?.length || 0}</p><p className="text-xs text-slate-500">Rejected</p></div></div>{importResult.result.rejected?.length > 0 && <><h3 className="mt-5 font-semibold">Rejected rows</h3><div className="mt-2 max-h-40 overflow-auto rounded-xl border border-slate-200">{importResult.result.rejected.map(r=><div key={r.row} className="border-b border-slate-100 p-3 text-sm"><strong>Row {r.row} · {r.admissionNo}</strong><p className="mt-1 text-red-700">{(r.errors || []).join('; ')}</p></div>)}</div><button onClick={downloadRejected} className="mt-3 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">Download rejected rows</button></>}<div className="mt-5 flex justify-end"><button onClick={() => setImportResult(null)} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white">Close</button></div></section></div>}
    </div>
  </main>;
}
