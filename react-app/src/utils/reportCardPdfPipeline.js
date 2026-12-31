import { PDFDocument } from 'pdf-lib';
import { get } from '../../../js/api.js';
import { groupReportCardsByLevel } from './reportCardLevelGroups.js';
import { hydrateReportCardPhotos, assertVerificationLinks } from './reportCardPhotoAssets.js';
export { groupReportCardsByLevel, resolveReportCardSettings } from './reportCardLevelGroups.js';
export { hydrateReportCardPhotos, assertVerificationLinks } from './reportCardPhotoAssets.js';
import { generatePdfBlob } from './reportPdfGenerator.jsx';

export async function generateReportCardsPdfBlob(settings, records, meta, options={}) {
  const fetchStudentPhoto = options.fetchStudentPhoto || (studentId => get('/students/' + encodeURIComponent(studentId) + '/photo'));
  const photoReadyRecords = await hydrateReportCardPhotos(
    records,
    fetchStudentPhoto,
    { ...options, enabled: settings?.show?.photo !== false },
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
