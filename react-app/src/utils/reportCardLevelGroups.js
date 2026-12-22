export function resolveReportCardSettings(response) {
  return response?.reportCardSettings || response?.period?.settingsSnapshot || null;
}

import { buildReportTemplate, levelKey } from './fixedReportCardSettings.js';
import { REPORT_DESIGNS } from '../report-designs/registry.js';

const DEFAULT_SAMPLE_DESIGN_ID='classic-green-sample';
const SAMPLE_DESIGN_IDS=new Set(REPORT_DESIGNS.filter(design=>design.sample===true).map(design=>design.id));

export function groupReportCardsByLevel(settings, records, meta) {
  const groups=new Map();
  for(const record of records||[]){
    const level=record.student?.level||meta?.class?.level||'Primary';
    const key=levelKey(level);
    if(!groups.has(key))groups.set(key,{level,records:[]});
    groups.get(key).records.push({...record,meta:record.meta||meta});
  }
  return [...groups.values()].map(group=>{
    const key=levelKey(group.level);
    const selectedId=settings?.designByLevel?.[key];
    const designByLevel={...(settings?.designByLevel||{}),[key]:SAMPLE_DESIGN_IDS.has(selectedId)?selectedId:DEFAULT_SAMPLE_DESIGN_ID};
    const template=buildReportTemplate({...settings,designByLevel},group.level);
    return {...group,template};
  });
}
