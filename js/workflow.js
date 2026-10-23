/**
 * Small helpers shared by the results, attendance and overview pages.
 */
import { esc } from './utils.js';

// status -> [label, badge colour]
export const STATUS = {
  not_started: ['Not started', 'muted'],
  draft: ['Draft', 'info'],
  submitted: ['Awaiting approval', 'warn'],
  approved: ['Approved', 'ok'],
  returned: ['Returned', 'no'],
};

export const statusLabel = (status) => (STATUS[status] || [status])[0];

export function statusTag(status) {
  const [label, css] = STATUS[status] || [status, 'muted'];

  return `<span class="tag ${css}">${esc(label)}</span>`;
}

/** "28 of 30" with a small bar. */
export function progress(done, total) {
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;

  return `<div class="progress-line"><span>${done} of ${total}</span><div class="progress"><i style="width:${percent}%"></i></div></div>`;
}

/** A link that opens one score sheet on the Assessments page. */
export function sheetLink(sheet, year, term) {
  const params = new URLSearchParams({ class: sheet.classId, subject: sheet.subjectId, year, term });

  return `assessments.html?${params}`;
}

/** Save a Blob (PDF, ZIP ...) as a download. */
export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = name.replace(/[\\/:*?"<>|]/g, '-');
  document.body.append(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const when = (value) => (value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : '');
