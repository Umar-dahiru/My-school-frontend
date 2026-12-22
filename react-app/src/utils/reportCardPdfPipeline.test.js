import test from 'node:test';
import assert from 'node:assert/strict';
import { groupReportCardsByLevel, resolveReportCardSettings } from './reportCardLevelGroups.js';
import { defaultReportCardSettings } from './fixedReportCardSettings.js';

test('mixed-level class generation selects one fixed design for each student level',()=>{
  const settings=defaultReportCardSettings(['Nursery','Primary','JSS','SSS']);
  settings.designByLevel={nursery:'nursery-ratings',primary:'classic-green',jss:'modern-banner',sss:'nigerian-dense'};
  const records=[
    {student:{id:'n1',name:'Nursery learner',level:'Nursery'}},
    {student:{id:'p1',name:'Primary learner',level:'Primary 4'}},
    {student:{id:'j1',name:'Junior learner',level:'Junior Secondary'}},
    {student:{id:'s1',name:'Senior learner',level:'SSS'}},
    {student:{id:'n2',name:'Second nursery learner',level:'Early Years'}},
  ];
  const groups=groupReportCardsByLevel(settings,records,{class:{level:'Primary'}});
  assert.deepEqual(groups.map(group=>group.template.designId),['classic-green-sample','classic-green-sample','classic-green-sample','classic-green-sample']);
  assert.deepEqual(groups.map(group=>group.records.map(record=>record.student.id)),[['n1','n2'],['p1'],['j1'],['s1']]);
});

test('each section uses its own saved sample design in the real PDF pipeline',()=>{
  const settings=defaultReportCardSettings(['Primary','SSS']);
  settings.designByLevel.primary='classic-blue-sample';
  settings.designByLevel.sss='citadel-original-sample';
  const records=[
    {student:{id:'p1',name:'Primary learner',level:'Primary'}},
    {student:{id:'s1',name:'Senior learner',level:'SSS'}},
  ];
  const groups=groupReportCardsByLevel(settings,records,{class:{level:'Primary'}});
  assert.deepEqual(groups.map(group=>group.template.designId),['classic-blue-sample','citadel-original-sample']);
});

test('students without an explicit level inherit the class level',()=>{
  const settings=defaultReportCardSettings(['Nursery','Primary']);
  const groups=groupReportCardsByLevel(settings,[{student:{id:'1',name:'Learner'}}],{class:{level:'Nursery'}});
  assert.equal(groups.length,1);
  assert.equal(groups[0].template.designId,'classic-green-sample');
  assert.equal(groups[0].records[0].meta.class.level,'Nursery');
});

test('each grouped student keeps its own report metadata when present',()=>{
  const settings=defaultReportCardSettings(['Primary','JSS']);
  const ownMeta={class:{level:'JSS'},custom:true};
  const groups=groupReportCardsByLevel(settings,[{student:{id:'1',level:'JSS'},meta:ownMeta}],{class:{level:'Primary'}});
  assert.equal(groups[0].records[0].meta,ownMeta);
});

test('current report settings override a historical period snapshot for every PDF flow',()=>{
  const current=defaultReportCardSettings(['SSS']);
  current.designByLevel.sss='citadel-original-sample';
  const historical={...defaultReportCardSettings(['SSS']),designByLevel:{sss:'modern-banner'}};
  const selected=resolveReportCardSettings({
    reportCardSettings:current,
    period:{settingsSnapshot:historical},
  });
  assert.equal(selected.designByLevel.sss,'citadel-original-sample');
});
