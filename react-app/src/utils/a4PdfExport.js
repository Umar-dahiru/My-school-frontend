import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

const A4 = { portrait: { width: 595.28, height: 841.89 }, landscape: { width: 841.89, height: 595.28 } };
const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

function createProgressOverlay() {
  const overlay = document.createElement('div');
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.setAttribute('aria-busy', 'true');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:20px;background:rgba(15,23,42,.68);backdrop-filter:blur(5px);font-family:Inter,Arial,sans-serif';

  const panel = document.createElement('section');
  panel.style.cssText = 'width:min(100%,390px);padding:26px;border:1px solid #e2e8f0;border-radius:20px;background:#fff;color:#172033;box-shadow:0 24px 70px rgba(0,0,0,.25)';
  const icon = document.createElement('div');
  icon.textContent = 'PDF';
  icon.style.cssText = 'display:grid;place-items:center;width:46px;height:46px;margin:0 auto 16px;border-radius:14px;background:#eff6ff;color:#1d4ed8;font-size:13px;font-weight:800;letter-spacing:.04em';
  const heading = document.createElement('h2');
  heading.textContent = 'Preparing your results sheet';
  heading.style.cssText = 'margin:0;text-align:center;font-size:17px;font-weight:700';
  const detail = document.createElement('p');
  detail.textContent = 'Getting the page ready…';
  detail.style.cssText = 'margin:8px 0 18px;text-align:center;color:#64748b;font-size:13px;line-height:1.5';
  const track = document.createElement('div');
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-label', 'PDF generation progress');
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', '100');
  track.style.cssText = 'height:10px;overflow:hidden;border-radius:999px;background:#e2e8f0';
  const fill = document.createElement('div');
  fill.style.cssText = 'height:100%;width:5%;border-radius:999px;background:linear-gradient(90deg,#2563eb,#38bdf8);transition:width .3s ease';
  track.append(fill);
  const hint = document.createElement('p');
  hint.textContent = 'Please keep this page open while the PDF is being prepared.';
  hint.style.cssText = 'margin:14px 0 0;text-align:center;color:#94a3b8;font-size:11px;line-height:1.5';
  const animation = document.createElement('style');
  animation.textContent = '@keyframes nextech-pdf-progress-grow { from { width:12%; } to { width:88%; } }';
  overlay.append(animation);
  panel.append(icon, heading, detail, track, hint);
  overlay.append(panel);
  document.body.append(overlay);

  return {
    update(percent, message, indeterminate = false) {
      detail.textContent = message;
      if (indeterminate) {
        track.setAttribute('aria-valuenow', String(Math.max(0, Math.min(88, Math.round(percent)))));
        fill.style.width = Math.max(0, Math.min(88, percent)) + '%';
        fill.style.animation = 'nextech-pdf-progress-grow 45s linear forwards';
      } else {
        const value = Math.max(0, Math.min(100, Math.round(percent)));
        track.setAttribute('aria-valuenow', String(value));
        fill.style.animation = 'none';
        fill.style.width = value + '%';
      }
    },
    remove() { overlay.remove(); },
  };
}

export async function downloadA4Pdf({ elements, filename, orientation = 'portrait', onProgress }) {
  const targets = Array.from(elements || []).filter(element => element instanceof HTMLElement);
  if (!targets.length) throw new Error('There is no visible document to export.');
  const page = A4[orientation] || A4.portrait;
  const pdf = new jsPDF({ orientation, unit: 'pt', format: [page.width, page.height], compress: true, putOnlyUsedFonts: true });
  const progress = createProgressOverlay();
  const saved = targets.map(element => ({ element, transform: element.style.transform, origin: element.style.transformOrigin, zoom: element.style.zoom }));
  try {
    progress.update(4, 'Preparing the results sheet…');
    saved.forEach(({ element }) => { element.style.transform = 'none'; element.style.transformOrigin = 'top left'; element.style.zoom = '1'; });
    await document.fonts?.ready;
    await nextFrame();
    progress.update(12, 'Capturing the results sheet…', true);
    for (let index = 0; index < targets.length; index += 1) {
      const element = targets[index];
      progress.update(12 + Math.round((index / targets.length) * 68), 'Capturing page ' + (index + 1) + ' of ' + targets.length + '…', true);
      const canvas = await html2canvas(element, { scale: 3, useCORS: true, backgroundColor: '#ffffff', logging: false, scrollX: 0, scrollY: 0 });
      progress.update(82 + Math.round(((index + 1) / targets.length) * 10), 'Building PDF pages…');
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
      onProgress?.(index + 1, targets.length);
    }
    progress.update(96, 'Saving the PDF file…');
    await nextFrame();
    pdf.save(filename);
    progress.update(100, 'Your download is starting.');
    await nextFrame();
  } finally {
    saved.forEach(({ element, transform, origin, zoom }) => { element.style.transform = transform; element.style.transformOrigin = origin; element.style.zoom = zoom; });
    progress.remove();
  }
}
