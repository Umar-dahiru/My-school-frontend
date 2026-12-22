import { PDFDocument } from 'pdf-lib';
import { groupReportCardsByLevel } from './reportCardLevelGroups.js';
export { groupReportCardsByLevel, resolveReportCardSettings } from './reportCardLevelGroups.js';
import { generatePdfBlob } from './reportPdfGenerator.jsx';

export async function generateReportCardsPdfBlob(settings, records, meta, options={}) {
  const groups=groupReportCardsByLevel(settings,records,meta);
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
