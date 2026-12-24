export async function hydrateReportCardPhotos(records, fetchPhoto, { signal, concurrency = 5, enabled = true } = {}) {
  if (!Array.isArray(records)) return [];
  if (!records.length || enabled === false) return records;
  if (typeof fetchPhoto !== 'function') throw new TypeError('A student photo loader is required.');

  const hydrated = records.slice();
  let cursor = 0;
  const workerCount = Math.min(records.length, Math.max(1, Math.floor(concurrency) || 1));

  async function worker() {
    while (cursor < records.length) {
      if (signal?.aborted) throw new DOMException('PDF generation cancelled.', 'AbortError');
      const index = cursor++;
      const record = records[index];
      const student = record?.student;
      if (!student?.id || student.hasPhoto !== true) continue;

      try {
        const result = await fetchPhoto(student.id);
        const photoPrefix = 'data:image/jpeg;base64,';
        const photoPayload = typeof result?.dataUrl === 'string' ? result.dataUrl.slice(photoPrefix.length) : '';
        if (typeof result?.dataUrl === 'string' && result.dataUrl.startsWith(photoPrefix) && /^[A-Za-z0-9+/=]+$/.test(photoPayload)) {
          hydrated[index] = {
            ...record,
            student: { ...student, photoUrl: result.dataUrl },
          };
        }
      } catch (error) {
        if (signal?.aborted || /HTTP 401/.test(error?.message || '')) throw error;
        // A missing or temporarily unavailable photo must not block the report.
      }
    }
  }

  await Promise.all(Array.from({ length: workerCount }, worker));
  if (signal?.aborted) throw new DOMException('PDF generation cancelled.', 'AbortError');
  return hydrated;
}

export function assertVerificationLinks(groups) {
  for (const group of groups || []) {
    if (group.template?.features?.showQR && group.records.some(record => !record.verifyUrl)) {
      throw new Error('Verification QR is enabled, but a verification link was not returned. Reload the report and try again.');
    }
  }
  return true;
}
