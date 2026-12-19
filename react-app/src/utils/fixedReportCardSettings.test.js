import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReportTemplate, defaultReportCardSettings, levelKey } from './fixedReportCardSettings.js';

test('school section aliases resolve to canonical education levels',()=>{
  assert.equal(levelKey('Early Years'),'nursery');
  assert.equal(levelKey('Primary 4'),'primary');
  assert.equal(levelKey('Junior Secondary'),'jss');
  assert.equal(levelKey('Senior Secondary'),'sss');
});

test('defaults select nursery and classic designs by education level',()=>{
  const settings=defaultReportCardSettings(['Early Years','Primary','JSS','SSS']);
  assert.deepEqual(settings.designByLevel,{nursery:'nursery-ratings',primary:'classic-green',jss:'classic-green',sss:'classic-green'});
});

test('nursery template omits unsupported sections and subject columns',()=>{
  const settings=defaultReportCardSettings(['Nursery']);
  const template=buildReportTemplate(settings,'Nursery');
  const ids=template.sections.map(section=>section.id);
  assert.equal(ids.includes('attendance'),false);
  assert.equal(ids.includes('summary'),false);
  assert.equal(template.sections.some(section=>section.id==='results'),true);
  const table=template.sections.find(section=>section.id==='results');
  assert.equal(table.columns.some(column=>column.id==='ca3'),false);
  assert.equal(template.features.showQR,false);
});

test('fixed settings preserve footer text, accent and font-size choice',()=>{
  const settings={...defaultReportCardSettings(['Primary']),footerText:'Keep learning',look:{accent:'#1d4ed8',textSize:'large'}};
  const template=buildReportTemplate(settings,'Primary');
  assert.equal(template.footerText,'Keep learning');
  assert.equal(template.theme.accent,'#1d4ed8');
  assert.equal(template.page.baseFont,11);
});
