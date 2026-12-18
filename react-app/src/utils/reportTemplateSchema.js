import { z } from 'zod';
export const REPORT_FIELD_IDS = [
  'name','admissionNo','gender','class','level','position','promotion','classSize','photo','nextTermBegins','dateIssued','headTeacherComment','teacherSignature','principalSignature',
  'no','subject','ca1','ca2','ca3','exam','total','grade','remark',
  'opened','present','late','absent','percent','status',
  'passed','failed','subjectsOffered','subjectsWithResults','average','teacherComment','principalComment',
];
export const REPORT_BLOCK_TYPES = ['header','infoGrid','table','keyValue','gradeKey','comments','footer','text','spacer'];

const LOCKED_FIELDS = ['name','admissionNo'];
const LOCKED_COLUMNS = ['subject','total','grade'];

const sectionSchema = z.object({
  id:z.string().min(1).max(60),
  type:z.enum(REPORT_BLOCK_TYPES),
  visible:z.boolean().default(true),
  locked:z.boolean().optional(),
  title:z.string().max(120).optional(),
  fields:z.array(z.enum(REPORT_FIELD_IDS)).max(30).optional(),
  columns:z.array(z.object({id:z.enum(REPORT_FIELD_IDS),required:z.boolean().optional(),weight:z.number().positive().max(100).optional()}).strict()).max(20).optional(),
  options:z.record(z.union([z.string().max(500),z.number(),z.boolean(),z.null()])).optional(),
}).strict();
export const reportTemplateZodSchema = z.object({
  id:z.string().optional(),
  name:z.string().trim().min(1).max(80),
  version:z.number().int().positive().optional(),
  level:z.string().trim().max(60).nullable().optional(),
  page:z.object({size:z.literal('A4'),margin:z.number().min(8).max(60),baseFont:z.union([z.literal(9),z.literal(10),z.literal(11)]),fontFamily:z.literal('Helvetica')}).strict(),
  theme:z.object({accent:z.string().regex(/^#[0-9a-fA-F]{6}$/),headerFill:z.string().regex(/^#[0-9a-fA-F]{6}$/),border:z.string().regex(/^#[0-9a-fA-F]{6}$/),ink:z.string().regex(/^#[0-9a-fA-F]{6}$/),muted:z.string().regex(/^#[0-9a-fA-F]{6}$/)}).strict(),
  sections:z.array(z.union([
    sectionSchema,
    z.object({id:z.string().min(1).max(60),type:z.literal('row'),visible:z.boolean().default(true),children:z.array(sectionSchema).min(1).max(3)}).strict(),
  ])).min(1).max(25),
}).strict().superRefine((template,ctx)=>{
  const flat=template.sections.flatMap(section=>section.type==='row'?(section.children||[]).map(child=>({...child,visible:section.visible===false?false:child.visible})):[section]);
  const has=(type,field)=>flat.some(section=>section.type===type&&section.visible&&(section.fields||section.columns?.map(column=>column.id)||[]).includes(field));
  if(!has('infoGrid','name'))ctx.addIssue({code:'custom',path:['sections'],message:'Student name is required and cannot be hidden.'});
  if(!has('infoGrid','admissionNo'))ctx.addIssue({code:'custom',path:['sections'],message:'Admission number is required and cannot be hidden.'});
  if(!flat.some(section=>section.type==='table'&&section.visible!==false&&['subject','total','grade'].every(field=>(section.columns||[]).some(column=>column.id===field))))ctx.addIssue({code:'custom',path:['sections'],message:'The results table must include Subject, Total and Grade.'});
  for(const section of flat){
    const strings=Object.values(section.options||{}).filter(value=>typeof value==='string');
    if(strings.some(value=>value.length>500||/<\\/?[a-z][^>]*>|javascript:|<script/i.test(value)))ctx.addIssue({code:'custom',path:['sections'],message:'Custom text must be 500 characters or fewer and cannot contain HTML or scripts.'});
  }
});

export function validateReportTemplate(template) {
  const result=reportTemplateZodSchema.safeParse(template);
  return result.success ? [] : result.error.issues.map(issue=>issue.message);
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
      {id:'comments',type:'comments',visible:true,fields:['teacherComment','headTeacherComment','principalComment','teacherSignature','principalSignature']},
      {id:'footer',type:'footer',visible:true,fields:['nextTermBegins','dateIssued']},
    ],
  };
}
