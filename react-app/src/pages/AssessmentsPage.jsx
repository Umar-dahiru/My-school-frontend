import { isSchoolAdmin } from '../roles.js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get, post, put, token, savedUser } from '../../../js/api.js';

const TERMS = ['First Term', 'Second Term', 'Third Term'];
const SCORE_KEYS = ['ca1', 'ca2', 'ca3', 'exam'];
const emptyMessage = 'Choose a class and subject to open the score sheet.';
const cls = 'rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100';
function Field({ label, children }) { return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>; }
function gradeFor(total, config) {
  const found = config?.grades?.find(item => total >= Number(item.min));
  return found ? { grade: found.grade, remark: found.remark } : { grade: '-', remark: '-' };
}

export default function AssessmentsPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const admin = isSchoolAdmin(user);
  const [settings, setSettings] = useState({});
  const [classes, setClasses] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [gradingLevels, setGradingLevels] = useState({});
  const [year, setYear] = useState('');
  const [term, setTerm] = useState('First Term');
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [sheet, setSheet] = useState(null);
  const [rows, setRows] = useState([]);
  const [browse, setBrowse] = useState(false);
  const [records, setRecords] = useState([]);
  const [teacherId, setTeacherId] = useState('');
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correcting, setCorrecting] = useState(false);

  const selectedClass = classes.find(item => String(item.id) === String(classId));
  const gradingConfig = selectedClass?.level ? gradingLevels[selectedClass.level] : null;
  const activeFields = useMemo(() => {
    if (!gradingConfig) return SCORE_KEYS;
    const count = Number(gradingConfig.caCount ?? 3);
    return [...['ca1', 'ca2', 'ca3'].slice(0, count), 'exam'];
  }, [gradingConfig]);
  const maxima = useMemo(() => ({
    ca1: gradingConfig?.caMarks?.[0] ?? 10,
    ca2: gradingConfig?.caMarks?.[1] ?? 10,
    ca3: gradingConfig?.caMarks?.[2] ?? 10,
    exam: gradingConfig?.examMarks ?? 70
  }), [gradingConfig]);

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    Promise.all([
      get('/settings'),
      get('/classes'),
      get('/grading-config'),
      admin ? get('/teachers') : get('/assignments/mine')
    ]).then(([s, c, g, people]) => {
      setSettings(s);
      setYear(s.academicYear || '');
      setTerm(s.currentTerm || 'First Term');
      setClasses(c.data || []);
      setGradingLevels(g.levels || {});
      if (admin) setTeachers(people.data || []);
      else setAssignments(people.data || []);
    }).catch(e => setError(e.message || 'Unable to load assessment setup.'))
      .finally(() => setLoading(false));
  }, [admin, navigate, user]);

  const loadSubjects = useCallback(async (id) => {
    setSubjectId('');
    if (!id) { setSubjects([]); return; }
    try {
      if (admin) {
        const result = await get('/classes/' + id);
        setSubjects(result.subjects || []);
      } else {
        setSubjects(assignments.filter(a => String(a.classId) === String(id))
          .map(a => ({ id: a.subjectId, name: a.subjectName })));
      }
    } catch (e) { setSubjects([]); setError(e.message || 'Unable to load class subjects.'); }
  }, [admin, assignments]);

  const loadSheet = useCallback(async () => {
    if (!classId || !subjectId || !year || !term) return;
    setBusy(true); setError(''); setBrowse(false); setCorrecting(false);
    try {
      const result = await get('/assessments/sheet', { classId, subjectId, year, term });
      setSheet(result.sheet);
      setRows((result.data || []).map(student => ({
        ...student,
        ca1: student.ca1 ?? '',
        ca2: student.ca2 ?? '',
        ca3: student.ca3 ?? '',
        exam: student.exam ?? ''
      })));
    } catch (e) { setError(e.message || 'Unable to open score sheet.'); setSheet(null); setRows([]); }
    finally { setBusy(false); }
  }, [classId, subjectId, year, term]);

  async function browseResults() {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await get('/assessments', { year, term, ...(classId ? { classId } : {}), ...(subjectId ? { subjectId } : {}), ...(teacherId ? { teacherId } : {}), page: 1, limit: 100 });
      setRecords(result.data || []); setBrowse(true); setSheet(null);
    } catch (e) { setError(e.message || 'Unable to browse assessment records.'); }
    finally { setBusy(false); }
  }

  function updateScore(studentId, key, value) {
    setRows(current => current.map(row => row.studentId === studentId ? { ...row, [key]: value } : row));
  }

  function payloadRecords() {
    return rows.map(row => Object.fromEntries([
      ['studentId', row.studentId],
      ...SCORE_KEYS.map(key => [key, activeFields.includes(key) ? (row[key] === '' ? null : Number(row[key])) : 0])
    ]));
  }

  function validate() {
    for (const row of rows) {
      for (const key of activeFields) {
        if (row[key] === '') continue;
        const value = Number(row[key]);
        if (!Number.isInteger(value) || value < 0 || value > maxima[key]) {
          return row.name + ': ' + key.toUpperCase() + ' must be a whole number between 0 and ' + maxima[key] + '.';
        }
      }
    }
    return '';
  }

  async function saveDraft() {
    const issue = validate(); if (issue) { setError(issue); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await put('/results/draft', { classId, subjectId, year, term, records: payloadRecords() });
      setNotice('Draft saved. ' + result.saved + ' student record(s) contain scores.');
      await loadSheet();
    } catch (e) { setError(e.message || 'Unable to save assessment draft.'); }
    finally { setBusy(false); }
  }

  async function submitScores() {
    const issue = validate(); if (issue) { setError(issue); return; }
    if (!window.confirm('Submit scores for ' + rows.length + ' student(s)? Submitted scores are locked until reviewed.')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await post('/results/submit', { classId, subjectId, year, term, records: payloadRecords() });
      setNotice(result.status === 'approved' ? 'Results submitted and approved.' : 'Results submitted for administrator review.');
      await loadSheet();
    } catch (e) { setError(e.message || 'Unable to submit scores.'); }
    finally { setBusy(false); }
  }

  async function review(decision) {
    if (decision === 'return' && reviewNote.trim().length < 3) { setError('Add a note of at least 3 characters before returning scores.'); return; }
    if (!window.confirm(decision === 'approve' ? 'Approve these results? Approved results become final and appear on report cards.' : 'Return these results to the teacher for correction?')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await post('/results/review', { classId, subjectId, year, term, decision, note: reviewNote.trim() });
      setNotice(decision === 'approve' ? 'Results approved.' : 'Results returned to the teacher.');
      setReviewNote('');
      await loadSheet();
    } catch (e) { setError(e.message || 'Unable to review results.'); }
    finally { setBusy(false); }
  }

  async function saveCorrection() {
    if (correctionReason.trim().length < 5) { setError('Explain the correction in at least 5 characters.'); return; }
    const issue = validate(); if (issue) { setError(issue); return; }
    if (!window.confirm('Save this correction? The old and new scores and your reason will be recorded in the audit history.')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await post('/results/correct', { classId, subjectId, year, term, reason: correctionReason.trim(), records: payloadRecords() });
      setNotice('Correction saved. ' + result.corrected + ' score value(s) changed.');
      setCorrectionReason(''); setCorrecting(false);
      await loadSheet();
    } catch (e) { setError(e.message || 'Unable to save correction.'); }
    finally { setBusy(false); }
  }

  const completeCount = rows.filter(row => activeFields.every(key => row[key] !== '')).length;
  const years = Array.from(new Set([settings.academicYear, year].filter(Boolean)));

  if (!token() || !user) return null;
  if (loading) return <main className="min-h-screen bg-slate-50 p-8 text-slate-500">Loading assessments…</main>;

  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">Academic management</p><h1 className="mt-1 text-3xl font-bold">Assessments</h1><p className="mt-2 text-sm text-slate-500">Enter scores, save drafts and submit results for review.</p></div><div className="flex flex-wrap gap-2"><Link to="/dashboard" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Dashboard</Link><Link to="/exam-papers" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Exam papers</Link>{admin && <button onClick={browseResults} disabled={busy} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Browse results</button>}</div></header>
    {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}{error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <section className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
      <Field label="Academic year"><select className={cls} value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></Field>
      <Field label="Term"><select className={cls} value={term} onChange={e => setTerm(e.target.value)}>{TERMS.map(t => <option key={t}>{t}</option>)}</select></Field>
      <Field label="Class"><select className={cls} value={classId} onChange={e => { setClassId(e.target.value); loadSubjects(e.target.value); }}><option value="">Select class</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label="Subject"><select className={cls} value={subjectId} onChange={e => setSubjectId(e.target.value)} disabled={!classId}><option value="">Select subject</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}{s.type ? ' (' + s.type + ')' : ''}</option>)}</select></Field>
      {admin && <Field label="Teacher filter"><select className={cls} value={teacherId} onChange={e => setTeacherId(e.target.value)}><option value="">All teachers</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>}
      <div className="flex items-end gap-2"><button onClick={loadSheet} disabled={!classId || !subjectId || busy} className="w-full rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Loading…' : 'Open score sheet'}</button></div>
    </section>

    {browse ? <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold">Saved assessment records</h2><p className="mt-1 text-xs text-slate-500">{records.length} records · first 100 shown</p></div><div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Student','Class','Subject','Teacher','CA1','CA2','CA3','Exam','Total','Grade','Sheet status'].map(h => <th key={h} className="px-3 py-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{records.map(r => <tr key={r.id}>{[r.studentName,r.className,r.subjectName,r.teacherName || '-',r.ca1,r.ca2,r.ca3,r.exam,r.total,r.grade,r.sheetStatus || '-'].map((v,i) => <td key={i} className="px-3 py-3">{v ?? '-'}</td>)}</tr>)}</tbody></table>{!records.length && <p className="p-8 text-center text-sm text-slate-500">No results found for these filters.</p>}</div></section> : sheet && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold">{selectedClass?.name} · {subjects.find(s => String(s.id) === String(subjectId))?.name}</h2><p className="mt-1 text-xs text-slate-500">{term} {year} · Status: <span className="font-semibold">{sheet.status}</span></p></div><p className="text-sm text-slate-500">{completeCount} / {rows.length} students complete</p></div>
      {sheet.status === 'returned' && sheet.reviewNote && <p className="border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">Administrator note: {sheet.reviewNote}</p>}
      <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-3">Student</th>{activeFields.map(key => <th key={key} className="px-3 py-3">{key.toUpperCase()} / {maxima[key]}</th>)}<th className="px-3 py-3">Total</th><th className="px-3 py-3">Grade</th><th className="px-3 py-3">Remark</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map(row => { const complete = activeFields.every(key => row[key] !== ''); const total = complete ? activeFields.reduce((sum,key) => sum + Number(row[key]),0) : null; const grade = total == null ? {grade:'-',remark:'-'} : gradeFor(total,gradingConfig); const editable = (sheet.canEdit || correcting) && (!sheet.canEdit ? admin : true); return <tr key={row.studentId}><td className="px-3 py-3 font-medium">{row.name}<p className="text-xs font-normal text-slate-500">{row.admissionNo}</p></td>{activeFields.map(key => <td key={key} className="px-3 py-2"><input aria-label={row.name + ' ' + key} type="number" min="0" max={maxima[key]} step="1" disabled={!editable} value={row[key]} onChange={e => updateScore(row.studentId,key,e.target.value)} className="w-24 rounded-lg border border-slate-300 px-2.5 py-2 disabled:bg-slate-100" /></td>)}<td className="px-3 py-3 font-semibold">{total ?? '-'}</td><td className="px-3 py-3">{grade.grade}</td><td className="px-3 py-3">{grade.remark}</td></tr>; })}</tbody></table></div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-4">
        <div className="flex flex-wrap gap-2">{sheet.canEdit && <><button disabled={busy} onClick={saveDraft} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Save draft</button><button disabled={busy || !rows.length} onClick={submitScores} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Submit results</button></>}{admin && sheet.status === 'submitted' && <><button disabled={busy} onClick={() => review('approve')} className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8]">Approve results</button><button disabled={busy} onClick={() => review('return')} className="rounded-xl border border-amber-300 px-4 py-2 text-sm font-semibold text-amber-800">Return to teacher</button></>}{admin && ['submitted','approved','returned'].includes(sheet.status) && !correcting && <button onClick={() => setCorrecting(true)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Correct scores</button>}</div>
        {correcting && <div className="flex w-full flex-wrap items-end gap-2"><Field label="Reason for correction"><input value={correctionReason} onChange={e => setCorrectionReason(e.target.value)} className={cls + ' min-w-72'} placeholder="Explain why the scores are changing" /></Field><button disabled={busy} onClick={saveCorrection} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Save correction</button><button onClick={() => setCorrecting(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Cancel</button></div>}
      </div>
    </section>}
    {!sheet && !browse && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">{emptyMessage}</div>}
  </div></main>;
}
