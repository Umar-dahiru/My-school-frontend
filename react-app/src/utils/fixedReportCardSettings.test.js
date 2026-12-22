import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReportTemplate, defaultReportCardSettings, levelKey } from './fixedReportCardSettings.js';

test('school section aliases resolve to canonical education levels',()=>{
  assert.equal(levelKey('Early Years'),'nursery');
  assert.equal(levelKey('Primary 4'),'primary');
  assert.equal(levelKey('Junior Secondary'),'jss');
  assert.equal(levelKey('Senior Secondary'),'sss');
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
