import { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { apiBlob } from '../../../js/api.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const safePart = value => String(value || 'Report').normalize('NFKD')
  .replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'Report';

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

const TEMPLATE_LABELS = {
  classic: 'Classic', modern: 'Modern', minimal: 'Minimal', compact: 'Compact',
  ledger: 'Ruled Ledger', heritage: 'Navy & Gold', nursery: 'Early Years',
};

export default function ReportCardPdfPreview({ classId, studentId, studentName, className, year, term, template = 'classic', density = 'comfortable' }) {
  const [blob, setBlob] = useState(null);
  const [pdf, setPdf] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const renderTaskRef = useRef(null);
  const objectUrlRef = useRef(null);
  const requestRef = useRef(0);

  const filename = useCallback((isStudent) => {
    const session = String(year || '').replace('/', '-');
    const period = String(term || '').toLowerCase().replace(/\s+/g, '-');
    return isStudent
      ? `${safePart(studentName || 'Student')}-${period}-${session}.pdf`
      : `${safePart(className || 'Class')}-${period}-${session}.pdf`;
  }, [className, studentName, term, year]);

  const loadPdf = useCallback(async (scope = studentId ? 'student' : 'class') => {
    if (!classId || !year || !term || (scope === 'student' && !studentId)) return;
    const requestId = ++requestRef.current;
    setLoading(true);
    setError('');
    setPdf(null);
    setBlob(null);
    setPageNumber(1);
    if (renderTaskRef.current) renderTaskRef.current.cancel();
    try {
      const path = scope === 'student'
        ? `/reports/student/${studentId}/pdf`
        : `/reports/class/${classId}/pdf`;
      const params = { year, term, ...(scope === 'student' ? { classId } : {}) };
      const nextBlob = await apiBlob(path, params);
      if (requestId !== requestRef.current) return;
      const url = URL.createObjectURL(nextBlob);
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = url;
      setBlob(nextBlob);
      const bytes = await nextBlob.arrayBuffer();
      const loaded = await pdfjsLib.getDocument({ data: bytes }).promise;
      if (requestId !== requestRef.current) { await loaded.destroy(); return; }
      setPdf(loaded);
    } catch (cause) {
      if (requestId === requestRef.current) setError(cause?.message || 'Unable to load the report-card PDF.');
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [classId, studentId, year, term, template]);

  useEffect(() => {
    loadPdf(studentId ? 'student' : 'class');
    return () => {
      requestRef.current += 1;
      if (renderTaskRef.current) renderTaskRef.current.cancel();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, [loadPdf, studentId]);

  useEffect(() => () => { if (pdf) pdf.destroy(); }, [pdf]);

  const renderPage = useCallback(async () => {
    if (!pdf || !canvasRef.current || !containerRef.current) return;
    const canvas = canvasRef.current;
    const containerStyle = window.getComputedStyle(containerRef.current);
    const containerWidth = containerRef.current.clientWidth - (parseFloat(containerStyle.paddingLeft) || 0) - (parseFloat(containerStyle.paddingRight) || 0);
    if (!containerWidth) return;
    if (renderTaskRef.current) renderTaskRef.current.cancel();
    try {
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const cssScale = containerWidth / base.width;
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const viewport = page.getViewport({ scale: cssScale * dpr });
      const context = canvas.getContext('2d', { alpha: false });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.style.width = '100%';
      canvas.style.height = 'auto';
      renderTaskRef.current = page.render({ canvasContext: context, viewport, background: '#ffffff' });
      await renderTaskRef.current.promise;
    } catch (cause) {
      if (cause?.name !== 'RenderingCancelledException') setError('Unable to render this PDF page.');
    }
  }, [pdf, pageNumber]);

  useEffect(() => {
    if (!containerRef.current) return undefined;
    const observer = new ResizeObserver(() => renderPage());
    observer.observe(containerRef.current);
    renderPage();
    return () => {
      observer.disconnect();
      if (renderTaskRef.current) renderTaskRef.current.cancel();
    };
  }, [renderPage]);

  async function download(scope) {
    try {
      setError('');
      let file = blob;
      const isStudent = scope === 'student';
      if (isStudent && !studentId) throw new Error('Select a student first.');
      if (scope === 'class' && studentId) {
        file = await apiBlob(`/reports/class/${classId}/pdf`, { year, term });
      } else if (isStudent && !blob) {
        file = await apiBlob(`/reports/student/${studentId}/pdf`, { year, term, classId });
      }
      if (!file) throw new Error('The PDF is not ready yet.');
      saveBlob(file, filename(isStudent));
    } catch (cause) {
      setError(cause?.message || 'Unable to download the PDF.');
    }
  }

  return <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-bold">PDF report preview</h2><p className="text-sm text-slate-500">Preview and download the same server-generated PDF.</p></div>
      <div className="min-w-36 text-sm"><span className="font-medium">Section template</span><p className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-semibold">{TEMPLATE_LABELS[template] || TEMPLATE_LABELS.classic}</p><p className="mt-1 text-xs text-slate-500">{density} spacing · configured in Report-card Settings</p></div>
    </div>
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" disabled={loading || pageNumber <= 1} onClick={() => setPageNumber(value => Math.max(1, value - 1))} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold disabled:opacity-40">Previous page</button>
      <span className="flex min-h-11 items-center rounded-lg bg-slate-50 px-3 text-sm tabular-nums">Page {pdf ? pageNumber : '—'} of {pdf?.numPages || '—'}</span>
      <button type="button" disabled={loading || !pdf || pageNumber >= pdf.numPages} onClick={() => setPageNumber(value => Math.min(pdf.numPages, value + 1))} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold disabled:opacity-40">Next page</button>
      <button type="button" disabled={loading || !blob} onClick={() => download(studentId ? 'student' : 'class')} className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white disabled:opacity-50">Download PDF</button>
    </div>
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" disabled={loading || !studentId} onClick={() => download('student')} className="min-h-11 rounded-lg border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-800 disabled:opacity-40">Download this student</button>
      <button type="button" disabled={loading || !classId} onClick={() => download('class')} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold disabled:opacity-40">Download whole class</button>
      <button type="button" disabled={loading} onClick={() => loadPdf(studentId ? 'student' : 'class')} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold disabled:opacity-40">Refresh preview</button>
    </div>
    {loading && <p className="mt-3 text-sm text-slate-500" role="status">Generating PDF…</p>}
    {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
    <div ref={containerRef} className="mt-4 w-full overflow-hidden rounded-lg bg-slate-100 p-2 sm:p-4">
      {pdf ? <canvas ref={canvasRef} className="mx-auto block h-auto max-w-full bg-white shadow" aria-label={`Report PDF page ${pageNumber}`}/> : <div className="flex min-h-40 items-center justify-center text-sm text-slate-500">{loading ? 'Preparing preview…' : 'PDF preview will appear here.'}</div>}
    </div>
  </section>;
}
