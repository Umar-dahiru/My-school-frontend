import { isSchoolAdmin } from '../roles.js';
import { useConfirmDialog } from '../components/ConfirmDialog.jsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get, post, put, del, apiBlob, token, savedUser } from '../../../js/api.js';

const TERMS = ['First Term', 'Second Term', 'Third Term'];
const OPTION_KEYS = ['A', 'B', 'C', 'D'];
const emptyQuestion = section => ({ section, body: '', marks: section === 'objective' ? 1 : 10, optionA: '', optionB: '', optionC: '', optionD: '', answer: '' });
function Field({ label, children }) { return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>; }
function Input(props) { return <input {...props} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />; }
function Select(props) { return <select {...props} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />; }
function downloadBlob(blob, name) { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = name.replace(/[\\/:*?"<>|]/g, '-'); document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 10000); }

export default function ExamPapersPage() {
  const { confirm: confirmAction } = useConfirmDialog();
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const admin = isSchoolAdmin(user);
  const [settings, setSettings] = useState({});
  const [classes, setClasses] = useState([]);
  const [mine, setMine] = useState([]);
  const [rows, setRows] = useState([]);
  const [year, setYear] = useState('');
  const [term, setTerm] = useState('');
  const [status, setStatus] = useState('');
  const [includeAnswers, setIncludeAnswers] = useState(false);
  const [paper, setPaper] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadList = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await get('/exam-papers', { ...(year ? { year } : {}), ...(term ? { term } : {}), ...(status ? { status } : {}) });
      setRows(result.data || []);
    } catch (e) { setError(e.message || 'Unable to load exam papers.'); }
    finally { setLoading(false); }
  }, [year, term, status]);

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    Promise.all([get('/settings'), get('/classes'), admin ? Promise.resolve({ data: [] }) : get('/assignments/mine')])
      .then(([s, c, a]) => { setSettings(s); setYear(s.academicYear || ''); setClasses(c.data || []); setMine(a.data || []); })
      .catch(e => setError(e.message || 'Unable to load exam paper setup.'));
  }, [admin, navigate, user]);
  useEffect(() => { if (year) loadList(); }, [year, loadList]);

  async function subjectsFor(classId) {
    if (!classId) return [];
    if (!admin) return mine.filter(a => a.classId === classId).map(a => ({ id: a.subjectId, name: a.subjectName }));
    const result = await get('/classes/' + classId);
    return result.subjects || [];
  }
  async function openEditor(id = null) {
    setError(''); setNotice('');
    try {
      if (id) {
        const current = await get('/exam-papers/' + id);
        current.durationMinutes = current.durationMinutes ?? '';
        setSubjects([{ id: current.subjectId, name: current.subjectName }]);
        setPaper(current);
      } else {
        setSubjects([]);
        setPaper({ id: null, classId: '', subjectId: '', year: settings.academicYear || year, term: settings.currentTerm || 'First Term', title: '', durationMinutes: '', instructions: '', status: 'draft', questions: [] });
      }
    } catch (e) { setError(e.message || 'Unable to open this exam paper.'); }
  }
  function updatePaper(key, value) { setPaper(p => ({ ...p, [key]: value })); }
  function updateQuestion(index, key, value) {
    setPaper(p => ({ ...p, questions: p.questions.map((q, i) => i === index ? { ...q, [key]: key === 'marks' ? value : value } : q) }));
  }
  function addQuestion(section) { setPaper(p => ({ ...p, questions: [...p.questions, emptyQuestion(section)] })); }
  function removeQuestion(index) { setPaper(p => ({ ...p, questions: p.questions.filter((_, i) => i !== index) })); }

  function buildPayload() {
    return {
      title: String(paper.title || '').trim(),
      durationMinutes: paper.durationMinutes === '' || paper.durationMinutes == null ? null : Number(paper.durationMinutes),
      instructions: paper.instructions || '',
      questions: paper.questions.map(q => ({ section: q.section, body: String(q.body || '').trim(), marks: Number(q.marks), optionA: q.optionA || '', optionB: q.optionB || '', optionC: q.optionC || '', optionD: q.optionD || '', answer: q.answer || '' })),
    };
  }
  function validatePaper() {
    if (!paper.title?.trim()) return 'Enter an exam paper title.';
    if (paper.durationMinutes !== '' && paper.durationMinutes != null && (!Number.isInteger(Number(paper.durationMinutes)) || Number(paper.durationMinutes) < 5 || Number(paper.durationMinutes) > 600)) return 'Duration must be between 5 and 600 minutes.';
    for (let i = 0; i < paper.questions.length; i++) {
      const q = paper.questions[i];
      if (!q.body?.trim()) return 'Write the text for every question.';
      if (!Number.isInteger(Number(q.marks)) || Number(q.marks) < 1 || Number(q.marks) > 100) return 'Each question must have between 1 and 100 marks.';
      if (q.section === 'objective' && (!q.optionA?.trim() || !q.optionB?.trim())) return 'Objective questions need at least options A and B.';
      if (q.section === 'objective' && q.answer && !q['option' + q.answer]?.trim()) return 'The selected correct answer must have an option value.';
    }
    return '';
  }
  async function savePaper() {
    const validation = validatePaper();
    if (validation) throw new Error(validation);
    const payload = buildPayload();
    if (!paper.id) {
      if (!paper.classId || !paper.subjectId) throw new Error('Choose the class and subject first.');
      const created = await post('/exam-papers', { classId: paper.classId, subjectId: paper.subjectId, year: paper.year, term: paper.term, ...payload });
      setPaper(p => ({ ...p, id: created.id }));
      return created.id;
    }
    await put('/exam-papers/' + paper.id, payload);
    return paper.id;
  }
  async function saveDraft() {
    setBusy(true); setError(''); setNotice('');
    try { await savePaper(); setNotice('Exam paper draft saved.'); await loadList(); }
    catch (e) { setError(e.message || 'Unable to save this paper.'); }
    finally { setBusy(false); }
  }
  async function submitPaper() {
    if (!(await confirmAction({ title: 'Submit this exam paper?', message: 'You will not be able to edit it afterwards unless an administrator reopens it.', confirmLabel: 'Submit paper', tone: 'success' }))) return;
    setBusy(true); setError('');
    try {
      const id = await savePaper();
      await post('/exam-papers/' + id + '/submit');
      setPaper(null); setNotice('Exam paper submitted to the administrator.'); await loadList();
    } catch (e) { setError(e.message || 'Unable to submit this paper.'); }
    finally { setBusy(false); }
  }
  async function reopenPaper(row) {
    if (!(await confirmAction({ title: 'Reopen this exam paper?', message: 'The teacher will be able to edit this submitted paper again.', confirmLabel: 'Reopen paper', tone: 'success' }))) return;
    try { await post('/exam-papers/' + row.id + '/reopen'); setNotice('Paper reopened for the teacher.'); await loadList(); }
    catch (e) { setError(e.message || 'Unable to reopen this paper.'); }
  }
  async function deletePaper(row) {
    if (!(await confirmAction({ title: 'Delete this exam paper?', message: 'This will permanently delete the paper and all its questions.', confirmLabel: 'Delete paper', tone: 'danger' }))) return;
    try { await del('/exam-papers/' + row.id); setNotice('Exam paper deleted.'); await loadList(); }
    catch (e) { setError(e.message || 'Unable to delete this paper.'); }
  }
  async function downloadPdf(row) {
    try {
      const blob = await apiBlob('/exam-papers/' + row.id + '/pdf', includeAnswers ? { answers: 1 } : {});
      downloadBlob(blob, 'Exam - ' + row.className + ' - ' + row.subjectName + ' - ' + row.term + ' ' + row.year + '.pdf');
    } catch (e) { setError(e.message || 'Unable to download the PDF.'); }
  }
  async function downloadZip() {
    if (!term) { setError('Choose a term before downloading submitted papers.'); return; }
    try {
      const blob = await apiBlob('/exam-papers/zip', { year, term, ...(includeAnswers ? { answers: 1 } : {}) });
      downloadBlob(blob, 'Exam papers - ' + term + ' - ' + year + '.zip');
    } catch (e) { setError(e.message || 'Unable to download the ZIP.'); }
  }
  async function changeClass(value) {
    updatePaper('classId', value); updatePaper('subjectId', '');
    try { setSubjects(await subjectsFor(value)); }
    catch (e) { setSubjects([]); setError(e.message || 'Unable to load subjects for this class.'); }
  }

  if (!token() || !user) return null;
  const readOnly = paper?.id && paper.status === 'submitted' && !admin;
  const totalMarks = paper?.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0) || 0;
  const years = Array.from(new Set([settings.academicYear, year, ...[1,2,3].map(n => { const parts = String(settings.academicYear || year).split('/'); return parts.length === 2 ? (Number(parts[0])-n) + '/' + (Number(parts[1])-n) : ''; })].filter(Boolean)));

  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">School management</p><h1 className="mt-1 text-3xl font-bold">Exam questions</h1><p className="mt-2 text-sm text-slate-500">Prepare, submit and review examination papers.</p></div><div className="flex flex-wrap gap-2"><Link to="/assessments" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Assessments</Link>{!paper && <button onClick={() => openEditor()} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">New exam paper</button>}</div></header>
    {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}{error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {!paper ? <><section className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4"><Field label="Academic year"><Select value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</Select></Field><Field label="Term"><Select value={term} onChange={e => setTerm(e.target.value)}><option value="">All terms</option>{TERMS.map(t => <option key={t}>{t}</option>)}</Select></Field><Field label="Status"><Select value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="submitted">Submitted</option></Select></Field>{admin && <div className="flex items-end"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeAnswers} onChange={e => setIncludeAnswers(e.target.checked)} /> Include answer keys in PDFs</label></div>}</section>
      {admin && <div className="mb-4 flex justify-end"><button onClick={downloadZip} disabled={!term} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50">Download submitted papers (ZIP)</button></div>}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold">Exam paper directory</h2><p className="mt-1 text-xs text-slate-500">{rows.length} papers</p></div>{loading ? <p className="p-8 text-sm text-slate-500">Loading papers…</p> : <div className="overflow-x-auto"><table className="w-full min-w-[950px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Paper','Class','Subject',...(admin ? ['Teacher'] : []),'Questions','Marks','Status','Actions'].map(x => <th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map(r => { const canEdit = admin || r.status === 'draft'; return <tr key={r.id}><td className="px-4 py-3 font-semibold">{r.title}<p className="text-xs font-normal text-slate-500">{r.term} · {r.year}</p></td><td className="px-4 py-3">{r.className}</td><td className="px-4 py-3">{r.subjectName}</td>{admin && <td className="px-4 py-3">{r.teacherName}</td>}<td className="px-4 py-3">{r.questionCount}</td><td className="px-4 py-3">{r.totalMarks}</td><td className="px-4 py-3"><span className={r.status === 'submitted' ? 'rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700' : 'rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600'}>{r.status}</span></td><td className="px-4 py-3"><div className="flex flex-wrap gap-3"><button onClick={() => openEditor(r.id)} className="font-semibold text-blue-700">{canEdit ? 'Edit' : 'View'}</button>{admin && <button onClick={() => downloadPdf(r)} className="font-semibold text-blue-700">PDF</button>}{admin && r.status === 'submitted' && <button onClick={() => reopenPaper(r)} className="font-semibold text-slate-700">Reopen</button>}{canEdit && <button onClick={() => deletePaper(r)} className="font-semibold text-red-600">Delete</button>}</div></td></tr>; })}</tbody></table>{!rows.length && <p className="p-8 text-center text-sm text-slate-500">No exam papers match these filters.</p>}</div>}</section></> : <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="mb-5 flex items-center justify-between"><div><h2 className="text-xl font-bold">{paper.id ? (readOnly ? 'Submitted exam paper' : 'Edit exam paper') : 'New exam paper'}</h2><p className="mt-1 text-sm text-slate-500">{paper.status}</p></div><button onClick={() => setPaper(null)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">Back to list</button></div>
      {readOnly && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">This paper has been submitted. Ask an administrator to reopen it before editing.</p>}
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Class"><Select disabled={Boolean(paper.id) || readOnly} value={paper.classId} onChange={e => changeClass(e.target.value)}><option value="">Select class</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field><Field label="Subject"><Select disabled={Boolean(paper.id) || readOnly} value={paper.subjectId} onChange={e => updatePaper('subjectId',e.target.value)}><option value="">Select subject</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}{s.type ? ' ('+s.type+')' : ''}</option>)}</Select></Field><Field label="Academic year"><Input disabled={Boolean(paper.id) || readOnly} value={paper.year} onChange={e => updatePaper('year',e.target.value)} /></Field><Field label="Term"><Select disabled={Boolean(paper.id) || readOnly} value={paper.term} onChange={e => updatePaper('term',e.target.value)}>{TERMS.map(t => <option key={t}>{t}</option>)}</Select></Field><div className="sm:col-span-2"><Field label="Paper title"><Input disabled={readOnly} value={paper.title} onChange={e => updatePaper('title',e.target.value)} placeholder="e.g. First Term Examination" /></Field></div><Field label="Duration (minutes)"><Input disabled={readOnly} type="number" min="5" max="600" value={paper.durationMinutes} onChange={e => updatePaper('durationMinutes',e.target.value)} placeholder="60" /></Field><div className="sm:col-span-2"><Field label="Instructions"><textarea disabled={readOnly} rows="3" value={paper.instructions} onChange={e => updatePaper('instructions',e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm" placeholder="Instructions for students…" /></Field></div></div>
      {['objective','theory'].map(section => <div key={section} className="mt-7"><div className="mb-3 flex items-center justify-between"><h3 className="font-bold">{section === 'objective' ? 'Section A: Objective questions' : 'Section B: Theory questions'}</h3>{!readOnly && <button onClick={() => addQuestion(section)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Add question</button>}</div>{paper.questions.map((q,index) => ({...q,index})).filter(q => q.section === section).map((q,position) => <article key={q.index} className="mb-3 rounded-xl border border-slate-200 p-4"><div className="mb-3 flex items-center justify-between"><strong className="text-sm">Question {position+1}</strong>{!readOnly && <button onClick={() => removeQuestion(q.index)} className="text-xs font-semibold text-red-600">Remove</button>}</div><Field label="Question text"><textarea disabled={readOnly} rows="3" value={q.body} onChange={e => updateQuestion(q.index,'body',e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm" /></Field><div className="mt-3 grid gap-3 sm:grid-cols-2"><Field label="Marks"><Input disabled={readOnly} type="number" min="1" max="100" value={q.marks} onChange={e => updateQuestion(q.index,'marks',e.target.value)} /></Field>{section === 'objective' && <Field label="Correct answer"><Select disabled={readOnly} value={q.answer} onChange={e => updateQuestion(q.index,'answer',e.target.value)}><option value="">Not set</option>{OPTION_KEYS.map(k => <option key={k}>{k}</option>)}</Select></Field>}</div>{section === 'objective' && <div className="mt-3 grid gap-3 sm:grid-cols-2">{OPTION_KEYS.map((k,i) => <Field key={k} label={'Option '+k}><Input disabled={readOnly} value={q['option'+k]} onChange={e => updateQuestion(q.index,'option'+k,e.target.value)} /></Field>)}</div>}</article>)}{paper.questions.filter(q => q.section === section).length === 0 && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No questions in this section yet.</p>}</div>)}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5"><p className="text-sm text-slate-500">{paper.questions.length} question(s) · {totalMarks} total marks</p>{!readOnly && <div className="flex flex-wrap gap-2"><button disabled={busy} onClick={saveDraft} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold">Save draft</button><button disabled={busy || !paper.questions.length} onClick={submitPaper} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white">{busy ? 'Saving…' : 'Submit to admin'}</button></div>}</div>
    </section>}
  </div></main>;
}
