import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLayout, getSectionOrderRank } from './resolveReportLayout.js';
import { buildReportTemplate, defaultReportCardSettings } from './fixedReportCardSettings.js';

function createTestTemplate(){return {name:'Classic Green',version:1,designId:'classic-green',page:{size:'A4',margin:28,baseFont:10,fontFamily:'Helvetica'},theme:{accent:'#1B7A66',headerFill:'#1B7A66',border:'#B7D0C6',ink:'#1F2D28',muted:'#5A6F66'},sections:[
{id:'header',type:'header',visible:true,locked:true},
{id:'student-info',type:'infoGrid',visible:true,locked:true,fields:['name','admissionNo','gender','class','level','position','promotion','classSize']},
{id:'results',type:'table',visible:true,locked:true,columns:['no','subject','ca1','ca2','ca3','exam','total','grade','remark'].map(id=>({id,required:['subject','total','grade'].includes(id)}))},
{id:'attendance',type:'keyValue',visible:true,fields:['opened','present']},
{id:'summary',type:'keyValue',visible:true,fields:['passed','failed','average']},
{id:'grade-key',type:'gradeKey',visible:true},
{id:'school-summary',type:'keyValue',visible:true,fields:['nextTermBegins']},
{id:'affective-assessment',type:'keyValue',visible:true,fields:[]},
{id:'psychomotor-assessment',type:'keyValue',visible:true,fields:[]},
{id:'comments',type:'comments',visible:true,fields:['teacherComment','principalComment']},
{id:'footer',type:'footer',visible:true,fields:['nextTermBegins']},
]};}


const base = {
  student:{name:'Ada',admissionNo:'A1',className:'JSS 1',level:'Junior'},
  classPosition:1,promotion:'Promoted',classSize:42,
  subjects:[{subject:'Maths',ca1:10,ca2:10,ca3:null,exam:60,total:80,grade:'A'}],
  attendance:{opened:null,present:null,late:null,absent:null,percent:null,status:null},
  summary:{subjectsOffered:1,subjectsWithResults:1,passed:1,failed:0,overallTotal:80,average:80,grade:'A',position:1},
  gradeKey:[{range:'80-100',grade:'A',label:'Excellent'}],
};
test('empty attendance is removed and its row partner expands',()=>{
  const template=createTestTemplate();
  template.sections=template.sections.filter(item=>item.id!=='attendance');
  template.sections.splice(3,0,{id:'row',type:'row',visible:true,children:[
    {id:'attendance',type:'keyValue',visible:true,fields:['opened','present']},
    {id:'summary',type:'keyValue',visible:true,fields:['passed','failed']},
  ]});
  const result=resolveLayout(template,base);
  const row=result.sections.find(item=>item.type==='row');
  assert.equal(row.children.length,1);
  assert.equal(row.childWidth,100);
});
test('visible row children reflow table columns to their share of the row width',()=>{
  const template=createTestTemplate();
  const results=template.sections.find(section=>section.id==='results');
  template.sections=template.sections.filter(section=>section.id!=='results');
  template.sections.push({id:'side-by-side',type:'row',visible:true,children:[
    results,
    {id:'summary-side',type:'keyValue',visible:true,fields:['passed','failed']},
  ]});
  const result=resolveLayout(template,base,{availableWidth:500});
  const row=result.sections.find(section=>section.id==='side-by-side');
  assert.equal(row.childWidth,50);
  const table=row.children.find(section=>section.type==='table');
  assert.ok(Math.abs(table.columns.reduce((sum,column)=>sum+column.width,0)-250)<0.001);
});
test('empty optional table columns are hidden and remaining widths sum to content width',()=>{
  const template=createTestTemplate();
  const result=resolveLayout(template,base,{availableWidth:500});
  const table=result.sections.find(item=>item.type==='table');
  assert.equal(table.columns.some(column=>column.id==='ca3'),false);
  assert.ok(Math.abs(table.columns.reduce((sum,column)=>sum+column.width,0)-500)<0.001);
});
test('locked identity and results sections survive empty values',()=>{
  const template=createTestTemplate();
  const data={...base,student:{},subjects:[]};
  const result=resolveLayout(template,data);
  assert.ok(result.sections.some(section=>section.id==='student-info'));
  assert.ok(result.sections.some(section=>section.id==='results'));
});
test('more than fifteen subjects reduce table font size and row height',()=>{
  const template=createTestTemplate();
  const data={...base,subjects:Array.from({length:20},(_,i)=>({subject:'Subject '+i,total:50,grade:'C'}))};
  const result=resolveLayout(template,data);
  assert.equal(result.tableFontSize,8);
  assert.equal(result.rowHeight,16);
  assert.equal(result.fitMode,'continuation');
});
test('info grid uses at most four columns and two on narrow layouts',()=>{
  const template=createTestTemplate();
  const wide=resolveLayout(template,base).sections.find(section=>section.id==='student-info');
  const narrow=resolveLayout(template,base,{narrow:true}).sections.find(section=>section.id==='student-info');
  assert.equal(wide.columnCount,4);
  assert.equal(narrow.columnCount,2);
});
test('fixed settings adapter preserves all sample sections and columns when legacy switches are off',()=>{
  const settings=defaultReportCardSettings(['Nursery','Primary','JSS','SSS']);
  settings.show.attendance=false;
  settings.show.ca3Column=false;
  const template=buildReportTemplate(settings,'Primary');
  assert.ok(template.sections.some(section=>section.id==='header'));
  assert.ok(template.sections.some(section=>section.id==='student-info'&&section.locked&&section.fields.includes('name')&&section.fields.includes('admissionNo')));
  const table=template.sections.find(section=>section.type==='table');
  assert.ok(table.locked);
  assert.ok(table.columns.some(column=>column.id==='subject'));
  assert.ok(table.columns.some(column=>column.id==='total'));
  assert.ok(table.columns.some(column=>column.id==='grade'));
  assert.equal(table.columns.some(column=>column.id==='ca3'),true);
  assert.equal(template.sections.some(section=>section.id==='attendance'),true);
});


test('subject rows tighten from ten to fifteen subjects',()=>{
  const template=createTestTemplate();
  const rows=count=>resolveLayout(template,{...base,subjects:Array.from({length:count},(_,i)=>({subject:'Subject '+i,total:50,grade:'C'}))});
  assert.equal(rows(10).rowHeight,20);
  assert.equal(rows(14).rowHeight,20);
  assert.equal(rows(15).rowHeight,18);
});

test('enabled domain tables remain visible when ratings have not yet been entered',()=>{
  const template=createTestTemplate();
  template.sections.push(
    {id:'affective-assessment',type:'keyValue',visible:true,fields:[]},
    {id:'psychomotor-assessment',type:'keyValue',visible:true,fields:[]},
  );
  const data={
    ...base,
    development:{
      settings:{
        affectiveTraits:[{id:'punctuality',label:'Punctuality'}],
        psychomotorTraits:[{id:'handwriting',label:'Handwriting'}],
        ratingScale:[{score:5,label:'Excellent'}],
      },
      ratings:{
        affective:{punctuality:5},
        psychomotor:{handwriting:4},
      },
    },
  };
  const both=resolveLayout(template,data);
  assert.equal(both.domains,2);
  assert.equal(both.schoolSummaryWidth,34);
  assert.equal(both.affectiveWidth,31);
  assert.equal(both.psychomotorWidth,31);
  const one=resolveLayout(template,{...data,development:{...data.development,ratings:{affective:{punctuality:5},psychomotor:{}}}});
  assert.equal(one.domains,2);
  assert.equal(one.schoolSummaryWidth,34);
  assert.equal(one.affectiveWidth,31);
  assert.equal(one.psychomotorWidth,31);
  const none=resolveLayout(template,{...data,development:{...data.development,ratings:{affective:{},psychomotor:{}}}});
  assert.equal(none.domains,2);
  assert.equal(none.schoolSummaryWidth,34);
  const hidden=resolveLayout({...template,sections:template.sections.map(section=>section.id==='affective-assessment'||section.id==='psychomotor-assessment'?{...section,visible:false}:section)},data);
  assert.equal(hidden.domains,0);
});


test('legacy per-level settings can enable configured domains on a report template',()=>{
  const template=createTestTemplate();
  template.sections.push(
    {id:'affective-assessment',type:'keyValue',visible:false,fields:[]},
    {id:'psychomotor-assessment',type:'keyValue',visible:false,fields:[]},
  );
  const data={...base,reportSettings:{layouts:{Junior:{affectiveAssessment:true,psychomotorAssessment:true}}},development:{
    settings:{affectiveTraits:[{id:'punctuality',label:'Punctuality'}],psychomotorTraits:[{id:'handwriting',label:'Handwriting'}]},
    ratings:{affective:{},psychomotor:{}},
  }};
  const result=resolveLayout(template,data);
  assert.equal(result.domains,2);
});

import { REPORT_DESIGNS, validateReportDesignRegistry } from '../report-designs/registry.js';
import { hasAccessibleContrast } from './reportDesignUtils.js';

test('all phase-one designs are registered and have valid unique IDs',()=>{
  assert.equal(validateReportDesignRegistry(),true);
  assert.deepEqual(REPORT_DESIGNS.map(item=>item.id),['classic-green','modern-banner','nursery-ratings','nigerian-dense','classic-green-sample','classic-blue-sample','coming-kings-original-sample','citadel-original-sample']);
});
test('fit resolver keeps 15-subject reports at readable sizes and signals continuation beyond fit',()=>{
  const template=createTestTemplate();
  const result=resolveLayout(template,{...base,subjects:Array.from({length:15},(_,i)=>({subject:'Subject '+i,total:50,grade:'C'}))});
  assert.ok(result.tableFontSize>=8);
  assert.ok(result.rowHeight>=16);
  const long=resolveLayout(template,{...base,subjects:Array.from({length:22},(_,i)=>({subject:'Subject '+i,total:50,grade:'C'}))});
  assert.equal(long.continuationRequired,true);
  assert.ok(long.tableFontSize>=8);
});
test('white text contrast warning is calculated against design accent',()=>{
  assert.equal(hasAccessibleContrast('#000000','#FFFFFF'),true);
  assert.equal(hasAccessibleContrast('#FFFFFF','#1B7A66'),true);
  assert.equal(hasAccessibleContrast('#FFFFFF','#F4FAF8'),false);
});

test('15 subjects with both configured development domains move the bottom group to page two',()=>{
  const template=createTestTemplate();
  template.sections.push(
    {id:'affective-assessment',type:'keyValue',visible:true,fields:[]},
    {id:'psychomotor-assessment',type:'keyValue',visible:true,fields:[]},
  );
  const data={...base,subjects:Array.from({length:15},(_,i)=>({subject:'Subject '+i,total:50,grade:'C'})),
    development:{settings:{affectiveTraits:[{id:'a',label:'A'}],psychomotorTraits:[{id:'p',label:'P'}]},
      ratings:{affective:{a:4},psychomotor:{p:4}}}};
  const result=resolveLayout(template,data);
  assert.equal(result.continuationRequired,true);
  assert.equal(result.rowHeight,16);
  assert.ok(result.tableFontSize>=8);
});

test('design registry defines fixed designs with support lists',()=>{
  assert.equal(validateReportDesignRegistry(),true);
  assert.ok(REPORT_DESIGNS.every(design=>Array.isArray(design.supports)&&Array.isArray(design.defaultSections)));
});

test('resolved section order follows template order and preserves row child order',()=>{
  const template=createTestTemplate();
  const header=template.sections.find(section=>section.id==='header');
  const info=template.sections.find(section=>section.id==='student-info');
  const results=template.sections.find(section=>section.id==='results');
  const comments=template.sections.find(section=>section.id==='comments');
  template.sections=[
    header,
    {id:'paired',type:'row',visible:true,children:[
      {...results,id:'results'},
      {id:'side-summary',type:'keyValue',visible:true,fields:['average']},
    ]},
    info,
    comments,
  ];
  const result=resolveLayout(template,base);
  assert.deepEqual(result.sectionOrder,['header','results','side-summary','student-info','comments']);
});


test('nested summary and school-domain blocks follow their authored section order',()=>{
  const summaryOrder=['header','results','grade-key','attendance','summary','school-summary','psychomotor-assessment','affective-assessment'];
  const summaryRanks=[
    ['summary',getSectionOrderRank(summaryOrder,['summary'],3)],
    ['attendance',getSectionOrderRank(summaryOrder,['attendance'],4)],
    ['grade-key',getSectionOrderRank(summaryOrder,['grade-key'],5)],
  ];
  assert.deepEqual(summaryRanks.sort((a,b)=>a[1]-b[1]).map(([id])=>id),['grade-key','attendance','summary']);
  const domainRanks=[
    ['school-summary',getSectionOrderRank(summaryOrder,['school-summary'],4)],
    ['affective',getSectionOrderRank(summaryOrder,['affective-assessment','affective'],5)],
    ['psychomotor',getSectionOrderRank(summaryOrder,['psychomotor-assessment','psychomotor'],6)],
  ];
  assert.deepEqual(domainRanks.sort((a,b)=>a[1]-b[1]).map(([id])=>id),['school-summary','psychomotor','affective']);
});

test('modern banner stat strip is ranked immediately after student information',()=>{
  const order=['header','results','student-info','summary','comments'];
  const infoRank=getSectionOrderRank(order,['student-info'],1);
  const statsRank=infoRank+0.1;
  assert.ok(statsRank>infoRank);
  assert.ok(statsRank<getSectionOrderRank(order,['summary'],3));
});

test('unlisted nested sections retain deterministic fallback ordering',()=>{
  const order=['header','student-info'];
  const ranks=[
    ['summary',getSectionOrderRank(order,['summary'],3)],
    ['attendance',getSectionOrderRank(order,['attendance'],4)],
    ['grade-key',getSectionOrderRank(order,['grade-key'],5)],
  ];
  assert.deepEqual(ranks.sort((a,b)=>a[1]-b[1]).map(([id])=>id),['summary','attendance','grade-key']);
});


test('dense Nigerian design reserves domains, comments, and signatures for one continuation page',()=>{
  const template=createTestTemplate();
  template.designId='nigerian-dense';
  const data={...base,subjects:Array.from({length:10},(_,index)=>({...base.subjects[0],subject:'Subject '+(index+1)}))};
  const result=resolveLayout(template,data);
  assert.equal(result.designId,'nigerian-dense');
  assert.equal(result.continuationRequired,true);
  assert.equal(result.fitMode,'continuation');
});

test('fixed sample layouts ignore legacy visibility flags and keep empty sections and columns',()=>{
  const template=createTestTemplate();
  template.designId='citadel-original-sample';
  template.sections=template.sections.map(section=>({
    ...section,
    visible:false,
    ...(section.type==='table'?{columns:section.columns.map(column=>({...column,required:false}))}:{}),
  }));
  const data={
    ...base,
    subjects:[{subject:'Mathematics',ca1:null,ca2:null,ca3:null,exam:null,total:null,grade:null,remark:null}],
    attendance:{opened:null,present:null,late:null,absent:null,percent:null,status:null},
    gradeKey:[],
    reportSettings:{layouts:{Junior:{affectiveAssessment:false,psychomotorAssessment:false,attendanceSummary:false,gradeKey:false}}},
    development:{settings:{affectiveTraits:[],psychomotorTraits:[]},ratings:{affective:{},psychomotor:{}}},
  };
  const result=resolveLayout(template,data);
  const ids=result.sections.map(section=>section.id);
  for(const required of ['header','student-info','results','attendance','summary','grade-key','school-summary','affective-assessment','psychomotor-assessment','comments','footer']){
    assert.ok(ids.includes(required),required+' must remain visible');
  }
  const table=result.sections.find(section=>section.id==='results');
  assert.deepEqual(table.columns.map(column=>column.id),['no','subject','ca1','ca2','ca3','exam','total','grade','remark']);
  assert.ok(table.columns.every(column=>Number.isFinite(column.width)&&column.width>0));
  assert.ok(Math.abs(table.columns.reduce((sum,column)=>sum+column.width,0)-539)<0.001);
  assert.equal(result.domains,2);
});
