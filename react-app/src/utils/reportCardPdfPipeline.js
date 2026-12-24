import { PDFDocument } from 'pdf-lib';
import { get } from '../../../js/api.js';
import { groupReportCardsByLevel } from './reportCardLevelGroups.js';
import { hydrateReportCardPhotos } from './reportCardPhotoAssets.js';
export { groupReportCardsByLevel, resolveReportCardSettings } from './reportCardLevelGroups.js';
export { hydrateReportCardPhotos } from './reportCardPhotoAssets.js';
import { generatePdfBlob } from './reportPdfGenerator.jsx';

export function assertVerificationLinks(groups) {
  for (const group of groups || []) {
    if (group.template?.features?.showQR && group.records.some(record => !record.verifyUrl)) {
      throw new Error('Verification QR is enabled, but a verification link was not returned. Reload the report and try again.');
    }
  }
  return true;
}

export async function generateReportCardsPdfBlob(settings, records, meta, options={}) {
  const photoReadyRecords = await hydrateReportCardPhotos(
    records,
    studentId => get('/students/' + encodeURIComponent(studentId) + '/photo'),
    options,
  );
  const groups=groupReportCardsByLevel(settings,photoReadyRecords,meta);
  assertVerificationLinks(groups);
  const merged=await PDFDocument.create();
  let done=0;
  const total=records?.length||0;
  for(const {template,records:group} of groups){
    if(options.signal?.aborted)throw new DOMException('PDF generation cancelled.','AbortError');
    const blob=await generatePdfBlob(template,group,{
      signal:options.signal,
      onProgress:(count)=>options.onProgress?.(done+count,total),
    });
    const source=await PDFDocument.load(await blob.arrayBuffer());
    const pages=await merged.copyPages(source,source.getPageIndices());
    pages.forEach(page=>merged.addPage(page));
    done+=group.length;
    options.onProgress?.(done,total);
  }
  return new Blob([await merged.save()],{type:'application/pdf'});
}
