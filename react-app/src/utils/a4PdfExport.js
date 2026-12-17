import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

const A4 = { portrait: { width: 595.28, height: 841.89 }, landscape: { width: 841.89, height: 595.28 } };
const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

export async function downloadA4Pdf({ elements, filename, orientation = 'portrait', onProgress }) {
  const targets = Array.from(elements || []).filter(element => element instanceof HTMLElement);
  if (!targets.length) throw new Error('There is no visible document to export.');
  const page = A4[orientation] || A4.portrait;
  const pdf = new jsPDF({ orientation, unit: 'pt', format: [page.width, page.height], compress: true, putOnlyUsedFonts: true });
  const overlay = document.createElement('div');
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.textContent = 'Generating PDF…';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#fff;color:#172033;font:600 16px Arial,sans-serif';
  document.body.append(overlay);
  const saved = targets.map(element => ({ element, transform: element.style.transform, origin: element.style.transformOrigin, zoom: element.style.zoom }));
  try {
    saved.forEach(({ element }) => { element.style.transform = 'none'; element.style.transformOrigin = 'top left'; element.style.zoom = '1'; });
    await document.fonts?.ready;
    await nextFrame();
    for (let index = 0; index < targets.length; index += 1) {
      const element = targets[index];
      onProgress?.(index + 1, targets.length);
      const canvas = await html2canvas(element, { scale: 3, useCORS: true, backgroundColor: '#ffffff', logging: false, scrollX: 0, scrollY: 0 });
      const pageHeightPx = canvas.width * page.height / page.width;
      const pageCount = Math.max(1, Math.ceil(canvas.height / pageHeightPx));
      for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
        if (index > 0 || pageIndex > 0) pdf.addPage([page.width, page.height], orientation);
        const sourceY = Math.round(pageIndex * pageHeightPx);
        const sliceHeight = Math.min(Math.ceil(pageHeightPx), canvas.height - sourceY);
        const slice = document.createElement('canvas');
        slice.width = canvas.width;
        slice.height = sliceHeight;
        const context = slice.getContext('2d');
        if (!context) throw new Error('Your browser could not prepare the PDF image.');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, slice.width, slice.height);
        context.drawImage(canvas, 0, sourceY, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
        pdf.addImage(slice.toDataURL('image/jpeg', 0.98), 'JPEG', 0, 0, page.width, sliceHeight * page.width / canvas.width, undefined, 'FAST');
      }
    }
    pdf.save(filename);
  } finally {
    saved.forEach(({ element, transform, origin, zoom }) => { element.style.transform = transform; element.style.transformOrigin = origin; element.style.zoom = zoom; });
    overlay.remove();
  }
}
