export const REPORT_FIELD_IDS = [
  'name','admissionNo','gender','class','level','position','promotion','classSize','photo','nextTermBegins',
  'no','subject','ca1','ca2','ca3','exam','total','grade','remark',
  'opened','present','late','absent','percent','status',
  'passed','failed','subjectsOffered','subjectsWithResults','average','teacherComment','principalComment',
];
export const REPORT_BLOCK_TYPES = ['header','infoGrid','table','keyValue','gradeKey','comments','footer','text','spacer'];

const LOCKED_FIELDS = ['name','admissionNo'];
const LOCKED_COLUMNS = ['subject','total','grade'];

export function validateReportTemplate(template) {
  const errors = [];
  if (!template || typeof template !== 'object') return ['Template must be an object.'];
  if (!template.name || String(template.name).trim().length > 80) errors.push('Enter a template name of up to 80 characters.');
  if (template.page?.size !== 'A4' || !Number.isFinite(template.page?.margin) || template.page.margin < 8 || template.page.margin > 60) errors.push('Page must be A4 with a margin between 8 and 60 points.');
  if (!Number.isInteger(template.page?.baseFont) || ![9,10,11].includes(template.page.baseFont)) errors.push('Base font size must be 9, 10 or 11.');
  for (const [key,value] of Object.entries(template.theme || {})) if (!/^#[0-9a-f]{6}$/i.test(value || '')) errors.push(`Theme colour ${key} must be a six-digit hex colour.`);
  if (!Array.isArray(template.sections) || !template.sections.length || template.sections.length > 25) errors.push('A template must contain between 1 and 25 sections.');
  const flat = (template.sections || []).flatMap(section => section.type === 'row' ? section.children || [] : [section]);
  const allFields = flat.flatMap(section => section.fields || []);
  const allColumns = flat.flatMap(section => (section.columns || []).map(column => column.id));
  for (const section of flat) {
    if (!REPORT_BLOCK_TYPES.includes(section.type)) errors.push(`Unsupported block type: ${section.type}.`);
    for (const field of section.fields || []) if (!REPORT_FIELD_IDS.includes(field)) errors.push(`Unknown field: ${field}.`);
    for (const column of section.columns || []) if (!REPORT_FIELD_IDS.includes(column.id)) errors.push(`Unknown table column: ${column.id}.`);
    const text = String(section.options?.text || section.options?.footerText || '');
    if (text.length > 500) errors.push('Custom text must be 500 characters or fewer.');
    if (/<\/?[a-z][^>]*>|javascript:|<script/i.test(text)) errors.push('Custom text cannot contain HTML or scripts.');
  }
  if (LOCKED_FIELDS.some(field => !allFields.includes(field))) errors.push('Student name and admission number are required.');
  const resultTable = flat.find(section => section.type === 'table' && section.visible !== false);
  if (!resultTable || LOCKED_COLUMNS.some(field => !(resultTable.columns || []).some(column => column.id === field))) errors.push('The results table must include Subject, Total and Grade.');
  return errors;
}

export function createClassicTemplate() {
  return {
    name:'Classic', version:1, level:null,
    page:{size:'A4',margin:30,baseFont:10,fontFamily:'Helvetica'},
    theme:{accent:'#2f7a5f',headerFill:'#e8eef5',border:'#cbd5e1',ink:'#172033',muted:'#647082'},
    sections:[
      {id:'header',type:'header',visible:true,locked:true},
      {id:'student-info',type:'infoGrid',visible:true,locked:true,fields:['name','admissionNo','gender','class','level','position','promotion','classSize']},
      {id:'results',type:'table',visible:true,locked:true,columns:['no','subject','ca1','ca2','ca3','exam','total','grade','remark'].map(id=>({id,required:['subject','total','grade'].includes(id)}))},
      {id:'attendance',type:'keyValue',visible:true,title:'Attendance',fields:['opened','present','late','absent','percent','status']},
      {id:'summary',type:'keyValue',visible:true,title:'Result Summary',fields:['subjectsOffered','subjectsWithResults','passed','failed','total','average','grade','position']},
      {id:'grade-key',type:'gradeKey',visible:true},
      {id:'comments',type:'comments',visible:true,fields:['teacherComment','principalComment']},
      {id:'footer',type:'footer',visible:true,fields:['nextTermBegins']},
    ],
  };
}
