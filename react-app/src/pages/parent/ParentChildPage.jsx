import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ParentPageHeading, ParentPrimaryButton } from '../../components/parent/ParentUi.jsx';
import { parentApi } from '../../services/parentApi.js';
import { makePassportJpeg } from '../../components/StudentPhotoManager.jsx';
import { generateReportCardsPdfBlob } from '../../utils/reportCardPdfPipeline.js';
import { resolveReportCardSettings } from '../../utils/reportCardLevelGroups.js';

const TABS = ['Results', 'Attendance', 'Notices', 'Profile'];

function readSelection() {
  try {
    const value = JSON.parse(sessionStorage.getItem('nextech_parent_selected_child') || 'null');
    return value?.schoolId && value?.studentId ? value : null;
  } catch { return null; }
}

function friendlyError(error, fallback) {
  const message = String(error?.message || '');
  if (!message || /\b(?:HTTP|status|SQLSTATE|internal server|stack trace|unauthorized|forbidden)\b/i.test(message)) return fallback;
  return message;
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function formatDate(value) {
  if (!value) return 'Not provided';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not provided' : new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

export default function ParentChildPage() {
  const [selection, setSelection] = useState(readSelection);
  const [tab, setTab] = useState('Results');
  const [child, setChild] = useState(null);
  const [schoolInfo, setSchoolInfo] = useState(null);
  const [periods, setPeriods] = useState([]);
  const [attendance, setAttendance] = useState(null);
  const [notices, setNotices] = useState([]);
  const [selectedPeriod, setSelectedPeriod] = useState(null);
  const [result, setResult] = useState(null);
  const [photoData, setPhotoData] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tabError, setTabError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [resultLoading, setResultLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setTabError('');
    try {
      let activeSelection = selection;
      if (!activeSelection) {
        const links = await parentApi.getSchoolLinks();
        const approved = (links.data || []).filter(item => item.status === 'approved');
        for (const school of approved) {
          const result = await parentApi.getChildren(school.schoolId);
          const firstChild = (result.data || [])[0];
          if (firstChild) {
            activeSelection = { schoolId: school.schoolId, studentId: firstChild.id };
            break;
          }
        }
        if (!activeSelection) throw new Error('No approved child is linked yet. Link a child from your Parent Portal home page.');
        sessionStorage.setItem('nextech_parent_selected_child', JSON.stringify(activeSelection));
        setSelection(activeSelection);
      }
      const childResult = await parentApi.getChildren(activeSelection.schoolId);
      const found = (childResult.data || []).find(item => item.id === activeSelection.studentId);
      if (!found) throw new Error('This child is no longer available through your approved school link.');
      setChild(found);
      const [schoolResult, periodResult, attendanceResult, noticeResult, photoResult] = await Promise.allSettled([
        parentApi.getSchoolInfo(activeSelection.schoolId),
        parentApi.getStudentResultPeriods(activeSelection.schoolId, activeSelection.studentId),
        parentApi.getStudentAttendance(activeSelection.schoolId, activeSelection.studentId),
        parentApi.getStudentNotices(activeSelection.schoolId, activeSelection.studentId),
        found.hasPhoto ? parentApi.getStudentPhoto(activeSelection.schoolId, activeSelection.studentId) : Promise.resolve(null),
      ]);
      if (schoolResult.status === 'fulfilled') setSchoolInfo(schoolResult.value.data || null);
      else setTabError('Some school information could not be loaded.');
      if (periodResult.status === 'fulfilled') setPeriods(periodResult.value.data || []);
      else setTabError('Published results could not be loaded. Please retry.');
      if (attendanceResult.status === 'fulfilled') setAttendance(attendanceResult.value.data || null);
      else setTabError('Attendance could not be loaded. Please retry.');
      if (noticeResult.status === 'fulfilled') setNotices(noticeResult.value.data || []);
      else setTabError('School notices could not be loaded. Please retry.');
      if (photoResult.status === 'fulfilled') setPhotoData(photoResult.value?.dataUrl || '');
    } catch (loadError) {
      setError(friendlyError(loadError, 'We could not load this child’s information. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, [selection?.schoolId, selection?.studentId]);

  useEffect(() => { load(); }, [load]);

  async function openResult(period) {
    if (!selection || !period) return;
    setSelectedPeriod(period);
    setResult(null);
    setTabError('');
    setResultLoading(true);
    try {
      const response = await parentApi.getStudentResult(selection.schoolId, selection.studentId, period.classId, period.year, period.term);
      setResult(response.data || null);
    } catch (resultError) {
      setTabError(friendlyError(resultError, 'This result is not available yet. Please try again later.'));
    } finally {
      setResultLoading(false);
    }
  }

  async function downloadResult() {
    if (!result || downloadBusy) return;
    setDownloadBusy(true);
    setTabError('');
    try {
      const settings = resolveReportCardSettings({ reportCardSettings: result.reportCardSettings, period: result.student?.period });
      if (!settings) throw new Error('The school report template is not available yet.');
      const safeSettings = { ...settings, show: { ...(settings.show || {}), verificationQr: Boolean(result.qrAvailable) } };
      const blob = await generateReportCardsPdfBlob(safeSettings, [result.student], result.meta, {
        fetchStudentPhoto: studentId => parentApi.getStudentPhoto(selection.schoolId, studentId),
      });
      const name = String(result.student?.name || 'Student').replace(/[^a-z0-9-]+/gi, '-').slice(0, 40);
      saveBlob(blob, name + '-' + String(selectedPeriod?.term || 'Term').replace(/\s+/g, '-') + '-' + String(selectedPeriod?.year || '') + '.pdf');
    } catch (downloadError) {
      setTabError(friendlyError(downloadError, 'We could not create the result sheet. Please try again.'));
    } finally {
      setDownloadBusy(false);
    }
  }

  async function addPhoto(file) {
    if (!file || !selection || photoBusy || child?.hasPhoto) return;
    setPhotoBusy(true);
    setTabError('');
    try {
      const dataUrl = await makePassportJpeg(file);
      const response = await parentApi.uploadStudentPhoto(selection.schoolId, selection.studentId, dataUrl);
      setPhotoData(response.dataUrl || dataUrl);
      setChild(current => ({ ...current, hasPhoto: true }));
    } catch (photoError) {
      setTabError(friendlyError(photoError, 'We could not add this photo. Please try again.'));
    } finally {
      setPhotoBusy(false);
    }
  }

  if (loading) return <main className="mx-auto max-w-4xl px-4 py-8"><p className="rounded-xl border border-slate-200 bg-white p-5 text-base" aria-live="polite">Loading child information…</p></main>;
  if (error || !child) return <main className="mx-auto max-w-4xl px-4 py-8"><div className="rounded-xl border border-red-200 bg-white p-5" role="alert"><h1 className="text-xl font-bold text-slate-900">Child profile unavailable</h1><p className="mt-2 text-base text-slate-600">{error || 'We could not find this child.'}</p><button type="button" onClick={load} className="mt-4 min-h-11 rounded-xl bg-blue-700 px-5 font-semibold text-white">Try again</button><Link to="/parent/dashboard" className="ml-3 inline-flex min-h-11 items-center font-semibold text-blue-700">Back home</Link></div></main>;

  return <main className="mx-auto max-w-5xl px-4 py-7 sm:px-6">
    <Link to="/parent/dashboard" className="inline-flex min-h-11 items-center text-base font-semibold text-blue-700">← Back to home</Link>
    <div className="mt-3"><ParentPageHeading eyebrow={schoolInfo?.school?.schoolName || child.schoolName || 'Linked school'} title={child.name} description={child.className || 'Student profile'} /></div>
    <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 sm:grid-cols-4" role="tablist" aria-label="Child information">
      {TABS.map(item => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => { setTab(item); setTabError(''); }} className={'min-h-11 rounded-lg px-3 text-base font-semibold focus:outline-none focus:ring-4 focus:ring-blue-200 ' + (tab === item ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-700')}>{item}</button>)}
    </div>
    {tabError && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4" role="alert"><p className="text-base text-slate-800">{tabError}</p><button type="button" onClick={load} className="mt-3 min-h-11 rounded-lg border border-amber-400 px-4 font-semibold text-slate-800">Retry loading</button></div>}

    {tab === 'Results' && <section className="mt-5 space-y-4">
      <h2 className="text-lg font-bold text-slate-900">Published results</h2>
      {periods.length ? <div className="grid gap-3 sm:grid-cols-2">{periods.map(period => <article key={period.classId + period.year + period.term} className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="font-semibold text-slate-900">{period.term} · {period.year}</h3><p className="mt-1 text-base text-slate-600">{period.className}</p><button type="button" onClick={() => openResult(period)} className="mt-3 min-h-11 w-full rounded-lg border border-blue-700 px-4 font-semibold text-blue-700">View result</button></article>)}</div> : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-base text-slate-600">There are no published results for this child yet.</p>}
      {resultLoading && <p className="rounded-xl border border-slate-200 bg-white p-4 text-base" aria-live="polite">Loading this result…</p>}
      {result && <article className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-lg font-bold text-slate-900">{result.student?.academic?.term || selectedPeriod?.term} · {result.student?.academic?.session || selectedPeriod?.year}</h3><p className="mt-1 text-base text-slate-600">Average: {result.student?.summary?.studentAverage ?? 'Not available'} · Position: {result.student?.summary?.position ?? 'Not available'}</p></div><button type="button" disabled={downloadBusy} onClick={downloadResult} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:opacity-60">{downloadBusy ? 'Preparing PDF…' : 'Download result sheet'}</button></div>
        <div className="mt-4 space-y-2">{(result.student?.subjects || []).map(subject => <div key={subject.subjectId} className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-base sm:grid-cols-4"><p className="col-span-2 font-semibold text-slate-900 sm:col-span-1">{subject.subject}</p><p className="text-slate-700"><span className="font-semibold">Total: </span>{subject.total ?? '—'}</p><p className="text-slate-700"><span className="font-semibold">Grade: </span>{subject.grade ?? '—'}</p><p className="col-span-2 text-slate-700 sm:col-span-1"><span className="font-semibold">Remark: </span>{subject.remark ?? '—'}</p></div>)}</div>
        {result.qrAvailable && <p className="mt-3 text-sm text-slate-600">The downloaded result sheet includes the school’s QR verification link.</p>}
      </article>}
    </section>}

    {tab === 'Attendance' && <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Attendance</h2>
      {!attendance?.available ? <p className="mt-3 text-base text-slate-600">{attendance?.reason === 'not_in_plan' ? 'Attendance is not available on this school’s current plan.' : 'The school has not added the current term dates yet.'}</p> : <><p className="mt-2 text-base text-slate-600">{attendance.period?.term} · {attendance.period?.academicYear}</p><p className="mt-4 text-3xl font-bold text-slate-900">{attendance.attendanceRate === null ? '—' : attendance.attendanceRate + '%'}</p><p className="text-base text-slate-600">Attendance rate</p><dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Present',attendance.present],['Late',attendance.late],['Absent',attendance.absent],['Excused',attendance.excused]].map(([label,value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><dt className="text-base text-slate-600">{label}</dt><dd className="mt-1 text-xl font-bold text-slate-900">{value ?? 0}</dd></div>)}</dl></>}
    </section>}

    {tab === 'Notices' && <section className="mt-5 space-y-3"><h2 className="text-lg font-bold text-slate-900">Class notices</h2>{notices.length ? notices.map(item => <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-slate-900">{item.title}</h3><time className="text-sm text-slate-500">{formatDate(item.createdAt)}</time></div><p className="mt-2 whitespace-pre-wrap text-base leading-7 text-slate-700">{item.body}</p></article>) : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-base text-slate-600">There are no class notices for this child yet.</p>}</section>}

    {tab === 'Profile' && <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-bold text-slate-900">Student profile</h2><div className="mt-4 flex items-start gap-4"><div className="grid h-24 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-100 text-slate-500">{photoData ? <img src={photoData} alt={child.name + ' photo'} className="h-full w-full object-cover" /> : <span className="text-2xl font-semibold">{child.name.slice(0,1)}</span>}</div><div className="min-w-0 flex-1"><p className="text-lg font-semibold text-slate-900">{child.name}</p><p className="mt-1 text-base text-slate-600">{child.className} · {child.admissionNumber}</p>{child.hasPhoto ? <p className="mt-3 text-base text-slate-600">Contact the school to change this photo.</p> : child.canAddPhoto ? <label className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-blue-700 px-4 font-semibold text-white">{photoBusy ? 'Saving photo…' : 'Add student photo'}<input type="file" accept="image/*" className="sr-only" disabled={photoBusy} onChange={event => { addPhoto(event.target.files?.[0]); event.target.value = ''; }} /></label> : <p className="mt-3 text-base text-slate-600">Student photo uploads are not included in this school’s current plan.</p>}</div></div></section>}
  </main>;
}
