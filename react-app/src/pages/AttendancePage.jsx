import { isSchoolAdmin } from '../roles.js';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, put, post, patch, token, savedUser } from '../../../js/api.js';

const STATUSES = [
  { value: 'present', letter: 'P', label: 'Present', active: 'border-emerald-700 bg-emerald-50 text-emerald-800', idle: 'border-emerald-200 text-emerald-700 hover:bg-emerald-50' },
  { value: 'absent', letter: 'A', label: 'Absent', active: 'border-red-700 bg-red-50 text-red-800', idle: 'border-red-200 text-red-700 hover:bg-red-50' },
  { value: 'late', letter: 'L', label: 'Late', active: 'border-amber-600 bg-amber-50 text-amber-800', idle: 'border-amber-200 text-amber-700 hover:bg-amber-50' },
  { value: 'excused', letter: 'E', label: 'Excused', active: 'border-blue-700 bg-blue-50 text-blue-800', idle: 'border-blue-200 text-blue-700 hover:bg-blue-50' }
];
const LETTERS = { P: 'present', PRESENT: 'present', A: 'absent', ABSENT: 'absent', L: 'late', LATE: 'late', E: 'excused', EXCUSED: 'excused' };
const TERMS = ['First Term', 'Second Term', 'Third Term'];
const localToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
const monthStart = () => { const d = new Date(); d.setDate(1); return d.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }); };
const dateText = value => value ? new Date(String(value).slice(0, 10) + 'T00:00:00').toLocaleDateString() : '—';
function Field({ label, children }) { return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>; }
function Select(props) { return <select {...props} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />; }
function Input(props) { return <input {...props} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />; }

export default function AttendancePage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const admin = isSchoolAdmin(user);
  const [tab, setTab] = useState('take');
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState('');
  const [date, setDate] = useState(localToday());
  const [sheetRows, setSheetRows] = useState([]);
  const [marks, setMarks] = useState({});
  const [lock, setLock] = useState({ locked: false, permission: false });
  const [summaryRows, setSummaryRows] = useState([]);
  const [summaryDays, setSummaryDays] = useState(0);
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(localToday());
  const [requests, setRequests] = useState([]);
  const [termYear, setTermYear] = useState(() => { const now = new Date(); const y = now.getFullYear(); return now.getMonth() >= 7 ? y + '/' + (y + 1) : (y - 1) + '/' + y; });
  const [term, setTerm] = useState('First Term');
  const [termRows, setTermRows] = useState([]);
  const [termSheet, setTermSheet] = useState(null);
  const [totalDays, setTotalDays] = useState('');
  const [reasonDialog, setReasonDialog] = useState(false);
  const [reason, setReason] = useState('');
  const [decisionDialog, setDecisionDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!error && !notice) return undefined;
    const timeout = window.setTimeout(() => { setError(''); setNotice(''); }, 5000);
    return () => window.clearTimeout(timeout);
  }, [error, notice]);

  const loadClasses = useCallback(async () => {
    const result = await get('/attendance/classes');
    const list = result.data || [];
    setClasses(list);
    setClassId(current => current || list[0]?.id || '');
  }, []);

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    loadClasses().catch(e => setError(e.message || 'Unable to load attendance classes.'));
  }, [loadClasses, navigate, user]);

  const loadSheet = useCallback(async () => {
    if (!classId || !date) { setSheetRows([]); setMarks({}); return; }
    setLoading(true); setError('');
    try {
      const result = await get('/attendance/sheet', { classId, date });
      const rows = result.data || [];
      setSheetRows(rows);
      setMarks(Object.fromEntries(rows.filter(r => r.status).map(r => [r.studentId, r.status])));
      setLock({ locked: Boolean(result.locked), permission: Boolean(result.permission), editDays: result.editDays, request: result.request || null });
    } catch (e) { setError(e.message || 'Unable to load attendance sheet.'); setSheetRows([]); }
    finally { setLoading(false); }
  }, [classId, date]);

  useEffect(() => { if (tab === 'take' && classId && date) loadSheet(); }, [tab, classId, date, loadSheet]);

  async function saveDaily() {
    const records = Object.entries(marks).map(([studentId, status]) => ({ studentId, status }));
    if (!records.length) { setError('Mark at least one student before saving.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await put('/attendance/bulk', { classId, date, records });
      setNotice('Attendance saved for ' + result.saved + ' student(s).' + (sheetRows.length > result.saved ? ' ' + (sheetRows.length - result.saved) + ' student(s) were left unmarked.' : ''));
      await loadSheet();
    } catch (e) { setError(e.message || 'Unable to save attendance.'); }
    finally { setBusy(false); }
  }

  async function sendRequest(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await post('/attendance/requests', { classId, date, reason: reason.trim() });
      setReasonDialog(false); setReason(''); setNotice('Attendance edit request sent to the school administrator.'); await loadSheet();
    } catch (e) { setError(e.message || 'Unable to send the edit request.'); }
    finally { setBusy(false); }
  }

  async function loadSummary() {
    if (!classId) { setError('Select a class first.'); return; }
    if (from > to) { setError('The start date must be before the end date.'); return; }
    setLoading(true); setError('');
    try {
      const result = await get('/attendance/summary', { classId, from, to });
      setSummaryRows(result.data || []); setSummaryDays(result.days || 0);
    } catch (e) { setError(e.message || 'Unable to load attendance summary.'); }
    finally { setLoading(false); }
  }

  async function exportSummary() {
    const XLSX = await import('xlsx');
    const data = summaryRows.map((r, i) => ({ 'S/N': i + 1, 'Admission No': r.admissionNo, 'Student name': r.name, Present: r.present, Absent: r.absent, Late: r.late, Excused: r.excused, 'Rate %': r.rate ?? '' }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(data), 'Attendance summary');
    XLSX.writeFile(book, 'Nextech attendance summary.xlsx');
  }

  async function downloadDailyTemplate() {
    const XLSX = await import('xlsx');
    const rows = sheetRows.map((s, i) => [i + 1, s.admissionNo, s.name, ({ present: 'P', absent: 'A', late: 'L', excused: 'E' })[marks[s.studentId]] || '']);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['S/N', 'Admission No', 'Student name', 'Status (P/A/L/E)'], ...rows]), 'Attendance');
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Date', date], ['Class', classes.find(c => c.id === classId)?.name || ''], ['Instructions', 'Use P=Present, A=Absent, L=Late, E=Excused. Keep Admission No and headings unchanged.']]), 'Info');
    XLSX.writeFile(book, 'Attendance template.xlsx');
  }

  async function importDailyFile(file) {
    if (!file) return;
    setError('');
    try {
      const XLSX = await import('xlsx');
      const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheet = book.Sheets.Attendance || book.Sheets[book.SheetNames[0]];
      const records = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      const next = { ...marks };
      const problems = [];
      let filled = 0;
      records.forEach((row, i) => {
        const admissionKey = Object.keys(row).find(k => k.toLowerCase().replace(/[^a-z0-9]/g, '').startsWith('admissionno'));
        const statusKey = Object.keys(row).find(k => k.toLowerCase().replace(/[^a-z0-9]/g, '').startsWith('status'));
        const admission = String(admissionKey ? row[admissionKey] : '').trim();
        const letter = String(statusKey ? row[statusKey] : '').trim().toUpperCase();
        if (!admission || !letter) return;
        const student = sheetRows.find(s => s.admissionNo === admission);
        if (!student) { problems.push('Row ' + (i + 2) + ': ' + admission + ' is not in this class.'); return; }
        const status = LETTERS[letter];
        if (!status) { problems.push('Row ' + (i + 2) + ': ' + letter + ' is not P, A, L or E.'); return; }
        next[student.studentId] = status; filled += 1;
      });
      setMarks(next);
      setNotice(filled + ' attendance value(s) loaded from the spreadsheet. Review and save the sheet.');
      if (problems.length) setError(problems.join(' '));
    } catch (e) { setError(e.message || 'Unable to read the attendance spreadsheet.'); }
  }

  async function loadRequests() {
    setLoading(true); setError('');
    try { const result = await get('/attendance/requests'); setRequests(result.data || []); }
    catch (e) { setError(e.message || 'Unable to load edit requests.'); }
    finally { setLoading(false); }
  }
  async function decideRequest(e) {
    e.preventDefault(); if (!decisionDialog) return;
    setBusy(true); setError('');
    try {
      await patch('/attendance/requests/' + decisionDialog.id, { decision: decisionDialog.decision, note: decisionDialog.note || '', ...(decisionDialog.decision === 'approve' ? { hours: Number(decisionDialog.hours) } : {}) });
      setDecisionDialog(null); setNotice(decisionDialog.decision === 'approve' ? 'Attendance edit request approved.' : 'Attendance edit request rejected.');
      await loadRequests();
    } catch (e) { setError(e.message || 'Unable to decide this request.'); }
    finally { setBusy(false); }
  }

  function defaultYear() {
    const now = new Date(); const y = now.getFullYear();
    return now.getMonth() >= 7 ? y + '/' + (y + 1) : (y - 1) + '/' + y;
  }
  async function loadTerm() {
    if (!classId) { setError('Select a class first.'); return; }
    if (termYear.trim().length < 4) { setError('Enter a valid academic year.'); return; }
    setLoading(true); setError('');
    try {
      const result = await get('/term-attendance/sheet', { classId, year: termYear.trim(), term });
      setTermRows(result.data || []); setTermSheet(result.sheet || null); setTotalDays(result.sheet?.totalSchoolDays ? String(result.sheet.totalSchoolDays) : '');
    } catch (e) { setError(e.message || 'Unable to load term attendance.'); }
    finally { setLoading(false); }
  }
  function updateTerm(studentId, field, value) {
    setTermRows(rows => rows.map(r => r.studentId === studentId ? { ...r, [field]: Math.max(0, Number(value || 0)) } : r));
  }
  async function saveTerm() {
    const days = Number(totalDays);
    if (!Number.isInteger(days) || days < 1 || days > 366) { setError('Enter total school days between 1 and 366.'); return; }
    const records = termRows.map(r => ({ studentId: r.studentId, present: Number(r.present), absent: Number(r.absent), late: Number(r.late), excused: Number(r.excused) }));
    if (records.some(r => r.present + r.absent + r.late + r.excused !== days)) { setError('For every student, Present + Absent + Late + Excused must equal total school days.'); return; }
    setBusy(true); setError('');
    try {
      await put('/term-attendance/sheet', { classId, year: termYear.trim(), term, totalSchoolDays: days, records });
      setNotice('Term attendance draft saved.'); await loadTerm();
    } catch (e) { setError(e.message || 'Unable to save term attendance.'); }
    finally { setBusy(false); }
  }
  async function submitTerm() {
    setBusy(true); setError('');
    try { await post('/term-attendance/submit', { classId, year: termYear.trim(), term }); setNotice('Term attendance submitted for approval.'); await loadTerm(); }
    catch (e) { setError(e.message || 'Unable to submit term attendance.'); }
    finally { setBusy(false); }
  }
  async function reviewTerm(decision) {
    setBusy(true); setError('');
    try { await patch('/term-attendance/review', { classId, year: termYear.trim(), term, decision, note: '' }); setNotice(decision === 'approve' ? 'Term attendance approved.' : 'Term attendance reopened for editing.'); await loadTerm(); }
    catch (e) { setError(e.message || 'Unable to update term attendance status.'); }
    finally { setBusy(false); }
  }

  useEffect(() => { if (tab === 'requests') loadRequests(); }, [tab]);

  if (!token() || !user) return null;
  const activeClass = classes.find(c => c.id === classId);
  const termLocked = ['submitted', 'approved'].includes(termSheet?.status);
  const requestStatus = lock.request?.status;

  return <main className="min-h-screen w-full min-w-0 max-w-full overflow-x-clip bg-slate-50 px-3 py-5 text-slate-900 sm:px-6 sm:py-7 lg:px-8"><div className="mx-auto w-full min-w-0 max-w-7xl">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">School management</p><h1 className="mt-1 text-3xl font-bold">Attendance</h1><p className="mt-2 text-sm text-slate-500">Daily registers, attendance summaries and term attendance review.</p></div></header>
    {(error || notice) && <div className="pointer-events-none fixed left-1/2 top-[4.25rem] z-[80] w-[calc(100vw-1.5rem)] max-w-lg -translate-x-1/2 sm:top-5 sm:w-[calc(100vw-2rem)]">
      <div role={error ? 'alert' : 'status'} aria-live={error ? 'assertive' : 'polite'} className={'pointer-events-auto flex min-w-0 items-start gap-3 rounded-2xl border px-4 py-3.5 shadow-xl shadow-slate-900/15 backdrop-blur ' + (error ? 'border-red-200 bg-white/95 text-red-800' : 'border-emerald-200 bg-white/95 text-emerald-800')}>
        <span className={'mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ' + (error ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600')}>{error ? <AlertCircle size={20}/> : <CheckCircle2 size={20}/>}</span>
        <p className="min-w-0 flex-1 break-words pt-1 text-sm font-medium leading-5">{error || notice}</p>
        <button type="button" aria-label="Dismiss notification" onClick={() => { setError(''); setNotice(''); }} className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"><X size={18}/></button>
      </div>
    </div>}
    <div className="mb-5 flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">{[['take','Take attendance'],['summary','Summary'],['term','Term summary'],['requests',admin ? 'Edit requests' : 'My edit requests']].map(([key,label]) => <button key={key} onClick={() => setTab(key)} className={tab === key ? 'rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white' : 'rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100'}>{label}</button>)}</div>
    {tab !== 'requests' && <section className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2"><Field label="Class"><Select value={classId} onChange={e => setClassId(e.target.value)}><option value="">Select class</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name} · {c.level}</option>)}</Select></Field>{tab === 'take' ? <Field label="Attendance date"><Input type="date" max={localToday()} value={date} onChange={e => setDate(e.target.value)} /></Field> : tab === 'summary' ? <div className="grid grid-cols-2 gap-3"><Field label="From"><Input type="date" value={from} max={to || localToday()} onChange={e => setFrom(e.target.value)} /></Field><Field label="To"><Input type="date" value={to} max={localToday()} onChange={e => setTo(e.target.value)} /></Field></div> : <div className="grid grid-cols-2 gap-3"><Field label="Academic year"><Input value={termYear} onChange={e => setTermYear(e.target.value)} placeholder={defaultYear()} /></Field><Field label="Term"><Select value={term} onChange={e => setTerm(e.target.value)}>{TERMS.map(x => <option key={x}>{x}</option>)}</Select></Field><button onClick={loadTerm} className="col-span-2 w-fit rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Load term sheet</button></div>}</section>}

    {tab === 'take' && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold">{activeClass?.name || 'Daily register'}</h2><p className="mt-1 text-xs text-slate-500">{dateText(date)} · {sheetRows.length} active students</p></div><div className="flex flex-wrap gap-2"><button disabled={!sheetRows.length || lock.locked} onClick={() => setMarks(Object.fromEntries(sheetRows.map(s => [s.studentId, 'present'])))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-40">Mark all present</button><button disabled={!sheetRows.length || lock.locked} onClick={downloadDailyTemplate} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-40">Download Excel</button><label className="cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Upload Excel<input type="file" accept=".xlsx,.xls,.csv" className="hidden" disabled={!sheetRows.length || lock.locked} onChange={e => { importDailyFile(e.target.files?.[0]); e.target.value = ''; }} /></label></div></div>
      {lock.permission && <p className="border-b border-emerald-200 bg-emerald-50 px-5 py-3 text-sm text-emerald-800">Administrator permission granted. You can edit this date until {dateText(lock.request?.expiresAt)}.</p>}
      {lock.locked && <div className="border-b border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900"><strong>This date is locked.</strong> Teachers may edit today and the previous {lock.editDays ?? 3} day(s). Older dates require administrator approval. {requestStatus === 'pending' ? <p className="mt-1">Your request is pending administrator review.</p> : requestStatus === 'rejected' ? <p className="mt-1">Your last request was rejected. {lock.request?.decisionNote || ''}</p> : requestStatus === 'approved' ? <p className="mt-1">Your earlier permission has expired.</p> : null}{!admin && requestStatus !== 'pending' && <button onClick={() => setReasonDialog(true)} className="mt-3 rounded-lg bg-amber-900 px-3 py-2 text-xs font-semibold text-white">{requestStatus === 'rejected' ? 'Request again' : 'Request permission to edit'}</button>}</div>}
      {loading ? <p className="p-8 text-sm text-slate-500">Loading attendance sheet…</p> : !classId ? <p className="p-8 text-sm text-slate-500">Choose a class to begin.</p> : !sheetRows.length ? <p className="p-8 text-sm text-slate-500">This class has no active students.</p> : <div className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Attendance status</th></tr></thead><tbody className="divide-y divide-slate-100">{sheetRows.map((s,i) => <tr key={s.studentId}><td className="px-4 py-3"><span className="mr-2 text-xs text-slate-400">{i+1}.</span><strong>{s.name}</strong><p className="ml-6 text-xs text-slate-500">{s.admissionNo}</p></td><td className="px-4 py-3"><div className="flex min-w-0 flex-wrap gap-2">{STATUSES.map(st => <label key={st.value} className={'cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ' + (marks[s.studentId] === st.value ? st.active : st.idle) + (lock.locked ? ' cursor-not-allowed opacity-50' : '')}><input type="radio" className="sr-only" name={'attendance-' + s.studentId} value={st.value} checked={marks[s.studentId] === st.value} disabled={lock.locked} onChange={() => setMarks(m => ({ ...m, [s.studentId]: st.value }))} />{st.letter} · {st.label}</label>)}</div></td></tr>)}</tbody></table></div>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4"><p className="text-xs text-slate-500">{Object.keys(marks).length} of {sheetRows.length} students marked</p><button onClick={saveDaily} disabled={busy || loading || !sheetRows.length || lock.locked} className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save attendance'}</button></div>
    </section>}

    {tab === 'summary' && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold">Attendance summary</h2><p className="mt-1 text-xs text-slate-500">{summaryDays} day(s) with attendance records · Present and late count as attended; excused days are excluded from the rate.</p></div><div className="flex gap-2"><button onClick={loadSummary} disabled={loading || !classId} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Show summary</button><button onClick={exportSummary} disabled={!summaryRows.length} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-40">Export Excel</button></div></div>{loading ? <p className="p-8 text-sm text-slate-500">Loading summary…</p> : <div className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Student','Present','Absent','Late','Excused','Attendance rate'].map(x => <th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{summaryRows.map(r => <tr key={r.studentId}><td className="px-4 py-3 font-semibold">{r.name}<p className="text-xs font-normal text-slate-500">{r.admissionNo}</p></td><td className="px-4 py-3">{r.present}</td><td className="px-4 py-3">{r.absent}</td><td className="px-4 py-3">{r.late}</td><td className="px-4 py-3">{r.excused}</td><td className="px-4 py-3 font-semibold">{r.rate == null ? '—' : r.rate + '%'}</td></tr>)}</tbody></table>{!summaryRows.length && <p className="p-8 text-center text-sm text-slate-500">Choose a class and date range, then show the summary.</p>}</div>}</section>}

    {tab === 'term' && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold">Term attendance register</h2><p className="mt-1 text-xs text-slate-500">Every student's Present + Absent + Late + Excused totals must equal total school days.</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{termSheet?.status || 'Not saved'}</span></div>{termRows.length > 0 && <><div className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-5 py-4"><Field label="Total school days"><Input type="number" min="1" max="366" disabled={termLocked} value={totalDays} onChange={e => setTotalDays(e.target.value)} /></Field><p className="text-xs text-slate-500">Use Load term sheet above after choosing class, year and term.</p></div><div className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Student','Present','Absent','Late','Excused','Total'].map(x => <th key={x} className="px-3 py-3">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{termRows.map(r => <tr key={r.studentId}><td className="px-3 py-3 font-semibold">{r.name}<p className="text-xs font-normal text-slate-500">{r.admissionNo}</p></td>{['present','absent','late','excused'].map(f => <td key={f} className="px-3 py-3"><input type="number" min="0" max="366" disabled={termLocked} value={r[f]} onChange={e => updateTerm(r.studentId,f,e.target.value)} className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm disabled:bg-slate-100" /></td>)}<td className="px-3 py-3 font-semibold">{Number(r.present)+Number(r.absent)+Number(r.late)+Number(r.excused)}</td></tr>)}</tbody></table></div><div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-4">{termLocked ? admin && <button disabled={busy} onClick={() => reviewTerm('reopen')} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Reopen for editing</button> : <button disabled={busy} onClick={saveTerm} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Save draft</button>}{termSheet?.status === 'draft' && <button disabled={busy} onClick={submitTerm} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Submit for approval</button>}{admin && termSheet?.status === 'submitted' && <button disabled={busy} onClick={() => reviewTerm('approve')} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">Approve sheet</button>}</div></>}{!termRows.length && <p className="p-8 text-center text-sm text-slate-500">Choose a class, academic year and term, then load the sheet.</p>}</section>}

    {tab === 'requests' && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold">{admin ? 'Attendance edit requests' : 'My attendance edit requests'}</h2><p className="mt-1 text-xs text-slate-500">{admin ? 'Review requests from teachers. Approval grants temporary access to edit the selected date.' : 'Track requests you submitted for locked attendance dates.'}</p></div>{loading ? <p className="p-8 text-sm text-slate-500">Loading requests…</p> : <div className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Date','Class',...(admin ? ['Teacher'] : []),'Reason','Status',...(admin ? ['Decision'] : [])].map(x => <th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{requests.map(r => <tr key={r.id}><td className="px-4 py-3">{dateText(r.date)}</td><td className="px-4 py-3">{r.className}</td>{admin && <td className="px-4 py-3">{r.requestedByName}</td>}<td className="max-w-xs px-4 py-3">{r.reason}</td><td className="px-4 py-3"><span className={r.status === 'approved' ? 'rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700' : r.status === 'rejected' ? 'rounded-full bg-red-50 px-2 py-1 text-xs text-red-700' : 'rounded-full bg-amber-50 px-2 py-1 text-xs text-amber-800'}>{r.status}</span>{r.decisionNote && <p className="mt-1 text-xs text-slate-500">{r.decisionNote}</p>}</td>{admin && <td className="px-4 py-3">{r.status === 'pending' ? <div className="flex gap-2"><button onClick={() => setDecisionDialog({ id: r.id, decision: 'approve', hours: 24, note: '' })} className="font-semibold text-emerald-700">Approve</button><button onClick={() => setDecisionDialog({ id: r.id, decision: 'reject', hours: 24, note: '' })} className="font-semibold text-red-600">Reject</button></div> : r.decidedByName || '—'}</td>}</tr>)}</tbody></table>{!requests.length && <p className="p-8 text-center text-sm text-slate-500">No attendance edit requests.</p>}</div>}</section>}
  </div>
  {reasonDialog && <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4"><form onSubmit={sendRequest} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"><h2 className="text-xl font-bold">Request permission to edit</h2><p className="mt-2 text-sm text-slate-500">{activeClass?.name} · {dateText(date)}</p><Field label="Why does this date need to be changed?"><textarea required minLength="5" maxLength="500" rows="4" value={reason} onChange={e => setReason(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm" /></Field><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setReasonDialog(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Cancel</button><button disabled={busy} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Send request</button></div></form></div>}
  {decisionDialog && <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4"><form onSubmit={decideRequest} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"><h2 className="text-xl font-bold">{decisionDialog.decision === 'approve' ? 'Approve edit request' : 'Reject edit request'}</h2>{decisionDialog.decision === 'approve' && <Field label="Permission duration"><Select value={decisionDialog.hours} onChange={e => setDecisionDialog(d => ({ ...d, hours: Number(e.target.value) }))}><option value="24">24 hours</option><option value="48">2 days</option><option value="72">3 days</option><option value="168">1 week</option></Select></Field>}<Field label="Note (optional)"><textarea rows="3" maxLength="300" value={decisionDialog.note} onChange={e => setDecisionDialog(d => ({ ...d, note: e.target.value }))} className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm" /></Field><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setDecisionDialog(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Cancel</button><button disabled={busy} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">{busy ? 'Saving…' : decisionDialog.decision === 'approve' ? 'Approve' : 'Reject'}</button></div></form></div>}
  </main>;
}
