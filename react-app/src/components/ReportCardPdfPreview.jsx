import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateReportCardsPdfBlob, resolveReportCardSettings } from '../utils/reportCardPdfPipeline.js';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { get, put } from '../../../js/api.js';
import { mergeDevelopmentAssessment } from '../utils/mergeDevelopmentAssessment.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const safePart = (value) => String(value || 'Report').normalize('NFKD')
  .replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'Report';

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

function Spinner() {
  return <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />;
}

export default function ReportCardPdfPreview({
  classId,
  studentId,
  studentName,
  className,
  year,
  term,
  density = 'comfortable',
  students = [],
  studentCount = 0,
  draftTemplate = null,
  sampleData = null,
  onClose,
  onPreviewRealStudent,
}) {
  const [blob, setBlob] = useState(null);
  const [pdf, setPdf] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [error, setError] = useState('');
  const [generationProgress, setGenerationProgress] = useState({ done: 0, total: 0 });
  const [generationElapsedMs, setGenerationElapsedMs] = useState(0);
  const [zoom, setZoom] = useState('fit');
  const [containerWidth, setContainerWidth] = useState(0);

  const pageAreaRef = useRef(null);
  const canvasRefs = useRef(new Map());
  const pageElementRefs = useRef(new Map());
  const renderTasksRef = useRef(new Map());
  const requestRef = useRef(0);
  const objectUrlRef = useRef(null);
  const reportSettingsRef = useRef(null);
  const pdfRef = useRef(null);
  const lastTapRef = useRef(0);
  const generationControllerRef = useRef(null);
  const loadedScopeRef = useRef(studentId ? 'student' : 'class');
  const loadedStudentIdRef = useRef(studentId || '');

  useEffect(() => {
    if (!loading) {
      setGenerationElapsedMs(0);
      return undefined;
    }
    const startedAt = Date.now();
    setGenerationElapsedMs(0);
    const interval = window.setInterval(() => setGenerationElapsedMs(Date.now() - startedAt), 250);
    return () => window.clearInterval(interval);
  }, [loading, studentId, classId, year, term]);

  const periodPart = String(term || 'Term').trim().replace(/\s+/g, '-');
  const yearPart = String(year || '').replace(/[\\/]/g, '-');
  const studentFileName = safePart(studentName || className) + '-' + periodPart + '-' + yearPart + '.pdf';
  const classFileName = safePart(className) + '-' + periodPart + '-' + yearPart + '.pdf';

  const orderedStudents = useMemo(() => [...(students || [])].sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || ''))), [students]);

  const pageNumbers = useMemo(() => {
    if (!pdf) return [];
    return [pageNumber - 1, pageNumber, pageNumber + 1]
      .filter((number) => number >= 1 && number <= pdf.numPages);
  }, [pdf, pageNumber]);

  const cancelRenderTasks = useCallback(() => {
    for (const task of renderTasksRef.current.values()) {
      try { task.cancel(); } catch { /* already completed */ }
    }
    renderTasksRef.current.clear();
  }, []);

  const releasePdf = useCallback(() => {
    cancelRenderTasks();
    if (pdfRef.current) {
      try { pdfRef.current.destroy(); } catch { /* already released */ }
      pdfRef.current = null;
    }
    setPdf(null);
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, [cancelRenderTasks]);

  const fetchReportBlob = useCallback(async (scope, targetStudentId, signal, onProgress) => {
    if(sampleData) {
      const { generatePdfBlob } = await import('../utils/reportPdfGenerator.jsx');
      return generatePdfBlob(draftTemplate,[sampleData],{signal,onProgress:(done,total)=>onProgress?.(done,total)});
    }
    const initialSettings=await get('/report-settings',{year,term});
    reportSettingsRef.current=initialSettings;
    // Current per-section selections are authoritative for previews and downloads.
    // A historical report-period snapshot must not override a newer template choice.
    const reportCardSettings=resolveReportCardSettings(initialSettings);
    const shouldVerify=Boolean(reportCardSettings?.show?.verificationQr);
    const verifyParams=shouldVerify?{verify:'1'}:{};
    const params = { year, term, offset: 0, limit: 50, ...verifyParams };
    let result;
    let records = [];
    if (scope === 'student') {
      result = await get('/reports/student/' + encodeURIComponent(targetStudentId) + '/data', { year, term, classId, ...verifyParams });
      records = result.students || [];
    } else {
      result = await get('/reports/class/' + encodeURIComponent(classId) + '/data', params);
      records = [...(result.students || [])];
      let offset = records.length;
      while (result.meta?.hasMore) {
        if (signal?.aborted) throw new DOMException('PDF generation cancelled.', 'AbortError');
        result = await get('/reports/class/' + encodeURIComponent(classId) + '/data', { year, term, offset, limit: 50, ...verifyParams });
        records.push(...(result.students || []));
        offset = records.length;
      }
    }
    if (signal?.aborted) throw new DOMException('PDF generation cancelled.', 'AbortError');
    if (!records.length) throw new Error('No report data is available for this selection.');
    const [settingsResponse, developmentResponse] = await Promise.allSettled([
      get('/report-settings', { year, term }),
      get('/reports/class/' + encodeURIComponent(classId) + '/development', { year, term }),
    ]);
    const reportSettings = settingsResponse.status === 'fulfilled' ? settingsResponse.value : initialSettings;
    const developmentResult = developmentResponse.status === 'fulfilled' ? developmentResponse.value : null;
    const developmentSettings = developmentResult?.settings || {};
    const developmentRows = new Map((developmentResult?.records || []).map(row => [String(row.studentId), row]));
    records = records.map(record => {
      const studentKey = String(record.student?.id || record.student?.studentId || record.studentId || '');
      const saved = developmentRows.get(studentKey);
      const levelKey = String(record.student?.level || result.meta?.class?.level || '');
      const levelSettings = reportSettings?.development?.[levelKey]?.settings || developmentSettings;
      return {
        ...record,
        reportSettings,
        period: reportSettings?.period || record.period,
        fees: reportSettings?.fees || record.fees,
        ...mergeDevelopmentAssessment(record, saved, levelSettings),
      };
    });
    const blob = await generateReportCardsPdfBlob(reportCardSettings, records, result.meta, {
      signal,
      onProgress: (done, total) => onProgress?.(done, total),
    });
    return blob;
  }, [classId, year, term, draftTemplate, sampleData]);

  const loadPdf = useCallback(async (scope = studentId ? 'student' : 'class') => {
    if ((!classId && !sampleData) || !year || !term || (scope === 'student' && !studentId && !sampleData)) return;
    const requestId = ++requestRef.current;
    generationControllerRef.current?.abort();
    const controller = new AbortController();
    generationControllerRef.current = controller;
    setLoading(true);
    setError('');
    setGenerationProgress({ done: 0, total: scope === 'student' ? 1 : (studentCount || students.length || 0) });
    setPageNumber(1);
    setZoom('fit');
    setBlob(null);
    releasePdf();

    try {
      const nextBlob = await fetchReportBlob(scope, studentId, controller.signal, (done, total) => setGenerationProgress({ done, total }));
      if (requestId !== requestRef.current) return;

      const url = URL.createObjectURL(nextBlob);
      objectUrlRef.current = url;
      setBlob(nextBlob);
      loadedScopeRef.current = scope;
      loadedStudentIdRef.current = scope === 'student' ? studentId : '';

      // Let PDF.js load through the one object URL. Avoid retaining a second
      // ArrayBuffer copy in React state alongside the original Blob.
      const loaded = await pdfjsLib.getDocument({ url }).promise;
      if (requestId !== requestRef.current) {
        await loaded.destroy();
        return;
      }
      pdfRef.current = loaded;
      setPdf(loaded);
    } catch (cause) {
      if (requestId === requestRef.current) {
        setError(cause?.message || 'Unable to load the report-card PDF.');
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [classId, studentId, year, term, releasePdf, fetchReportBlob, studentCount, students.length, sampleData]);

  useEffect(() => {
    loadPdf(studentId ? 'student' : 'class');
    return () => {
      requestRef.current += 1;
      generationControllerRef.current?.abort();
      cancelRenderTasks();
      if (pdfRef.current) {
        try { pdfRef.current.destroy(); } catch { /* already released */ }
        pdfRef.current = null;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [loadPdf, studentId, cancelRenderTasks]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehavior = previousOverscroll;
    };
  }, []);

  useEffect(() => {
    const element = pageAreaRef.current;
    if (!element) return undefined;
    const updateWidth = () => {
      const style = window.getComputedStyle(element);
      const horizontalPadding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      setContainerWidth(Math.max(0, element.clientWidth - horizontalPadding));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    window.addEventListener('orientationchange', updateWidth);
    return () => {
      observer.disconnect();
      window.removeEventListener('orientationchange', updateWidth);
    };
  }, []);

  useEffect(() => {
    if (!pdf || !containerWidth || !pageNumbers.length) return undefined;
    let cancelled = false;
    const active = new Set(pageNumbers);
    cancelRenderTasks();

    for (const [number, canvas] of canvasRefs.current.entries()) {
      if (!active.has(number)) {
        canvas.width = 0;
        canvas.height = 0;
        const element = pageElementRefs.current.get(number);
        if (element) element.style.minHeight = '0px';
      }
    }

    const renderOne = async (number) => {
      const canvas = canvasRefs.current.get(number);
      if (!canvas || cancelled) return;
      try {
        const page = await pdf.getPage(number);
        if (cancelled) {
          page.cleanup();
          return;
        }
        const baseViewport = page.getViewport({ scale: 1 });
        const zoomFactor = zoom === 'fit' ? 1 : Number(zoom);
        const cssWidth = containerWidth * zoomFactor;
        const cssScale = cssWidth / baseViewport.width;
        const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));
        const viewport = page.getViewport({ scale: cssScale * dpr });
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error('Your browser could not create a PDF preview canvas.');

        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.style.width = cssWidth + 'px';
        canvas.style.height = (viewport.height / dpr) + 'px';
        const task = page.render({
          canvasContext: context,
          viewport,
          background: '#ffffff',
        });
        renderTasksRef.current.set(number, task);
        await task.promise;
        renderTasksRef.current.delete(number);
        page.cleanup();
      } catch (cause) {
        if (cause?.name !== 'RenderingCancelledException' && !cancelled) {
          setError(cause?.message || 'Unable to render this PDF page.');
        }
      }
    };

    Promise.all(pageNumbers.map(renderOne));
    return () => {
      cancelled = true;
      cancelRenderTasks();
    };
  }, [pdf, pageNumber, zoom, containerWidth, pageNumbers, cancelRenderTasks]);

  useEffect(() => {
    if (!pageAreaRef.current || !pdf) return;
    const current = pageElementRefs.current.get(pageNumber);
    if (current) current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [pageNumber, pdf]);

  function handlePageScroll() {
    const area = pageAreaRef.current;
    if (!area) return;
    const areaRect = area.getBoundingClientRect();
    const center = areaRect.top + areaRect.height / 2;
    let closest = pageNumber;
    let distance = Number.POSITIVE_INFINITY;
    for (const [number, element] of pageElementRefs.current.entries()) {
      const rect = element.getBoundingClientRect();
      const candidate = Math.abs((rect.top + rect.height / 2) - center);
      if (candidate < distance) {
        distance = candidate;
        closest = number;
      }
    }
    if (closest !== pageNumber) setPageNumber(closest);
  }

  function handleDoubleTap() {
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      setZoom((current) => current === 'fit' ? 1.5 : 'fit');
    }
    lastTapRef.current = now;
  }

  async function download(scope) {
    const isStudent = scope === 'student';
    let targetStudentId = studentId;
    if (isStudent && !targetStudentId) {
      if (loadedScopeRef.current === 'class' && pdf && pdf.numPages !== orderedStudents.length) {
        setError('This class PDF contains continuation pages. Open the individual student preview to download a single student report.');
        return;
      }
      targetStudentId = orderedStudents?.[pageNumber - 1]?.id || '';
    }
    if (isStudent && !targetStudentId) {
      setError('Select a student page before downloading an individual report.');
      return;
    }

    setDownloading(scope);
    setError('');
    try {
      let file = null;
      if (isStudent && loadedScopeRef.current === 'student' && loadedStudentIdRef.current === targetStudentId) {
        file = blob;
      } else if (!isStudent && loadedScopeRef.current === 'class') {
        file = blob;
      } else {
        const controller = new AbortController();
        generationControllerRef.current = controller;
        file = await fetchReportBlob(isStudent ? 'student' : 'class', targetStudentId, controller.signal, (done, total) => setGenerationProgress({ done, total }));
      }
      if (!file) throw new Error('The PDF is not ready yet.');
      if (!sampleData) {
        const issueSettings=reportSettingsRef.current;
        if (!issueSettings?.period?.settingsSnapshot && issueSettings?.reportCardSettings) {
          await put('/report-settings/snapshot',{
            year,term,
            settingsVersion:issueSettings.reportCardSettings.version || 1,
            designId:'per-level',
            settingsSnapshot:issueSettings.reportCardSettings,
          });
        }
      }
      saveBlob(file, isStudent ? studentFileName : classFileName);
    } catch (cause) {
      setError(cause?.message || 'Unable to download the PDF.');
    } finally {
      setDownloading('');
    }
  }

  const currentStudentName = studentId
    ? (studentName || 'Student report')
    : (orderedStudents?.[pageNumber - 1]?.name || className || 'Class report');
  const totalPages = pdf?.numPages || 0;
  const pageCountLabel = pdf ? 'Page ' + pageNumber + ' / ' + pdf.numPages : 'Preparing pages…';
  const progressTotal = generationProgress.total || studentCount || students?.length || 0;
  const completedPercent = progressTotal > 0 ? (generationProgress.done / progressTotal) * 100 : 0;
  const elapsedEstimate = Math.min(92, (generationElapsedMs / 60000) * 92);
  const progressPercent = Math.min(99, Math.round(Math.max(completedPercent, elapsedEstimate)));
  const progressLabel = progressTotal && generationProgress.done > 0
    ? (generationProgress.done >= progressTotal ? 'Finalizing the PDF preview…' : 'Generating report cards · ' + generationProgress.done + ' of ' + progressTotal)
    : 'Preparing report cards and building the PDF…';

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950 text-white min-[769px]:bg-slate-950/80 min-[769px]:p-4" role="dialog" aria-modal="true" aria-label="Report card PDF preview">
      <section className="flex h-[100dvh] w-full flex-col overflow-hidden bg-slate-900 min-[769px]:h-[92vh] min-[769px]:w-[90vw] min-[769px]:max-w-[1500px] min-[769px]:rounded-2xl min-[769px]:border min-[769px]:border-slate-700 min-[769px]:shadow-2xl">
        <header className="sticky top-0 z-20 flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-700 bg-slate-900/95 px-3 pb-3 backdrop-blur sm:px-4"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8px)' }}>
          <button type="button" onClick={onClose} aria-label="Close PDF preview"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-600 px-3 text-lg font-semibold text-white hover:bg-slate-800">
            ×
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{currentStudentName}</p>
            <p className="text-xs text-slate-400 tabular-nums">{pageCountLabel}</p>
          </div>
          <span className="text-xs text-slate-300">{draftTemplate ? 'Design preview' : 'School report design'}</span>
          {onPreviewRealStudent && <button type="button" onClick={onPreviewRealStudent} className="min-h-11 rounded-lg border border-slate-600 px-3 text-xs font-semibold text-slate-100">Preview with a real student</button>}
          <button type="button" onClick={() => download(studentId ? 'student' : 'class')}
            disabled={loading || !!downloading || !blob}
            className="min-h-11 rounded-lg bg-blue-600 px-3 text-sm font-semibold text-white disabled:opacity-40">
            {downloading ? 'Saving…' : 'Download'}
          </button>
        </header>

        <div className="flex shrink-0 flex-wrap gap-2 border-b border-slate-700 bg-slate-800 px-3 py-2 sm:px-4">
          <button type="button" onClick={() => download('student')} disabled={loading || !!downloading || (!studentId && (!orderedStudents?.length || (pdf && totalPages !== orderedStudents.length)))}
            className="min-h-11 rounded-lg border border-blue-400/50 bg-blue-950 px-3 text-xs font-semibold text-blue-100 disabled:opacity-40">
            Download this student
          </button>
          <button type="button" onClick={() => download('class')} disabled={loading || !!downloading || !classId}
            className="min-h-11 rounded-lg border border-slate-600 px-3 text-xs font-semibold text-slate-100 disabled:opacity-40">
            Download whole class
          </button>
          <span className="self-center text-xs text-slate-400">{density} spacing · saved in Report-card Settings</span>
        </div>

        <main ref={pageAreaRef} onScroll={handlePageScroll} onTouchEnd={handleDoubleTap}
          className="min-h-0 flex-1 overflow-auto bg-slate-950 px-3 py-4 sm:px-5"
          style={{ touchAction: 'pan-x pan-y pinch-zoom', overscrollBehavior: 'contain' }}>
          {loading && (
            <div className="workspace-progress-status mx-auto flex min-h-64 w-full max-w-md flex-col items-center justify-center gap-5 rounded-2xl border border-slate-700 bg-slate-900 px-6 py-8 text-sm text-slate-200" role="status" aria-live="polite">
              <div className="flex items-center gap-3"><Spinner/><span className="font-semibold">Preparing your report sheets</span></div>
              <div className="w-full space-y-2">
                <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
                  <span>{progressLabel}</span>
                  {progressTotal > 0 && <strong className="tabular-nums text-white">{progressPercent}%</strong>}
                </div>
                <div className="workspace-progress-track workspace-progress-estimated h-2.5 w-full" style={{ backgroundColor: "#334155" }} role="progressbar" aria-label="Report generation progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progressTotal > 0 ? progressPercent : undefined}>
                  <div className={'workspace-progress-fill h-full ' + (progressTotal > 0 ? '' : 'workspace-progress-indeterminate')} style={{ width: progressTotal > 0 ? progressPercent + '%' : undefined }}/>
                </div>
                <p className="text-center text-xs text-slate-400">Please keep this window open while the PDF is being prepared.</p>
              </div>
            </div>
          )}
          {error && !loading && (
            <div className="mx-auto mt-8 max-w-lg rounded-xl border border-red-400/40 bg-red-950/50 p-4 text-sm text-red-100" role="alert">
              <p className="font-semibold">The PDF could not be loaded.</p>
              <p className="mt-2 break-words text-red-100/90">{error}</p>
              <button type="button" onClick={() => loadPdf(studentId ? 'student' : 'class')}
                className="mt-4 min-h-11 rounded-lg bg-red-700 px-4 font-semibold text-white">
                Retry
              </button>
            </div>
          )}
          {!loading && !error && !pdf && (
            <div className="flex min-h-56 items-center justify-center text-sm text-slate-400">Preparing PDF preview…</div>
          )}
          {pdf && pageNumbers.map((number) => (
            <div key={number} ref={(element) => {
              if (element) pageElementRefs.current.set(number, element);
              else pageElementRefs.current.delete(number);
            }} data-page-number={number} className="mx-auto mb-5 w-fit max-w-full rounded-sm bg-white shadow-2xl">
              <canvas ref={(element) => {
                if (element) canvasRefs.current.set(number, element);
                else {
                  const previousCanvas = canvasRefs.current.get(number);
                  if (previousCanvas) { previousCanvas.width = 0; previousCanvas.height = 0; }
                  canvasRefs.current.delete(number);
                }
              }} className="mx-auto block bg-white" aria-label={'Report PDF page ' + number} />
              <p className="py-1 text-center text-[11px] text-slate-500">{number} / {totalPages}</p>
            </div>
          ))}
        </main>

        <footer className="sticky bottom-0 z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-700 bg-slate-900/95 px-3 pt-2 backdrop-blur sm:px-4"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 8px)' }}>
          <div className="flex items-center gap-2">
            <button type="button" disabled={!pdf || pageNumber <= 1}
              onClick={() => setPageNumber((value) => Math.max(1, value - 1))}
              className="min-h-11 rounded-lg border border-slate-600 px-3 text-sm font-semibold disabled:opacity-40">Prev</button>
            <button type="button" disabled={!pdf || pageNumber >= totalPages}
              onClick={() => setPageNumber((value) => Math.min(totalPages, value + 1))}
              className="min-h-11 rounded-lg border border-slate-600 px-3 text-sm font-semibold disabled:opacity-40">Next</button>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              Page
              <input type="number" inputMode="numeric" min="1" max={totalPages || 1} value={pdf ? pageNumber : ''}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isInteger(value) && value >= 1 && value <= totalPages) setPageNumber(value);
                }}
                className="h-11 w-[68px] rounded-lg border border-slate-600 bg-slate-800 px-2 text-center text-sm text-white"
                aria-label="Page number" />
              <span className="tabular-nums">/ {totalPages || '—'}</span>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" disabled={!pdf} onClick={() => setZoom((current) => current === 1.5 ? 1.25 : 'fit')}
              aria-label="Zoom out"
              className="min-h-11 min-w-11 rounded-lg border border-slate-600 px-3 text-lg font-semibold text-slate-200 disabled:opacity-40">−</button>
            <button type="button" disabled={!pdf} onClick={() => setZoom((current) => current === 'fit' ? 1.25 : 1.5)}
              aria-label="Zoom in"
              className="min-h-11 min-w-11 rounded-lg border border-slate-600 px-3 text-lg font-semibold text-slate-200 disabled:opacity-40">+</button>
            <button type="button" disabled={!pdf} onClick={() => setZoom('fit')}
              className={'min-h-11 rounded-lg border px-3 text-xs font-semibold ' + (zoom === 'fit' ? 'border-blue-400 bg-blue-950 text-blue-100' : 'border-slate-600 text-slate-200')}>
              Fit
            </button>
            <button type="button" disabled={!pdf} onClick={() => setZoom(1.25)}
              className={'min-h-11 rounded-lg border px-3 text-xs font-semibold ' + (zoom === 1.25 ? 'border-blue-400 bg-blue-950 text-blue-100' : 'border-slate-600 text-slate-200')}>
              125%
            </button>
            <button type="button" disabled={!pdf} onClick={() => setZoom(1.5)}
              className={'min-h-11 rounded-lg border px-3 text-xs font-semibold ' + (zoom === 1.5 ? 'border-blue-400 bg-blue-950 text-blue-100' : 'border-slate-600 text-slate-200')}>
              150%
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
