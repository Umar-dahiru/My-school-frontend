import { z } from 'zod';
import { REPORT_DESIGNS, DEFAULT_REPORT_DESIGN_ID } from '../report-designs/registry.js';
export const REPORT_FIELD_IDS = [
  'name','admissionNo','gender','class','level','position','promotion','classSize','photo','nextTermBegins','dateIssued','headTeacherComment','teacherSignature','principalSignature',
  'no','subject','ca1','ca2','ca3','exam','total','grade','remark','classAverage','subjectPosition','teacherInitials','highest','lowest',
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
  page:z.object({size:z.literal('A4'),margin:z.number().min(24).max(30),baseFont:z.union([z.literal(9),z.literal(10),z.literal(11)]),fontFamily:z.enum(['Helvetica','Times-Roman'])}).strict(),
  designId:z.enum(REPORT_DESIGNS.map(design=>design.id)).default(DEFAULT_REPORT_DESIGN_ID),
  features:z.object({showPhoto:z.boolean().optional(),showPhotoPlaceholder:z.boolean().optional(),showQR:z.boolean().optional(),showStamp:z.boolean().optional(),showWatermark:z.boolean().optional(),showPageBorder:z.boolean().optional()}).strict().optional(),
  theme:z.object({
    accent:z.string().regex(/^#[0-9a-fA-F]{6}$/),
    accent2:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    headerFill:z.string().regex(/^#[0-9a-fA-F]{6}$/),
    zebra:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    border:z.string().regex(/^#[0-9a-fA-F]{6}$/),
    ink:z.string().regex(/^#[0-9a-fA-F]{6}$/),
    muted:z.string().regex(/^#[0-9a-fA-F]{6}$/),
    pageBg:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    radius:z.number().min(0).max(16).optional(),
    density:z.enum(['normal','compact']).optional(),
  }).strict(),
  sections:z.array(z.union([
    sectionSchema,
    z.object({id:z.string().min(1).max(60),type:z.literal('row'),visible:z.boolean().default(true),children:z.array(sectionSchema).min(1).max(3)}).strict(),
  ])).min(1).max(25),
}).strict().superRefine((template,ctx)=>{
  const flat=template.sections.flatMap(section=>section.type==='row'
    ? (section.children||[]).map(child=>({...child,visible:section.visible===false?false:child.visible}))
    : [section]);
  if(flat.length>25)ctx.addIssue({code:'custom',path:['sections'],message:'A template cannot contain more than 25 sections, including row children.'});
  const ids=template.sections.flatMap(section=>section.type==='row'?[section.id,...(section.children||[]).map(child=>child.id)]:[section.id]);
  if(new Set(ids).size!==ids.length)ctx.addIssue({code:'custom',path:['sections'],message:'Every section must have a unique ID.'});
  const identity=flat.find(section=>section.type==='infoGrid'&&(section.fields||[]).includes('name')&&(section.fields||[]).includes('admissionNo'));
  if(!identity||!identity.visible||!identity.locked)ctx.addIssue({code:'custom',path:['sections'],message:'Student name and admission number must remain in a locked, visible section.'});
  const results=flat.some(section=>section.type==='table'&&section.visible&&section.locked&&['subject','total','grade'].every(field=>(section.columns||[]).some(column=>column.id===field)));
  if(!results)ctx.addIssue({code:'custom',path:['sections'],message:'The results table must remain locked and include Subject, Total and Grade.'});
  const authoredText=[template.name,...flat.flatMap(section=>[section.title||'',...Object.values(section.options||{}).filter(value=>typeof value==='string')])];
  if(authoredText.some(value => /<\/?[a-z][^>]*>|javascript:|<script/i.test(value)))ctx.addIssue({code:'custom',path:['sections'],message:'Template names, titles and custom text cannot contain HTML or scripts.'});
});

export function validateReportTemplate(template) {
  const result=reportTemplateZodSchema.safeParse(template);
  return result.success ? [] : result.error.issues.map(issue=>issue.message);
}

export function createClassicTemplate() {
  return {
    name:'Classic Green', version:1, level:null, designId:DEFAULT_REPORT_DESIGN_ID,
    page:{size:'A4',margin:28,baseFont:10,fontFamily:'Helvetica'},
    theme:{...REPORT_DESIGNS[0].theme},
    sections:[
      {id:'header',type:'header',visible:true,locked:true},
      {id:'student-info',type:'infoGrid',visible:true,locked:true,fields:['name','admissionNo','gender','class','level','position','promotion','classSize']},
      {id:'results',type:'table',visible:true,locked:true,columns:['no','subject','ca1','ca2','ca3','exam','total','grade','remark'].map(id=>({id,required:['subject','total','grade'].includes(id)}))},
      {id:'attendance',type:'keyValue',visible:true,title:'Attendance',fields:['opened','present','late','absent','percent','status']},
      {id:'summary',type:'keyValue',visible:true,title:'Result Summary',fields:['subjectsOffered','subjectsWithResults','passed','failed','total','average','grade','position']},
      {id:'grade-key',type:'gradeKey',visible:true},
      {id:'school-summary',type:'keyValue',visible:true,title:'School Summary',fields:['nextTermBegins']},
      {id:'affective-assessment',type:'keyValue',visible:true,fields:[]},
      {id:'psychomotor-assessment',type:'keyValue',visible:true,fields:[]},
      {id:'comments',type:'comments',visible:true,fields:['teacherComment','headTeacherComment','principalComment','teacherSignature','principalSignature']},
      {id:'footer',type:'footer',visible:true,fields:['nextTermBegins','dateIssued']},
    ],
  };
}
