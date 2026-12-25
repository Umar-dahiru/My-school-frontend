import { isSchoolAdmin } from '../roles.js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get, put, savedUser, token } from '../../../js/api.js';
import ReportCardPdfPreview from '../components/ReportCardPdfPreview.jsx';
import { downloadA4Pdf } from '../utils/a4PdfExport.js';
import { mergeDevelopmentAssessment } from '../utils/mergeDevelopmentAssessment.js';

const TERMS = ['First Term', 'Second Term', 'Third Term'];
const field = 'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100';
const panel = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const BROADSHEET_THEMES = {
  classic: { ink: '#172033', muted: '#647082', border: '#cbd5e1', header: '#2f7a5f', headerText: '#ffffff', stripe: '#f8fafc', accent: '#2f7a5f' },
  modern: { ink: '#172033', muted: '#647082', border: '#cbd5e1', header: '#1d4ed8', headerText: '#ffffff', stripe: '#eff6ff', accent: '#1d4ed8' },
  minimal: { ink: '#1f2937', muted: '#64748b', border: '#d1d5db', header: '#f1f5f9', headerText: '#1f2937', stripe: '#fafafa', accent: '#64748b' },
  compact: { ink: '#172033', muted: '#647082', border: '#cbd5e1', header: '#334155', headerText: '#ffffff', stripe: '#f1f5f9', accent: '#334155' },
  ledger: { ink: '#172033', muted: '#475569', border: '#94a3b8', header: '#e2e8f0', headerText: '#172033', stripe: '#f8fafc', accent: '#475569' },
  heritage: { ink: '#172033', muted: '#647082', border: '#cbd5e1', header: '#172554', headerText: '#fef3c7', stripe: '#fffbeb', accent: '#b8860b' },
  nursery: { ink: '#312e81', muted: '#6366a1', border: '#c7d2fe', header: '#e0e7ff', headerText: '#312e81', stripe: '#f5f3ff', accent: '#818cf8' },
};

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
  const isAdmin = isSchoolAdmin(user);
  const [settings, setSettings] = useState(null);
  const [classes, setClasses] = useState([]);
  const [year, setYear] = useState('');
  const [term, setTerm] = useState('First Term');
  const [classId, setClassId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [students, setStudents] = useState([]);
  const [reportLayout, setReportLayout] = useState({ template: 'classic', density: 'comfortable' });
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [cumulative, setCumulative] = useState(null);
  const [cumulativeLayout, setCumulativeLayout] = useState({ template: 'classic', density: 'comfortable' });
  const [cumulativeReportSettings, setCumulativeReportSettings] = useState(null);
  const [missingRows, setMissingRows] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [taskProgress, setTaskProgress] = useState(null);
  const [taskElapsedMs, setTaskElapsedMs] = useState(0);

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
    if (!classId) { setStudents([]); setStudentId(''); setReportLayout({ template: 'classic', density: 'comfortable' }); setStudentsLoading(false); return; }
    setStudents([]);
    setStudentsLoading(true);
    try {
      const result = await get(`/reports/class/${classId}/students`, { year, term });
      setStudents(result.data || []);
      setReportLayout(result.layout || { template: 'classic', density: 'comfortable' });
      setStudentId('');
    } catch (e) { setError(e.message || 'Unable to load class report details.'); }
    finally { setStudentsLoading(false); }
  }, [classId, year, term]);

  useEffect(() => { if (classId && year && term) loadClassStudents(); else setStudents([]); }, [classId, year, term, loadClassStudents]);

  useEffect(() => {
    if (busy !== 'zip') {
      setTaskElapsedMs(0);
      return undefined;
    }
    const startedAt = Date.now();
    const interval = window.setInterval(() => setTaskElapsedMs(Date.now() - startedAt), 250);
    return () => window.clearInterval(interval);
  }, [busy]);

  async function runTask(label, task) {
    setBusy(label); setError(''); setNotice(''); setTaskProgress(null);
    try { await task(); }
    catch (e) { setError(e.message || 'The requested operation failed.'); }
    finally { setBusy(''); setTaskProgress(null); }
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
      setStudentId('');
      setPdfOpen(true);
      setNotice('Loading report data and generating the PDF in this browser.');
    });
  }

  async function downloadStudentReport(student) {
    await runTask(`preview-${student.id}`, async () => {
      setStudentId(student.id);
      setPdfOpen(true);
      setNotice(`Loading PDF for ${student.name}.`);
    });
  }

  async function downloadZip(all = false) {
    await runTask('zip', async () => {
      if (!all && !classId) throw new Error('Select a class first.');
      const targets = all ? classes.filter(item => item.status === 'active' || !item.status) : classes.filter(item => item.id === classId);
      if (!targets.length) throw new Error('No classes are available for this export.');
      let estimatedStudentTotal = targets.reduce((sum, target) => sum + Number(target.studentCount || target.student_count || 0), 0);
      let completedStudents = 0;
      setTaskProgress({ done: 0, total: estimatedStudentTotal, label: 'Loading report data…' });
      const [settingsResult, renderer, zipModule] = await Promise.all([
        get('/report-settings',{year,term}),
        import('../utils/reportCardPdfPipeline.js'),
        import('jszip'),
      ]);
      const JSZip = zipModule.default;
      const zip = new JSZip();
      // Current per-section choices are authoritative; the period snapshot is historical only.
      const issueSettings=renderer.resolveReportCardSettings(settingsResult);
      if(!settingsResult.period?.settingsSnapshot && issueSettings){
        await put('/report-settings/snapshot',{year,term,settingsVersion:issueSettings.version||1,designId:'per-level',settingsSnapshot:issueSettings});
      }
      if (!issueSettings) throw new Error('Report-card settings are not available. Open School / Grading Settings and save them first.');
      const verifyParams = issueSettings.show?.verificationQr === true ? { verify: '1' } : {};
      for (const target of targets) {
        const [developmentResult, reportDetails] = await Promise.all([
          get('/reports/class/' + encodeURIComponent(target.id) + '/development', { year, term }),
          get('/report-settings', { year, term }),
        ]);
        const developmentRows = new Map((developmentResult.records || []).map(row => [String(row.studentId), row]));
        let result = await get('/reports/class/' + encodeURIComponent(target.id) + '/data', { year, term, offset: 0, limit: 50, ...verifyParams });
        const reportStudents = [...(result.students || [])];
        estimatedStudentTotal = Math.max(estimatedStudentTotal, completedStudents + reportStudents.length);
        let completedInClass = 0;
        setTaskProgress({ done: completedStudents, total: estimatedStudentTotal, label: 'Preparing ' + (target.name || 'class') + ' report cards…' });
        let offset = reportStudents.length;
        while (result.meta?.hasMore) {
          result = await get('/reports/class/' + encodeURIComponent(target.id) + '/data', { year, term, offset, limit: 50, ...verifyParams });
          reportStudents.push(...(result.students || []));
          offset = reportStudents.length;
        }
        for (const student of reportStudents) {
          const studentKey=String(student.student?.id || student.studentId || '');
          const enriched={...student,meta:result.meta,reportSettings:reportDetails,period:reportDetails.period,fees:reportDetails.fees,
            ...mergeDevelopmentAssessment(student,developmentRows.get(studentKey),developmentResult.settings)};
          const blob = await renderer.generateReportCardsPdfBlob(issueSettings, [enriched], result.meta, {
            onProgress: (done, total) => setTaskProgress({
              done: completedStudents,
              total: estimatedStudentTotal,
              label: 'Rendering ' + (student.student?.name || 'student') + ' report…',
              percent: Math.min(89, estimatedStudentTotal > 0 ? Math.round((completedStudents / estimatedStudentTotal) * 90) : Math.round(Math.min(89, (taskElapsedMs / 60000) * 89))),
              studentProgress: total > 0 ? Math.round((done / total) * 100) : 0,
            }),
          });
          const safeName = String(student.student?.name || 'Student').replace(/[\\/:*?"<>|]+/g, '-');
          const safeAdmission = String(student.student?.admissionNo || '').replace(/[\\/:*?"<>|]+/g, '-');
          zip.file((all ? target.name + '/' : '') + safeName + (safeAdmission ? ' - ' + safeAdmission : '') + '.pdf', blob);
          completedInClass += 1;
          completedStudents += 1;
          setTaskProgress({
            done: completedStudents,
            total: estimatedStudentTotal,
            label: 'Preparing ' + (target.name || 'class') + ' · ' + completedInClass + ' of ' + reportStudents.length + ' students',
          });
          setNotice('Preparing report-card ZIP: ' + completedStudents + ' student reports…');
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      setTaskProgress({ done: completedStudents, total: estimatedStudentTotal || completedStudents, label: 'Compressing the ZIP archive…', percent: 90 });
      const archive = await zip.generateAsync(
        { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 4 } },
        metadata => setTaskProgress({
          done: completedStudents,
          total: estimatedStudentTotal || completedStudents,
          label: 'Compressing ZIP archive…',
          percent: 90 + Math.round(metadata.percent / 10),
        })
      );
      saveBlob(archive, all ? 'All report cards - ' + term + ' ' + year + '.zip' : (targets[0].name || 'Class') + ' - ' + term + ' ' + year + '.zip');
      setNotice('Report-card ZIP downloaded.');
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
      const [data, reportSettings] = await Promise.all([
        get(`/reports/class/${classId}/cumulative`, { year }),
        get('/report-settings', { year, term }),
      ]);
      const sectionLayout = reportSettings.layouts?.[data.class?.level] || {};
      setCumulativeLayout({
        template: sectionLayout.template || 'classic',
        density: sectionLayout.density || 'comfortable',
      });
      setCumulativeReportSettings(reportSettings);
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
  const broadsheetTheme = BROADSHEET_THEMES[cumulativeLayout.template] || BROADSHEET_THEMES.classic;
  const broadsheetDensity = cumulativeLayout.density === 'condensed' ? 'condensed' : cumulativeLayout.density === 'compact' ? 'compact' : 'comfortable';
  const broadsheetCellStyle = {
    border: `1px solid ${broadsheetTheme.border}`,
    padding: broadsheetDensity === 'condensed' ? '3px 4px' : broadsheetDensity === 'compact' ? '5px 6px' : '8px 9px',
    verticalAlign: 'top',
  };
  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">Academic records</p><h1 className="mt-1 text-3xl font-bold">Reports and report cards</h1><p className="mt-2 text-sm text-slate-500">Preview and download report cards and prepare cumulative results.</p></div><div className="flex gap-2"><Link to="/results-review" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Results review</Link></div></header>
    {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}{notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {taskProgress && <section className="workspace-progress-status mb-5 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm" role="status" aria-live="polite">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-slate-800">{taskProgress.label}</p><p className="text-xs font-semibold tabular-nums text-slate-600">{taskProgress.percent ?? Math.min(89, Math.max(taskProgress.total > 0 ? Math.round(taskProgress.done / taskProgress.total * 89) : 0, Math.round(Math.min(89, taskElapsedMs / 60000 * 89))))}%</p></div>
      <div className="workspace-progress-track h-2.5 w-full bg-slate-100" role="progressbar" aria-label="Report-card ZIP generation progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={taskProgress.percent ?? Math.min(89, Math.max(taskProgress.total > 0 ? Math.round(taskProgress.done / taskProgress.total * 89) : 0, Math.round(Math.min(89, taskElapsedMs / 60000 * 89)))}>
        <div className="workspace-progress-fill h-full" style={{ width: (taskProgress.percent ?? Math.min(89, Math.max(taskProgress.total > 0 ? Math.round(taskProgress.done / taskProgress.total * 89) : 0, Math.round(Math.min(89, taskElapsedMs / 60000 * 89))))) + '%' }}/>
      </div>
      <p className="mt-2 text-xs text-slate-500">Keep this page open until the download begins.</p>
    </section>}
    <section className={panel}><h2 className="font-bold">Report selection</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm font-medium">Academic year<input className={field} value={year} onChange={e => { setYear(e.target.value); setPdfOpen(false); setCumulative(null); setMissingRows(null); }} /></label>
      <label className="text-sm font-medium">Term<select className={field} value={term} onChange={e => { setTerm(e.target.value); setPdfOpen(false); setCumulative(null); setMissingRows(null); }}>{TERMS.map(t => <option key={t}>{t}</option>)}</select></label>
      <label className="text-sm font-medium">Class<select className={field} value={classId} onChange={e => { setClassId(e.target.value); setStudentId(''); setPdfOpen(false); setCumulative(null); setMissingRows(null); }}><option value="">Select class</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name} · {c.level}</option>)}</select></label>

    </div>
    <div className="mt-4 flex flex-wrap gap-2">
      <button disabled={!classId || !!busy} onClick={previewClassReport} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Preview class report</button>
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
        <button type="button" disabled={!!busy} onClick={() => downloadStudentReport(student)} className="min-h-11 shrink-0 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Preview PDF</button>
      </article>)}</div> : <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No students were found for this class and academic period.</p>}
    </section>}
    {pdfOpen && <ReportCardPdfPreview
      classId={classId}
      studentId={studentId}
      studentName={students.find(student => student.id === studentId)?.name}
      className={classes.find(item => item.id === classId)?.name}
      year={year}
      term={term}
      template={reportLayout.template}
      density={reportLayout.density}
      students={students}
      studentCount={students.length}
      onClose={() => setPdfOpen(false)}
    />}

    {cumulative && <section className={panel + ' mt-6'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-bold">Cumulative broadsheet · {cumulative.class.name}</h2><p className="mt-1 text-sm text-slate-500">{year} · {cumulative.summary.complete} complete of {cumulative.summary.students} students</p><p className="mt-1 text-xs text-slate-500">Using the {cumulativeLayout.template} template and {broadsheetDensity} spacing saved for {cumulative.class.level}.</p></div>
        <button onClick={downloadCumulativeCsv} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">Download CSV</button>
      </div>
      <div className="mt-4 overflow-x-auto">
        <div id="cumulative-broadsheet-sheet" data-report-template={cumulativeLayout.template} data-report-density={broadsheetDensity}
          className="bg-white p-4" style={{ width: "max-content", minWidth: "100%", color: broadsheetTheme.ink, fontFamily: 'Arial, sans-serif', borderTop: `4px solid ${broadsheetTheme.accent}` }}>
          <header className="mb-3 text-center" style={{ color: broadsheetTheme.ink }}>
            <h2 className="text-base font-bold">{cumulative.school?.schoolName || 'School'}</h2>
            {cumulative.school?.address && <p className="mt-1 text-xs" style={{ color: broadsheetTheme.muted }}>{cumulative.school.address}</p>}
            <h3 className="mt-2 text-sm font-bold">{cumulativeReportSettings?.header?.title || 'Cumulative Broadsheet'} · {cumulative.class.name} · {year}</h3>
            {cumulativeReportSettings?.header?.motto && <p className="mt-1 text-xs italic" style={{ color: broadsheetTheme.muted }}>{cumulativeReportSettings.header.motto}</p>}
            <p className="mt-1 text-xs" style={{ color: broadsheetTheme.muted }}>Annual results · First, Second and Third Term</p>
          </header>
          <table className="min-w-full text-left" style={{ borderCollapse: 'collapse', fontSize: broadsheetDensity === 'condensed' ? '8px' : broadsheetDensity === 'compact' ? '9px' : '10px' }}>
            <thead><tr style={{ background: broadsheetTheme.header, color: broadsheetTheme.headerText }}>
              <th style={broadsheetCellStyle}>Student</th>
              {cumulative.subjects.map(s => <th key={s.id} style={broadsheetCellStyle}>{s.name}<span className="block font-normal">T1 · T2 · T3 · Avg</span></th>)}
              <th style={broadsheetCellStyle}>Annual avg.</th><th style={broadsheetCellStyle}>Position</th><th style={broadsheetCellStyle}>Status</th>
            </tr></thead>
            <tbody>{cumulative.students.map((row, rowIndex) => <tr key={row.student.id} style={{ background: rowIndex % 2 === 0 ? '#ffffff' : broadsheetTheme.stripe }}>
              <td style={{ ...broadsheetCellStyle, fontWeight: 600, whiteSpace: 'nowrap' }}>{row.student.name}<span className="block font-normal" style={{ color: broadsheetTheme.muted }}>{row.student.admissionNo}</span></td>
              {row.subjects.map(s => <td key={s.subjectId} style={{ ...broadsheetCellStyle, whiteSpace: 'nowrap' }}>{['First Term','Second Term','Third Term'].map(t => s.terms[t] ?? '—').join(' / ')} / {s.average ?? '—'}</td>)}
              <td style={broadsheetCellStyle}>{row.annualAverage ?? '—'}</td><td style={broadsheetCellStyle}>{row.position ? `${row.position}/${row.of}` : '—'}</td><td style={broadsheetCellStyle}>{row.complete ? 'Complete' : `${row.missingCount} missing`}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">Unapproved or missing scores remain blank; they are not calculated as zero. The PDF remains A4 landscape and uses this section's saved template and density.</p>
      <button onClick={downloadCumulativePdf} disabled={!!busy} className="mt-3 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Download results-sheet PDF</button>
    </section>}

    {missingRows && <section className={panel + ' mt-6'}><div className="flex items-center justify-between gap-3"><h2 className="font-bold">Missing score review</h2><span className="text-sm text-slate-500">{missingRows.length} student(s)</span></div>{missingRows.length ? <div className="mt-3 overflow-x-auto"><table className="min-w-full text-left text-sm"><thead><tr className="border-b border-slate-200"><th className="p-2">Student</th><th className="p-2">Admission number</th><th className="p-2">Missing subjects</th></tr></thead><tbody>{missingRows.map(row => <tr key={row.student.id} className="border-b border-slate-100"><td className="p-2 font-medium">{row.student.name}</td><td className="p-2">{row.student.admissionNo || '—'}</td><td className="p-2">{row.missing.join(', ')}</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-slate-600">All available student records have complete subject results for this selection.</p>}<p className="mt-3 text-xs text-slate-500">Missing or unapproved scores are reported as missing, never treated as zero.</p></section>}

    {loading && <p className="mt-5 text-sm text-slate-500">Loading reports…</p>}
    <p className="mt-8 text-center text-xs text-slate-400">Nextech SMS · Report cards use the backend's approval and historical-session rules.</p>
  </div></main>;
}
