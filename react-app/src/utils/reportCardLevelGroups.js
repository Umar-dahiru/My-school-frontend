import { buildReportTemplate, levelKey } from './fixedReportCardSettings.js';

export function groupReportCardsByLevel(settings, records, meta) {
  const groups=new Map();
  for(const record of records||[]){
    const level=record.student?.level||meta?.class?.level||'Primary';
    const key=levelKey(level);
    if(!groups.has(key))groups.set(key,{level,records:[]});
    groups.get(key).records.push({...record,meta:record.meta||meta});
  }
  return [...groups.values()].map(group=>({...group,template:buildReportTemplate(settings,group.level)}));
}
