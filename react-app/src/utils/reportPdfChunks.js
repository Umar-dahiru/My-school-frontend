export function chunkArray(items, size = 10) {
  if (!Array.isArray(items)) throw new TypeError('Items must be an array.');
  if (!Number.isInteger(size) || size < 1 || size > 10) throw new RangeError('Chunk size must be between 1 and 10.');
  const chunks = [];
  for (let index = 0; index < items.length; index += size) chunks.push(items.slice(index, index + size));
  return chunks;
}

export async function mergePdfParts(parts) {
  if (!Array.isArray(parts) || !parts.length) throw new Error('At least one PDF part is required.');
  if (parts.length === 1) return new Blob([parts[0]], { type: 'application/pdf' });
  const { PDFDocument } = await import('pdf-lib');
  const merged = await PDFDocument.create();
  for (const bytes of parts) {
    const source = await PDFDocument.load(bytes);
    const pages = await merged.copyPages(source, source.getPageIndices());
    pages.forEach(page => merged.addPage(page));
  }
  return new Blob([await merged.save()], { type: 'application/pdf' });
}
