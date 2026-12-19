import { PDFDocument } from 'pdf-lib';
import { buildReportTemplate, levelKey } from './fixedReportCardSettings.js';
import { generatePdfBlob } from './reportPdfGenerator.jsx';

export function groupReportCardsByLevel(settings, records, meta) {
  const groups=new Map();
  for(const record of records||[]){
    const level=record.student?.level||meta?.class?.level||'Primary';
    const key=levelKey(level);
    if(!groups.has(key))groups.set(key,{level,records:[]});
    groups.get(key).records.push({...record,meta:record.meta||meta});
  }
  return [...groups.values()].map(group=>({
    ...group,
    template:buildReportTemplate(settings,group.level),
  }));
}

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
