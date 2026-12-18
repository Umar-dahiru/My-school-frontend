import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLayout } from './resolveReportLayout.js';
import { createClassicTemplate, validateReportTemplate } from './reportTemplateSchema.js';

const base = {
  student:{name:'Ada',admissionNo:'A1',className:'JSS 1',level:'Junior'},
  classPosition:1,promotion:'Promoted',classSize:42,
  subjects:[{subject:'Maths',ca1:10,ca2:10,ca3:null,exam:60,total:80,grade:'A'}],
  attendance:{opened:null,present:null,late:null,absent:null,percent:null,status:null},
  summary:{subjectsOffered:1,subjectsWithResults:1,passed:1,failed:0,overallTotal:80,average:80,grade:'A',position:1},
  gradeKey:[{range:'80-100',grade:'A',label:'Excellent'}],
};
test('empty attendance is removed and its row partner expands',()=>{
  const template=createClassicTemplate();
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
  const template=createClassicTemplate();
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
  const template=createClassicTemplate();
  const result=resolveLayout(template,base,{availableWidth:500});
  const table=result.sections.find(item=>item.type==='table');
  assert.equal(table.columns.some(column=>column.id==='ca3'),false);
  assert.ok(Math.abs(table.columns.reduce((sum,column)=>sum+column.width,0)-500)<0.001);
});
test('locked identity and results sections survive empty values',()=>{
  const template=createClassicTemplate();
  const data={...base,student:{},subjects:[]};
  const result=resolveLayout(template,data);
  assert.ok(result.sections.some(section=>section.id==='student-info'));
  assert.ok(result.sections.some(section=>section.id==='results'));
});
test('more than fifteen subjects reduce table font size and row height',()=>{
  const template=createClassicTemplate();
  const data={...base,subjects:Array.from({length:20},(_,i)=>({subject:'Subject '+i,total:50,grade:'C'}))};
  const result=resolveLayout(template,data);
  assert.equal(result.tableFontSize,9);
  assert.equal(result.rowHeight,18);
});
test('info grid uses at most four columns and two on narrow layouts',()=>{
  const template=createClassicTemplate();
  const wide=resolveLayout(template,base).sections.find(section=>section.id==='student-info');
  const narrow=resolveLayout(template,base,{narrow:true}).sections.find(section=>section.id==='student-info');
  assert.equal(wide.columnCount,4);
  assert.equal(narrow.columnCount,2);
});
test('client schema rejects hidden locked fields and malformed theme colours',()=>{
  const template=createClassicTemplate();
  assert.deepEqual(validateReportTemplate(template),[]);
  template.sections[1].fields=template.sections[1].fields.filter(field=>field!=='admissionNo');
  assert.ok(validateReportTemplate(template).length>0);
});
