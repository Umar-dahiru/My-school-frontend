import { isSchoolAdmin } from '../roles.js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiBlob, get, savedUser, token } from '../../../js/api.js';
import ReportCardPreview from '../components/ReportCardPreview.jsx';
import { downloadA4Pdf } from '../utils/a4PdfExport.js';
import { downloadReportCardPdf } from '../utils/reportCardPdf.js';

const TERMS = ['First Term', 'Second Term', 'Third Term'];
const field = 'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100';
const panel = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value) { return '"' + String(value ?? '').replace(/"/g, '""') + '"'; }

function shortFilePart(value, maxLength = 24) {
  return String(value ?? '').normalize('NFKD').replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, maxLength) || 'Report';
}

function sessionCode(value) {
  const years = String(value ?? '').match(/\d{4}/g) || [];
  return years.length >= 2 ? `${years[0]}-${years[1].slice(-2)}` : shortFilePart(value, 12);
}

function termCode(value) {
  return `T${Math.max(1, TERMS.indexOf(value) + 1)}`;
}

export default function ReportsPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const isAdmin = isSchoolAdmin(user);
  const [settings, setSettings] = useState(null);
  const [classes, setClasses] = useState([]);
  const [year, setYear] = useState('');
  const [term, setTerm] = useState('First Term');
  const [classId, setClassId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [students, setStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [printData, setPrintData] = useState(null);
  const [autoPrint, setAutoPrint] = useState(false);
  const [printTitle, setPrintTitle] = useState('');
  const [cumulative, setCumulative] = useState(null);
  const [missingRows, setMissingRows] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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
    if (!classId) { setStudents([]); setStudentId(''); setStudentsLoading(false); return; }
    setStudents([]);
    setStudentsLoading(true);
    try {
      const result = await get(`/reports/class/${classId}/students`, { year, term });
      setStudents(result.data || []);
      setStudentId('');
    } catch (e) { setError(e.message || 'Unable to load class report details.'); }
    finally { setStudentsLoading(false); }
  }, [classId, year, term]);

  useEffect(() => { if (classId && year && term) loadClassStudents(); else setStudents([]); }, [classId, year, term, loadClassStudents]);

  async function runTask(label, task) {
    setBusy(label); setError(''); setNotice('');
    try { await task(); }
    catch (e) { setError(e.message || 'The requested operation failed.'); }
    finally { setBusy(''); }
  }

  function printPdf() {
    if (!printData) return;
    const previousTitle = document.title;
    const name = (studentId ? students.find(s => s.id === studentId)?.name : classes.find(c => c.id === classId)?.name) || 'Report';
    document.title = `${name} - ${term} ${year}`;
    window.addEventListener('afterprint', () => { document.title = previousTitle; }, { once: true });
    window.print();
  }

  async function downloadReportCardsPdf() {
    await runTask('pdf-export', async () => {
      const pages = Array.from(document.querySelectorAll('.report-card-sheet'));
      if (!pages.length) throw new Error('Preview the report cards before downloading the PDF.');
      const label = classes.find(c => c.id === classId)?.name || 'Class';
      const filename = `${sessionCode(year)}_${termCode(term)}_${shortFilePart(label, 18)}_Reports.pdf`;
      await downloadReportCardPdf({ elements: pages, filename });
      setNotice('Report-card PDF downloaded.');
    });
  }

  async function downloadCumulativePdf() {
    await runTask('broadsheet-pdf', async () => {
      const page = document.getElementById('cumulative-broadsheet-sheet');
      if (!page) throw new Error('Generate the cumulative broadsheet before downloading it.');
      await downloadA4Pdf({ elements: [page], orientation: 'landscape', filename: ('Cumulative Broadsheet - ' + (cumulative?.class?.name || 'Class') + ' - ' + year + '.pdf').replace(/[\\/:*?"<>|]/g, '-') });
      setNotice('Cumulative results-sheet PDF downloaded.');
    });
  }

  async function previewClassReport() {
    await runTask('preview', async () => {
      if (!classId) throw new Error('Select a class first.');
      const data = await get(`/reports/class/${classId}/print-data`, { year, term });
      setStudentId('');
      setPrintData(data);
      setNotice('Class report-card preview is ready.');
    });
  }

  async function downloadStudentReport(student) {
    await runTask(`download-${student.id}`, async () => {
      const data = await get(`/reports/student/${student.id}/print-data`, { year, term, classId });
      setStudentId(student.id);
      setPrintTitle(`${sessionCode(year)}_${termCode(term)}_${shortFilePart(student.admissionNo || student.id, 20)}`);
      setPrintData(data);
      setAutoPrint(true);
    });
  }

  useEffect(() => {
    if (!autoPrint || !printData) return undefined;
    const timer = window.setTimeout(async () => {
      try {
        const pages = Array.from(document.querySelectorAll('.report-card-sheet'));
        if (!pages.length) throw new Error('The report card is not ready for PDF export.');
        await downloadReportCardPdf({ elements: pages, filename: (printTitle || 'Student report card') + '.pdf' });
        setNotice('Student report-card PDF downloaded.');
      } catch (error) {
        setError(error.message || 'Unable to download the student report card.');
      } finally {
        setAutoPrint(false);
        setPrintData(null);
        setStudentId('');
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [autoPrint, printData, printTitle]);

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
      const params = { year, term };
      const report = await get(`/reports/class/${classId}`, params);
      const rows = (report.students || [])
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


  if (!token() || !user) return null;
  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">Academic records</p><h1 className="mt-1 text-3xl font-bold">Reports and report cards</h1><p className="mt-2 text-sm text-slate-500">Preview, print, download and prepare cumulative results.</p></div><div className="flex gap-2"><Link to="/results-review" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Results review</Link></div></header>
    {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}{notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <section className={panel}><h2 className="font-bold">Report selection</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm font-medium">Academic year<input className={field} value={year} onChange={e => { setYear(e.target.value); setPrintData(null); setCumulative(null); setMissingRows(null); }} /></label>
      <label className="text-sm font-medium">Term<select className={field} value={term} onChange={e => { setTerm(e.target.value); setPrintData(null); setCumulative(null); setMissingRows(null); }}>{TERMS.map(t => <option key={t}>{t}</option>)}</select></label>
      <label className="text-sm font-medium">Class<select className={field} value={classId} onChange={e => { setClassId(e.target.value); setStudentId(''); setPrintData(null); setCumulative(null); setMissingRows(null); }}><option value="">Select class</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name} · {c.level}</option>)}</select></label>

    </div>
    <div className="mt-4 flex flex-wrap gap-2">
      <button disabled={!classId || !!busy} onClick={previewClassReport} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Preview class report</button>
      <button disabled={!printData || !!busy} onClick={printPdf} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Print</button>
      <button disabled={!printData || !!busy} onClick={downloadReportCardsPdf} className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-800 disabled:opacity-50">Download report-card PDF</button>
      <button disabled={!classId || !!busy} onClick={() => downloadZip(false)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Download class ZIP</button>
      {isAdmin && <button disabled={!!busy} onClick={() => downloadZip(true)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">ZIP all classes</button>}
      <button disabled={!classId || !!busy} onClick={loadCumulative} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Cumulative broadsheet</button>
      <button disabled={!classId || !!busy} onClick={loadMissingReview} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Check missing scores</button>
    </div>
    </section>

    {classId && <section className={panel + ' mt-5'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-bold">{classes.find(c => c.id === classId)?.name || 'Selected class'} · Students</h2><p className="mt-1 text-sm text-slate-500">{students.length} student(s) · Select Download PDF beside a student to prepare an individual report.</p></div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">{term} · {year}</span>
      </div>
      {studentsLoading ? <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Loading students…</p> : students.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{students.map(student => <article key={student.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">{(student.name || '?').trim().charAt(0).toUpperCase()}</div>
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{student.name}</p><p className="truncate text-xs text-slate-500">{student.admissionNo || 'No admission number'}</p></div>
        <button type="button" disabled={!!busy} onClick={() => downloadStudentReport(student)} className="shrink-0 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Download PDF</button>
      </article>)}</div> : <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No students were found for this class and academic period.</p>}
    </section>}
    {printData && <section className="mt-5"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Report-card sheet preview</h2><p className="text-sm text-slate-500">Rendered in this browser using the school's saved report-card settings.</p></div><button onClick={printPdf} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white">Print / Save as PDF</button></div><ReportCardPreview data={printData}/></section>}

    {cumulative && <section className={panel + ' mt-6'}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">Cumulative broadsheet · {cumulative.class.name}</h2><p className="mt-1 text-sm text-slate-500">{year} · {cumulative.summary.complete} complete of {cumulative.summary.students} students</p></div><button onClick={downloadCumulativeCsv} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">Download CSV</button></div><div className="mt-4 overflow-x-auto"><div id="cumulative-broadsheet-sheet" className="bg-white p-3" style={{ width: "max-content", minWidth: "100%" }}><h3 className="mb-2 text-center text-sm font-bold">Cumulative Broadsheet · {cumulative.class.name} · {year}</h3><table className="min-w-full text-left text-xs"><thead className="bg-slate-50"><tr><th className="p-2">Student</th>{cumulative.subjects.map(s => <th key={s.id} className="p-2">{s.subject}<span className="block font-normal text-slate-500">T1 · T2 · T3 · Avg</span></th>)}<th className="p-2">Annual avg.</th><th className="p-2">Position</th><th className="p-2">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{cumulative.students.map(row => <tr key={row.student.id}><td className="whitespace-nowrap p-2 font-semibold">{row.student.name}<span className="block font-normal text-slate-500">{row.student.admissionNo}</span></td>{row.subjects.map(s => <td key={s.subjectId} className="whitespace-nowrap p-2">{['First Term','Second Term','Third Term'].map(t => s.terms[t] ?? '—').join(' / ')} / {s.average ?? '—'}</td>)}<td className="p-2">{row.annualAverage ?? '—'}</td><td className="p-2">{row.position ? `${row.position}/${row.of}` : '—'}</td><td className="p-2">{row.complete ? 'Complete' : `${row.missingCount} missing`}</td></tr>)}</tbody></table></div></div><p className="mt-3 text-xs text-slate-500">Unapproved or missing scores remain blank; they are not calculated as zero.</p><button onClick={downloadCumulativePdf} disabled={!!busy} className="mt-3 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Download results-sheet PDF</button></section>}

    {missingRows && <section className={panel + ' mt-6'}><div className="flex items-center justify-between gap-3"><h2 className="font-bold">Missing score review</h2><span className="text-sm text-slate-500">{missingRows.length} student(s)</span></div>{missingRows.length ? <div className="mt-3 overflow-x-auto"><table className="min-w-full text-left text-sm"><thead><tr className="border-b border-slate-200"><th className="p-2">Student</th><th className="p-2">Admission number</th><th className="p-2">Missing subjects</th></tr></thead><tbody>{missingRows.map(row => <tr key={row.student.id} className="border-b border-slate-100"><td className="p-2 font-medium">{row.student.name}</td><td className="p-2">{row.student.admissionNo || '—'}</td><td className="p-2">{row.missing.join(', ')}</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-slate-600">All available student records have complete subject results for this selection.</p>}<p className="mt-3 text-xs text-slate-500">Missing or unapproved scores are reported as missing, never treated as zero.</p></section>}

    {loading && <p className="mt-5 text-sm text-slate-500">Loading reports…</p>}
    <p className="mt-8 text-center text-xs text-slate-400">Nextech SMS · Report cards use the backend's approval and historical-session rules.</p>
  </div></main>;
}
