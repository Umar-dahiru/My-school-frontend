import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReportTemplate, defaultReportCardSettings, levelKey } from './fixedReportCardSettings.js';

test('school section aliases resolve to canonical education levels',()=>{
  assert.equal(levelKey('Early Years'),'nursery');
  assert.equal(levelKey('Primary 4'),'primary');
  assert.equal(levelKey('Junior Secondary'),'jss');
  assert.equal(levelKey('Senior Secondary'),'sss');
});

test('public verification photo is disabled by default and can be independently enabled',()=>{
  const settings=defaultReportCardSettings(['Primary']);
  assert.equal(settings.show.verificationQr,true);
  assert.equal(settings.show.verificationPhoto,false);
  settings.show.verificationPhoto=true;
  assert.equal(settings.show.verificationPhoto,true);
});

test('sections without a saved choice default to Classic Serif Green',()=>{
  const settings=defaultReportCardSettings(['Early Years','Primary','JSS','SSS']);
  assert.deepEqual(settings.designByLevel,{nursery:'classic-green-sample',primary:'classic-green-sample',jss:'classic-green-sample',sss:'classic-green-sample'});
});

test('nursery template omits unsupported sections and subject columns',()=>{
  const settings=defaultReportCardSettings(['Nursery']);
  settings.designByLevel.nursery='nursery-ratings';
  const template=buildReportTemplate(settings,'Nursery');
  const ids=template.sections.map(section=>section.id);
  assert.equal(ids.includes('attendance'),false);
  assert.equal(ids.includes('summary'),false);
  assert.equal(ids.includes('results'),true);
  const table=template.sections.find(section=>section.id==='results');
  assert.equal(table.columns.some(column=>column.id==='ca3'),false);
  assert.equal(template.features.showQR,false);
});

test('fixed settings preserve footer text, accent and font-size choice',()=>{
  const settings={...defaultReportCardSettings(['Primary']),footerText:'Keep learning',look:{accent:'#1d4ed8',textSize:'large'}};
  settings.designByLevel.primary='modern-banner';
  const template=buildReportTemplate(settings,'Primary');
  assert.equal(template.footerText,'Keep learning');
  assert.equal(template.theme.accent,'#1d4ed8');
  assert.equal(template.page.baseFont,11);
});


test('sample template palettes remain distinct and fixed',()=>{
  const settings=defaultReportCardSettings(['Primary']);
  settings.designByLevel.primary='classic-blue-sample';
  settings.look.accent='#2f7a5f';
  const template=buildReportTemplate(settings,'Primary');
  assert.equal(template.name,'Modern Blue');
  assert.equal(template.theme.accent,'#174EA6');
  assert.equal(template.page.fontFamily,'Helvetica');
});

test('all four sample templates ignore legacy section and column visibility flags',()=>{
  const ids=['classic-green-sample','classic-blue-sample','coming-kings-original-sample','citadel-original-sample'];
  for(const id of ids){
    const settings=defaultReportCardSettings(['Nursery','Primary','JSS','SSS']);
    settings.designByLevel.sss=id;
    settings.show={
      ...settings.show,
      attendance:false,resultSummary:false,gradeKey:false,schoolSummary:false,
      affective:false,psychomotor:false,comments:false,nextTermAndFees:false,
      position:false,promotion:false,classSize:false,classAverage:false,
      subjectPosition:false,remarkColumn:false,ca3Column:false,
      photo:false,verificationQr:false,
    };
    const template=buildReportTemplate(settings,'SSS');
    const sectionIds=template.sections.map(section=>section.id);
    for(const required of ['header','student-info','results','attendance','summary','grade-key','school-summary','affective-assessment','psychomotor-assessment','comments','footer']){
      assert.ok(sectionIds.includes(required),id+' must keep '+required);
    }
    const table=template.sections.find(section=>section.id==='results');
    for(const column of ['ca3','remark'])assert.ok(table.columns.some(item=>item.id===column),id+' must keep '+column);
    if(id==='citadel-original-sample'){
      assert.equal(table.columns.some(item=>item.id==='classAverage'||item.id==='subjectPosition'),false);
    }else{
      assert.ok(table.columns.some(item=>item.id==='classAverage'));
      assert.ok(table.columns.some(item=>item.id==='subjectPosition'));
    }
    assert.equal(template.features.showPhoto,false);
    assert.equal(template.features.showQR,false);
  }
});
