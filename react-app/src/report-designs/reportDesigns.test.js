import test from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_DESIGNS, validateReportDesignRegistry } from './registry.js';
import { createReportDesignFixtures } from './fixtures.js';
import { buildReportTemplate, defaultReportCardSettings } from '../utils/fixedReportCardSettings.js';
import { resolveLayout } from '../utils/resolveReportLayout.js';

test('all registered designs resolve the shared fixtures with valid column geometry',()=>{
  const fixtures=createReportDesignFixtures();
  assert.equal(validateReportDesignRegistry(),true);
  for(const design of REPORT_DESIGNS){
    const level=design.id==='nursery-ratings'?'Nursery':'Primary';
    const settings=defaultReportCardSettings(['Nursery','Primary','JSS','SSS']);
    settings.designByLevel[level.toLowerCase()]=design.id;
    const template=buildReportTemplate(settings,level);
    const data=design.id==='nursery-ratings'?fixtures.nursery:fixtures.tenSubjects;
    const layout=resolveLayout(template,data,{design,availableWidth:539,availableHeight:786});
    assert.equal(layout.designId,design.id);
    assert.ok(layout.tableColumns.length>0);
    const total=layout.tableColumns.reduce((sum,column)=>sum+column.width,0);
    assert.ok(Math.abs(total-layout.contentWidth)<0.01,design.id+' column widths must sum to content width');
  }
});

test('nursery design disables score columns and class position it cannot render',()=>{
  const nursery=REPORT_DESIGNS.find(item=>item.id==='nursery-ratings');
  assert.equal(nursery.supports.includes('ca3Column'),false);
  assert.equal(nursery.supports.includes('position'),false);
  const settings=defaultReportCardSettings(['Nursery','Primary']);
  settings.designByLevel.nursery='nursery-ratings';
  const template=buildReportTemplate(settings,'Nursery');
  assert.equal(template.sections.some(section=>section.id==='attendance'),false);
  const table=template.sections.find(section=>section.type==='table');
  assert.equal(table.columns.some(column=>column.id==='ca3'),false);
});

test('10, 14 and 15 subject fixtures never request text below 8pt',()=>{
  const fixtures=createReportDesignFixtures();
  const template=buildReportTemplate(defaultReportCardSettings(['Nursery','Primary','JSS','SSS']),'Primary');
  for(const data of [fixtures.tenSubjects,fixtures.fourteenWithThreeEmpty,fixtures.fifteenSubjects]){
    const layout=resolveLayout(template,data);
    assert.ok(layout.tableFontSize>=8);
    assert.ok(layout.rowHeight>=16);
  }
  const fifteen=resolveLayout(template,fixtures.fifteenSubjects);
  assert.equal(fifteen.fitMode,'continuation');
  assert.equal(fifteen.continuationRequired,true);
  assert.equal(fifteen.tableFontSize,8);
});

test('15 subjects plus both domain tables use the planned continuation page',()=>{
  const fixtures=createReportDesignFixtures();
  const template=buildReportTemplate(defaultReportCardSettings(['Nursery','Primary','JSS','SSS']),'Primary');
  const layout=resolveLayout(template,fixtures.fifteenWithDomains);
  assert.equal(layout.domains,2);
  assert.equal(layout.continuationRequired,true);
  assert.equal(layout.tableFontSize,8);
  assert.equal(layout.rowHeight,16);
});

test('four sample designs have unique IDs, fixed palettes and one font each',()=>{
  const expected=[['classic-green-sample','Classic Serif Green','Times-Roman'],['classic-blue-sample','Modern Blue','Helvetica'],['coming-kings-original-sample','Fresh Green Cards','Helvetica'],['citadel-original-sample','Navy Sidebar','Helvetica']];
  for(const [id,name,font] of expected){
    const design=REPORT_DESIGNS.find(item=>item.id===id);
    assert.ok(design, id+' must be registered');
    assert.equal(design.sample,true);
    assert.equal(design.name,name);
    assert.equal(design.fontFamily,font);
  }
});

test('nursery fixture uses learning-area data and has no numeric subject scores',()=>{
  const fixtures=createReportDesignFixtures();
  assert.equal(fixtures.nursery.subjects.length,0);
  assert.equal(fixtures.nursery.learningAreas.length,4);
  assert.ok(fixtures.longName.student.name.length>50);
  assert.equal(fixtures.missingImages.school.logo,null);
  assert.equal(fixtures.incompleteResults.summary.overallTotal,'Pending');
});


test('Citadel sample declares the supported sidebar and block variants',()=>{
  const citadel=REPORT_DESIGNS.find(item=>item.id==='citadel-original-sample');
  assert.equal(citadel.layout,'results-with-sidebar');
  assert.equal(citadel.blockVariants.header,'banner-compact');
  assert.equal(citadel.blockVariants.summary,'row');
  assert.equal(citadel.blockVariants.grade,'pill');
  assert.equal(citadel.blockVariants.comments,'two-column-boxed');
  assert.equal(citadel.blockVariants.footer,'rule-qr-right');
  assert.equal(citadel.defaultSections.includes('results-with-sidebar'),true);
});

test('sample fixtures include 18 subjects and missing comments/signatures',()=>{
  const fixtures=createReportDesignFixtures();
  assert.equal(fixtures.eighteenSubjects.subjects.length,18);
  assert.equal(fixtures.missingCommentsAndSignatures.principalComment,'');
  assert.equal(fixtures.missingCommentsAndSignatures.signatures.principalImage,null);
});

test('Citadel sidebar alias resolves to the shared results section',()=>{
  const citadel=REPORT_DESIGNS.find(item=>item.id==='citadel-original-sample');
  const settings=defaultReportCardSettings(['Primary']);
  settings.designByLevel.primary=citadel.id;
  const template=buildReportTemplate(settings,'Primary');
  assert.ok(template.sections.some(section=>section.id==='results'));
  assert.ok(template.sections.some(section=>section.id==='attendance'));
  assert.ok(template.sections.some(section=>section.id==='grade-key'));
});

test('sample comment section remains enabled when comments and signatures are empty',()=>{
  const fixtures=createReportDesignFixtures();
  const settings=defaultReportCardSettings(['Primary']);
  settings.designByLevel.primary='citadel-original-sample';
  const template=buildReportTemplate(settings,'Primary');
  const layout=resolveLayout(template,fixtures.missingCommentsAndSignatures);
  assert.ok(layout.sections.some(section=>section.id==='comments'));
});

test('Citadel fits 12 subjects on page one and reserves a continuation for 18',()=>{
  const fixtures=createReportDesignFixtures();
  const settings=defaultReportCardSettings(['Primary']);
  settings.designByLevel.primary='citadel-original-sample';
  const template=buildReportTemplate(settings,'Primary');
  const twelve={...fixtures.eighteenSubjects,subjects:fixtures.eighteenSubjects.subjects.slice(0,12)};
  const twelveLayout=resolveLayout(template,twelve,{availableWidth:533,availableHeight:786});
  const eighteenLayout=resolveLayout(template,fixtures.eighteenSubjects,{availableWidth:533,availableHeight:786});
  assert.equal(twelveLayout.continuationRequired,false);
  assert.equal(eighteenLayout.continuationRequired,true);
  assert.equal(eighteenLayout.fitMode,'continuation');
  assert.equal(eighteenLayout.tableFontSize,8);
});

test('all four sample designs keep 14-subject reports in compact readable layout',()=>{
  const fixtures=createReportDesignFixtures();
  const fourteen={...fixtures.eighteenSubjects,subjects:fixtures.eighteenSubjects.subjects.slice(0,14)};
  const ids=['classic-green-sample','classic-blue-sample','coming-kings-original-sample','citadel-original-sample'];
  for(const id of ids){
    const settings=defaultReportCardSettings(['Primary']);
    settings.designByLevel.primary=id;
    const template=buildReportTemplate(settings,'Primary');
    const layout=resolveLayout(template,fourteen,{availableWidth:533,availableHeight:786});
    assert.equal(layout.continuationRequired,false,id+' should fit 14 subjects on one page');
    assert.ok(layout.rowHeight>=16,id+' row height must remain readable');
    assert.ok(layout.tableFontSize>=8.5,id+' table font must remain readable');
  }
});

test('all four Step 6 sample designs use the shared grade-pill, comments and QR treatment',()=>{
  const ids=['classic-green-sample','classic-blue-sample','coming-kings-original-sample','citadel-original-sample'];
  for(const id of ids){
    const design=REPORT_DESIGNS.find(item=>item.id===id);
    assert.ok(design,id+' must exist');
    assert.equal(design.sample,true);
    assert.equal(design.blockVariants.grade,'pill');
    assert.ok(design.supports.includes('comments'));
    assert.ok(design.supports.includes('verificationQr'));
    assert.ok(design.supports.includes('schoolSummary'));
    assert.ok(design.defaultSections.includes('school-summary'));
  }
});

test('sample QR footer remains available when next-term fees are hidden',()=>{
  const settings=defaultReportCardSettings(['Primary']);
  settings.designByLevel.primary='citadel-original-sample';
  settings.show.verificationQr=true;
  settings.show.nextTermAndFees=false;
  const template=buildReportTemplate(settings,'Primary');
  assert.equal(template.features.showQR,true);
  assert.ok(template.sections.some(section=>section.id==='footer'));
});

test('missing and unsupported design IDs resolve to the non-blank sample default',()=>{
  for(const id of ['missing-design',undefined]){
    const settings=defaultReportCardSettings(['Primary']);
    if(id)settings.designByLevel.primary=id; else delete settings.designByLevel.primary;
    const template=buildReportTemplate(settings,'Primary');
    assert.equal(template.designId,'classic-green-sample');
  }
});

test('sample templates always retain the four required student identity fields',()=>{
  const required=['name','admissionNo','gender','class'];
  for(const id of ['classic-green-sample','classic-blue-sample','coming-kings-original-sample','citadel-original-sample']){
    const settings=defaultReportCardSettings(['Primary']);
    settings.designByLevel.primary=id;
    const template=buildReportTemplate(settings,'Primary');
    const info=template.sections.find(section=>section.id==='student-info');
    assert.ok(info,id+' must retain student information');
    for(const field of required)assert.ok(info.fields.includes(field),id+' must include '+field);
  }
});
