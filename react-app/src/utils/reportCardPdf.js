import { jsPDF } from 'jspdf';

const A4 = { width: 595.28, height: 841.89 };
const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

function parseColor(value, fallback = [0, 0, 0]) {
  const match = String(value || '').match(/rgba?\((\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)/i);
  if (match) return [Number(match[1]), Number(match[2]), Number(match[3])];
  if (value === 'transparent' || !value) return fallback;
  return fallback;
}

function hasVisibleBackground(value) {
  return Boolean(value && value !== 'transparent' && !/^rgba\([^)]*,\s*0\s*\)$/i.test(value));
}

function asDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Unable to read a report-card image.'));
    reader.readAsDataURL(blob);
  });
}

async function imageSource(image) {
  const src = image.currentSrc || image.src;
  if (!src) return null;
  if (src.startsWith('data:image/png') || src.startsWith('data:image/jpeg')) return src;
  try {
    const response = await fetch(src, { mode: 'cors', credentials: 'same-origin' });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!/^image\/(png|jpeg)$/i.test(blob.type)) return null;
    return await asDataUrl(blob);
  } catch {
    return null;
  }
}

function visible(element) {
  const style = window.getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity || 1) > 0;
}

function drawBox(pdf, element, pageRect, scale, contentScale) {
  const rect = element.getBoundingClientRect();
  const x = (rect.left - pageRect.left) * scale;
  const y = (rect.top - pageRect.top) * scale;
  const width = rect.width * scale;
  const height = rect.height * scale;
  if (width <= 0 || height <= 0) return;
  const style = window.getComputedStyle(element);
  if (hasVisibleBackground(style.backgroundColor)) {
    pdf.setFillColor(...parseColor(style.backgroundColor, [255, 255, 255]));
    pdf.rect(x, y, width, height, 'F');
  }

  const isCell = element.matches('td, th');
  const row = isCell ? element.parentElement : null;
  const table = isCell ? element.closest('table') : null;
  const lastCell = isCell && element.cellIndex === row.cells.length - 1;
  const lastRow = isCell && row.rowIndex === table.rows.length - 1;
  const edges = [
    ['borderTopWidth', 'borderTopColor', x, y, x + width, y, true],
    ['borderRightWidth', 'borderRightColor', x + width, y, x + width, y + height, !isCell || lastCell],
    ['borderBottomWidth', 'borderBottomColor', x, y + height, x + width, y + height, !isCell || lastRow],
    ['borderLeftWidth', 'borderLeftColor', x, y, x, y + height, true]
  ];
  edges.forEach(([widthKey, colorKey, x1, y1, x2, y2, enabled]) => {
    const borderWidth = parseFloat(style[widthKey]) || 0;
    if (!enabled || borderWidth <= 0) return;
    pdf.setDrawColor(...parseColor(style[colorKey], [183, 203, 191]));
    pdf.setLineWidth(Math.max(0.2, borderWidth * scale * contentScale));
    pdf.line(x1, y1, x2, y2);
  });
}

function drawText(pdf, element, pageRect, scale, contentScale) {
  const directText = Array.from(element.childNodes)
    .filter(node => node.nodeType === Node.TEXT_NODE)
    .map(node => node.nodeValue || '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!directText || !visible(element)) return;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const style = window.getComputedStyle(element);
  const paddingLeft = parseFloat(style.paddingLeft) || 0;
  const paddingTop = parseFloat(style.paddingTop) || 0;
  const paddingRight = parseFloat(style.paddingRight) || 0;
  const fontPx = parseFloat(style.fontSize) || 8;
  const fontPt = Math.max(2.6, fontPx * scale * contentScale);
  const lineHeightPx = Number.parseFloat(style.lineHeight) || fontPx * 1.2;
  const maxLines = Math.max(1, Math.floor((rect.height - paddingTop - (parseFloat(style.paddingBottom) || 0)) / lineHeightPx));
  const x = (rect.left - pageRect.left + paddingLeft) * scale;
  const y = (rect.top - pageRect.top + paddingTop) * scale;
  const maxWidth = Math.max(2, (rect.width - paddingLeft - paddingRight) * scale);
  pdf.setFont(style.fontFamily.toLowerCase().includes('georgia') ? 'times' : 'helvetica', (Number.parseInt(style.fontWeight, 10) >= 600 || style.fontWeight === 'bold') ? 'bold' : (style.fontStyle === 'italic' ? 'italic' : 'normal'));
  pdf.setFontSize(fontPt);
  pdf.setTextColor(...parseColor(style.color, [38, 63, 53]));
  const lines = pdf.splitTextToSize(directText, maxWidth).slice(0, maxLines);
  if (!lines.length) return;
  const align = style.textAlign === 'center' ? 'center' : style.textAlign === 'right' ? 'right' : 'left';
  const textX = align === 'center' ? x + maxWidth / 2 : align === 'right' ? x + maxWidth : x;
  pdf.text(lines, textX, y, { baseline: 'top', align, lineHeightFactor: Math.max(0.85, lineHeightPx / fontPx) });
}

async function drawImages(pdf, page, pageRect, scale) {
  const images = Array.from(page.querySelectorAll('img'));
  for (const image of images) {
    if (!visible(image)) continue;
    const rect = image.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const data = await imageSource(image);
    if (!data) continue;
    const x = (rect.left - pageRect.left) * scale;
    const y = (rect.top - pageRect.top) * scale;
    const width = rect.width * scale;
    const height = rect.height * scale;
    try {
      pdf.addImage(data, data.startsWith('data:image/png') ? 'PNG' : 'JPEG', x, y, width, height, undefined, 'FAST');
    } catch {
      // A non-critical logo/signature should not prevent the report from exporting.
    }
  }
}

export async function downloadReportCardPdf({ elements, filename, onProgress }) {
  const pages = Array.from(elements || []).filter(element => element instanceof HTMLElement && element.classList.contains('report-card-sheet'));
  if (!pages.length) throw new Error('Preview the report cards before downloading the PDF.');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: [A4.width, A4.height], compress: true, putOnlyUsedFonts: true });
  const overlay = document.createElement('div');
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.textContent = 'Preparing report-card PDF…';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#fff;color:#172033;font:600 16px Arial,sans-serif';
  document.body.append(overlay);
  const saved = pages.map(element => ({ element, zoom: element.style.zoom }));
  const dateNodes = pages.flatMap(page => Array.from(page.querySelectorAll('.rc-generated-date')));
  const previousDates = dateNodes.map(node => node.textContent);
  const generatedDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  try {
    pages.forEach(element => { element.style.zoom = '1'; });
    dateNodes.forEach(node => { node.textContent = generatedDate; });
    await document.fonts?.ready;
    await nextFrame();
    for (let index = 0; index < pages.length; index += 1) {
      const page = pages[index];
      onProgress?.(index + 1, pages.length);
      const rect = page.getBoundingClientRect();
      if (!rect.width || !rect.height) throw new Error('A report-card page has no printable dimensions.');
      const scale = A4.width / rect.width;
      const contentScale = Math.max(0.1, Math.min(1, Number(page.dataset.contentScale) || 1));
      if (index > 0) pdf.addPage([A4.width, A4.height], 'portrait');
      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, 0, A4.width, A4.height, 'F');
      const nodes = [page, ...page.querySelectorAll('*')].filter(visible);
      nodes.forEach(element => drawBox(pdf, element, rect, scale, contentScale));
      await drawImages(pdf, page, rect, scale);
      nodes.forEach(element => drawText(pdf, element, rect, scale, contentScale));
    }
    pdf.save(filename || 'student-report-cards.pdf');
  } finally {
    saved.forEach(({ element, zoom }) => { element.style.zoom = zoom; });
    dateNodes.forEach((node, index) => { node.textContent = previousDates[index]; });
    overlay.remove();
  }
}
