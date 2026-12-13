import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiBlob, get, put, savedUser, token } from '../../../js/api.js';

const TERMS = ['First Term', 'Second Term', 'Third Term'];
const LEVELS = ['Nursery', 'Primary', 'JSS', 'SSS'];
const field = 'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100';
const panel = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value) { return '"' + String(value ?? '').replace(/"/g, '""') + '"'; }

export default function ReportsPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const isAdmin = user?.role === 'admin';
  const [settings, setSettings] = useState(null);
  const [classes, setClasses] = useState([]);
  const [year, setYear] = useState('');
  const [term, setTerm] = useState('First Term');
  const [classId, setClassId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [students, setStudents] = useState([]);
  const [reportSettings, setReportSettings] = useState(null);
  const [header, setHeader] = useState({ title: 'Student Report Card', motto: '', phone: '', email: '', showLogo: true });
  const [period, setPeriod] = useState({ termBegins: '', schoolCloses: '', nextTermBegins: '', notice: '' });
  const [development, setDevelopment] = useState(null);
  const [developmentRecords, setDevelopmentRecords] = useState({});
  const [cumulative, setCumulative] = useState(null);
  const [missingRows, setMissingRows] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    let live = true;
    Promise.all([get('/settings'), get('/classes')]).then(([s, c]) => {
      if (!live) return;
      setSettings(s); setYear(s.academicYear || ''); setTerm(s.currentTerm || 'First Term');
      setClasses(c.data || []);
    }).catch(e => setError(e.message || 'Unable to load report workspace.'))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [navigate, user]);

  const loadClassStudents = useCallback(async () => {
    if (!classId) { setStudents([]); setStudentId(''); setDevelopment(null); return; }
    try {
      const result = await get(`/reports/class/${classId}/students`, { year });
      setStudents(result.data || []);
      setStudentId(current => (result.data || []).some(s => s.id === current) ? current : '');
      const dev = await get(`/reports/class/${classId}/development`, { year, term });
      setDevelopment(dev);
      const saved = Object.fromEntries((dev.records || []).map(r => [r.studentId, r]));
      setDevelopmentRecords(Object.fromEntries((result.data || []).map(s => [s.id, {
        ratings: { affective: { ...(saved[s.id]?.ratings?.affective || {}) }, psychomotor: { ...(saved[s.id]?.ratings?.psychomotor || {}) } },
        teacherComment: saved[s.id]?.teacherComment || ''
      }])));
    } catch (e) { setError(e.message || 'Unable to load class report details.'); }
  }, [classId, year, term]);

  useEffect(() => { if (classId && year && term) loadClassStudents(); }, [classId, year, term, loadClassStudents]);

  const loadReportSettings = useCallback(async () => {
    if (!isAdmin || !year || !term) return;
    try {
      const data = await get('/report-settings', { year, term });
      setReportSettings(data); setHeader(data.header || header);
      setPeriod({ termBegins: data.period?.termBegins || '', schoolCloses: data.period?.schoolCloses || '', nextTermBegins: data.period?.nextTermBegins || '', notice: data.period?.notice || '' });
    } catch (e) { setError(e.message || 'Unable to load report-card settings.'); }
  }, [isAdmin, year, term]);

  useEffect(() => { loadReportSettings(); }, [loadReportSettings]);

  async function runTask(label, task) {
    setBusy(label); setError(''); setNotice('');
    try { await task(); }
    catch (e) { setError(e.message || 'The requested operation failed.'); }
    finally { setBusy(''); }
  }

  function reportTarget() {
    if (!classId) throw new Error('Select a class first.');
    return studentId ? `/reports/student/${studentId}/pdf` : `/reports/class/${classId}/pdf`;
  }

  async function preview() {
    await runTask('preview', async () => {
      const blob = await apiBlob(reportTarget(), { year, term, ...(studentId ? { classId } : {}) });
      const url = URL.createObjectURL(blob);
      setPreviewUrl(old => { if (old) URL.revokeObjectURL(old); return url; });
      setNotice('Report PDF is ready to preview.');
    });
  }

  async function downloadPdf() {
    await runTask('pdf', async () => {
      const blob = await apiBlob(reportTarget(), { year, term, ...(studentId ? { classId } : {}) });
      const name = (studentId ? students.find(s => s.id === studentId)?.name : classes.find(c => c.id === classId)?.name) || 'Report';
      saveBlob(blob, `${name} - ${term} ${year}.pdf`);
      setNotice('PDF download prepared.');
    });
  }

  async function downloadZip(all = false) {
    await runTask('zip', async () => {
      if (!all && !classId) throw new Error('Select a class first.');
      const path = all ? '/reports/school/zip' : `/reports/class/${classId}/zip`;
      const blob = await apiBlob(path, { year, term });
      saveBlob(blob, all ? `All report cards - ${term} ${year}.zip` : `${classes.find(c => c.id === classId)?.name || 'Class'} - ${term} ${year}.zip`);
      setNotice('Report-card ZIP prepared.');
    });
  }

  async function loadMissingReview() {
    await runTask('missing', async () => {
      if (!classId) throw new Error('Select a class first.');
      const params = { year, term, ...(studentId ? { classId } : {}) };
      const report = studentId
        ? await get(`/reports/student/${studentId}`, params)
        : await get(`/reports/class/${classId}`, params);
      const rows = (studentId ? [report] : report.students || [])
        .filter(row => Array.isArray(row.missing) && row.missing.length > 0);
      setMissingRows(rows);
      setNotice(rows.length
        ? `Found ${rows.length} student record(s) with missing subject results.`
        : 'No missing subject results were found for this selection.');
    });
  }

  async function loadCumulative() {
    await runTask('cumulative', async () => {
      if (!classId) throw new Error('Select a class first.');
      const data = await get(`/reports/class/${classId}/cumulative`, { year });
      setCumulative(data);
    });
  }

  function downloadCumulativeCsv() {
    if (!cumulative) return;
    const subjects = cumulative.subjects || [];
    const rows = [
      ['Admission No.', 'Student', ...subjects.flatMap(s => [s.subject + ' First Term', s.subject + ' Second Term', s.subject + ' Third Term', s.subject + ' Average']), 'Annual Total', 'Annual Average', 'Grade', 'Position', 'Status'],
      ...(cumulative.students || []).map(row => [
        row.student.admissionNo, row.student.name,
        ...row.subjects.flatMap(s => [s.terms['First Term'], s.terms['Second Term'], s.terms['Third Term'], s.average]),
        row.grandTotal, row.annualAverage, row.grade, row.position ? `${row.position}/${row.of}` : '', row.complete ? 'Complete' : `${row.missingCount} missing`
      ])
    ];
    saveBlob(new Blob([rows.map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `Cumulative broadsheet - ${cumulative.class.name} - ${year}.csv`);
  }

  async function saveDevelopment() {
    await runTask('development', async () => {
      if (!classId || !development) throw new Error('Select a class to configure development assessments.');
      const records = students.map(s => ({ studentId: s.id, ...(developmentRecords[s.id] || { ratings: { affective: {}, psychomotor: {} }, teacherComment: '' }) }));
      const result = await put(`/reports/class/${classId}/development`, { year, term, records });
      setNotice(`Development assessments saved for ${result.saved} students.`);
      await loadClassStudents();
    });
  }

  async function saveGeneralSettings() {
    await runTask('report-settings', async () => {
      await put('/report-settings/header', header);
      await put('/report-settings/period', { year, term, ...period, fees: {} });
      setNotice('Report-card header and term details saved.');
      await loadReportSettings();
    });
  }

  function updateRating(studentId, group, traitId, value) {
    setDevelopmentRecords(old => ({
      ...old,
      [studentId]: {
        ...(old[studentId] || { ratings: { affective: {}, psychomotor: {} }, teacherComment: '' }),
        ratings: {
          ...(old[studentId]?.ratings || {}),
          [group]: { ...(old[studentId]?.ratings?.[group] || {}), [traitId]: value === '' ? null : Number(value) }
        }
      }
    }));
  }

  if (!token() || !user) return null;
  const activeLevel = classes.find(c => c.id === classId)?.level;
  const devSettings = development?.settings || {};
  const ratingScale = [...(devSettings.ratingScale || [])].sort((a,b) => b.score-a.score);
  const traits = [
    ['affective', 'Affective / behavioural', devSettings.affectiveTraits || []],
    ['psychomotor', 'Psychomotor / practical', devSettings.psychomotorTraits || []]
  ];

  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">Academic records</p><h1 className="mt-1 text-3xl font-bold">Reports and report cards</h1><p className="mt-2 text-sm text-slate-500">Preview, print, download and prepare cumulative results.</p></div><div className="flex gap-2"><Link to="/results-review" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Results review</Link><Link to="/dashboard" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Dashboard</Link></div></header>
    {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}{notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <section className={panel}><h2 className="font-bold">Report selection</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm font-medium">Academic year<input className={field} value={year} onChange={e => setYear(e.target.value)} /></label>
      <label className="text-sm font-medium">Term<select className={field} value={term} onChange={e => setTerm(e.target.value)}>{TERMS.map(t => <option key={t}>{t}</option>)}</select></label>
      <label className="text-sm font-medium">Class<select className={field} value={classId} onChange={e => { setClassId(e.target.value); setCumulative(null); setMissingRows(null); setPreviewUrl(''); }}><option value="">Select class</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name} · {c.level}</option>)}</select></label>
      <label className="text-sm font-medium">Student (optional)<select className={field} value={studentId} onChange={e => { setStudentId(e.target.value); setMissingRows(null); setPreviewUrl(''); }}><option value="">Whole class</option>{students.map(s => <option key={s.id} value={s.id}>{s.name} · {s.admissionNo}</option>)}</select></label>
    </div>
    <div className="mt-4 flex flex-wrap gap-2">
      <button disabled={!classId || !!busy} onClick={preview} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy === 'preview' ? 'Preparing…' : 'Preview PDF'}</button>
      <button disabled={!classId || !!busy} onClick={downloadPdf} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Download PDF</button>
      <button disabled={!classId || !!busy} onClick={() => downloadZip(false)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Download class ZIP</button>
      {isAdmin && <button disabled={!!busy} onClick={() => downloadZip(true)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">ZIP all classes</button>}
      <button disabled={!classId || !!busy} onClick={loadCumulative} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Cumulative broadsheet</button>
      <button disabled={!classId || !!busy} onClick={loadMissingReview} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Check missing scores</button>
    </div>
    {previewUrl && <div className="mt-5 overflow-hidden rounded-xl border border-slate-200"><div className="flex justify-between bg-slate-50 px-4 py-2 text-sm"><strong>Report PDF preview</strong><div className="flex gap-3"><a className="font-semibold text-blue-700" href={previewUrl} target="_blank" rel="noreferrer">Open separately</a><button type="button" className="font-semibold text-blue-700" onClick={() => { const win = window.open(previewUrl, '_blank'); if (win) win.addEventListener('load', () => win.print(), { once: true }); }}>Print</button></div></div><iframe title="Report card PDF preview" src={previewUrl} className="h-[720px] w-full bg-white" /> </div>}
    </section>

    {cumulative && <section className={panel + ' mt-6'}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">Cumulative broadsheet · {cumulative.class.name}</h2><p className="mt-1 text-sm text-slate-500">{year} · {cumulative.summary.complete} complete of {cumulative.summary.students} students</p></div><button onClick={downloadCumulativeCsv} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">Download CSV</button></div><div className="mt-4 overflow-x-auto"><table className="min-w-full text-left text-xs"><thead className="bg-slate-50"><tr><th className="p-2">Student</th>{cumulative.subjects.map(s => <th key={s.id} className="p-2">{s.subject}<span className="block font-normal text-slate-500">T1 · T2 · T3 · Avg</span></th>)}<th className="p-2">Annual avg.</th><th className="p-2">Position</th><th className="p-2">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{cumulative.students.map(row => <tr key={row.student.id}><td className="whitespace-nowrap p-2 font-semibold">{row.student.name}<span className="block font-normal text-slate-500">{row.student.admissionNo}</span></td>{row.subjects.map(s => <td key={s.subjectId} className="whitespace-nowrap p-2">{['First Term','Second Term','Third Term'].map(t => s.terms[t] ?? '—').join(' / ')} / {s.average ?? '—'}</td>)}<td className="p-2">{row.annualAverage ?? '—'}</td><td className="p-2">{row.position ? `${row.position}/${row.of}` : '—'}</td><td className="p-2">{row.complete ? 'Complete' : `${row.missingCount} missing`}</td></tr>)}</tbody></table></div><p className="mt-3 text-xs text-slate-500">Unapproved or missing scores remain blank; they are not calculated as zero.</p></section>}

    {missingRows && <section className={panel + ' mt-6'}><div className="flex items-center justify-between gap-3"><h2 className="font-bold">Missing score review</h2><span className="text-sm text-slate-500">{missingRows.length} student(s)</span></div>{missingRows.length ? <div className="mt-3 overflow-x-auto"><table className="min-w-full text-left text-sm"><thead><tr className="border-b border-slate-200"><th className="p-2">Student</th><th className="p-2">Admission number</th><th className="p-2">Missing subjects</th></tr></thead><tbody>{missingRows.map(row => <tr key={row.student.id} className="border-b border-slate-100"><td className="p-2 font-medium">{row.student.name}</td><td className="p-2">{row.student.admissionNo || '—'}</td><td className="p-2">{row.missing.join(', ')}</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-slate-600">All available student records have complete subject results for this selection.</p>}<p className="mt-3 text-xs text-slate-500">Missing or unapproved scores are reported as missing, never treated as zero.</p></section>}

    {classId && development && <section className={panel + ' mt-6'}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold">Development assessment</h2><p className="mt-1 text-sm text-slate-500">{classes.find(c => c.id === classId)?.name} · {activeLevel} · {term} {year}</p></div><button disabled={!!busy} onClick={saveDevelopment} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy === 'development' ? 'Saving…' : 'Save development assessments'}</button></div>
      <p className="mt-3 text-xs text-slate-500">Use the school's configured rating scale. Leave a rating blank when the student was not assessed.</p>
      <div className="mt-4 space-y-3">{students.map(student => <details key={student.id} className="rounded-xl border border-slate-200 p-4"><summary className="cursor-pointer font-semibold">{student.name} <span className="font-normal text-slate-500">· {student.admissionNo}</span></summary><div className="mt-4 grid gap-5 md:grid-cols-2">{traits.map(([group,label,items]) => <div key={group}><h3 className="mb-2 text-sm font-bold">{label}</h3>{items.map(trait => <label key={trait.id} className="mb-2 block text-sm">{trait.label}<select className={field} value={developmentRecords[student.id]?.ratings?.[group]?.[trait.id] ?? ''} onChange={e => updateRating(student.id,group,trait.id,e.target.value)}><option value="">Not assessed</option>{ratingScale.map(r => <option key={r.score} value={r.score}>{r.label} ({r.score})</option>)}</select></label>)}</div>)}</div><label className="mt-4 block text-sm font-medium">Development comment<textarea className={field} rows="2" maxLength="500" value={developmentRecords[student.id]?.teacherComment || ''} onChange={e => setDevelopmentRecords(old => ({ ...old, [student.id]: { ...(old[student.id] || { ratings: { affective: {}, psychomotor: {} } }), teacherComment: e.target.value } }))} /></label></details>)}</div>
      {!students.length && <p className="mt-3 text-sm text-slate-500">No students are available for this class and period.</p>}
    </section>}

    {isAdmin && reportSettings && <section className={panel + ' mt-6'}><details><summary className="cursor-pointer font-bold">Report-card header and term settings</summary><p className="mt-2 text-sm text-slate-500">These settings are saved through the existing report-settings API. Per-level fees, signatures and layout controls are being migrated separately.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium">Report title<input className={field} value={header.title || ''} onChange={e => setHeader(h => ({ ...h, title: e.target.value }))} /></label><label className="text-sm font-medium">School motto<input className={field} value={header.motto || ''} onChange={e => setHeader(h => ({ ...h, motto: e.target.value }))} /></label><label className="text-sm font-medium">Phone<input className={field} value={header.phone || ''} onChange={e => setHeader(h => ({ ...h, phone: e.target.value }))} /></label><label className="text-sm font-medium">Email<input className={field} value={header.email || ''} onChange={e => setHeader(h => ({ ...h, email: e.target.value }))} /></label><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={!!header.showLogo} onChange={e => setHeader(h => ({ ...h, showLogo: e.target.checked }))} /> Show school logo</label></div><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[['termBegins','First day of term'],['schoolCloses','Closing date'],['nextTermBegins','Next term begins']].map(([key,label]) => <label key={key} className="text-sm font-medium">{label}<input type="date" className={field} value={period[key] || ''} onChange={e => setPeriod(p => ({ ...p, [key]: e.target.value }))} /></label>)}</div><label className="mt-3 block text-sm font-medium">Notice to parents<textarea className={field} rows="3" maxLength="600" value={period.notice || ''} onChange={e => setPeriod(p => ({ ...p, notice: e.target.value }))} /></label><button disabled={!!busy} onClick={saveGeneralSettings} className="mt-4 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy === 'report-settings' ? 'Saving…' : 'Save report settings'}</button></details></section>}

    {loading && <p className="mt-5 text-sm text-slate-500">Loading reports…</p>}
    <p className="mt-8 text-center text-xs text-slate-400">Nextech SMS · Report cards use the backend's approval and historical-session rules.</p>
  </div></main>;
}
