import { mkdir, writeFile, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createServer } from 'vite';

const vite=await createServer({server:{middlewareMode:true},appType:'custom'});
const {generatePdfBlob}=await vite.ssrLoadModule('/src/utils/reportPdfGenerator.jsx');
const {buildReportTemplate,defaultReportCardSettings}=await vite.ssrLoadModule('/src/utils/fixedReportCardSettings.js');
const {REPORT_DESIGNS}=await vite.ssrLoadModule('/src/report-designs/registry.js');
const {createReportDesignFixtures}=await vite.ssrLoadModule('/src/report-designs/fixtures.js');

const outputDir=join(process.cwd(),'artifacts','report-card-pdf-fixtures');
await mkdir(outputDir,{recursive:true});
const fixtures=createReportDesignFixtures();
const standardCases=[
  ['10-subjects',fixtures.tenSubjects],
  ['14-subjects-3-incomplete',fixtures.fourteenWithThreeEmpty],
  ['15-subjects',fixtures.fifteenSubjects],
  ['15-subjects-with-domains',fixtures.fifteenWithDomains],
  ['long-student-name',fixtures.longName],
  ['missing-images',fixtures.missingImages],
  ['incomplete-results',fixtures.incompleteResults],
];
const results=[];

for(const design of REPORT_DESIGNS){
  const cases=design.id==='nursery-ratings'
    ? [['nursery-learning-areas',fixtures.nursery],
       ['nursery-long-name',{...fixtures.nursery,student:{...fixtures.nursery.student,name:fixtures.longName.student.name}}],
       ['nursery-missing-images',{...fixtures.nursery,school:{...fixtures.nursery.school,logo:null},student:{...fixtures.nursery.student,photoUrl:null}}]]
    : design.id==='classic-green'
      ? [...standardCases,['attendance-off',fixtures.tenSubjects],['enabled-domains-not-assessed',{
          ...fixtures.tenSubjects,
          development:{
            ...fixtures.fifteenWithDomains.development,
            ratings:{affective:{},psychomotor:{}},
          },
        }]]
      : standardCases;
  for(const [caseName,data] of cases){
    const level=design.id==='nursery-ratings'?'Nursery':'Primary';
    const settings=defaultReportCardSettings(['Nursery','Primary','JSS','SSS']);
    settings.designByLevel[level.toLowerCase()]=design.id;
    if(caseName==='attendance-off')settings.show.attendance=false;
    const template=buildReportTemplate(settings,level);
    if(design.sample&&caseName==='10-subjects'){
      const studentInfo=template.sections.find(section=>section.id==='student-info');
      if(template.designId!==design.id||!studentInfo)throw new Error('Sample template identity/student-info configuration mismatch: '+JSON.stringify({expected:design.id,actual:template.designId,studentInfo:studentInfo||null}));
      console.log('SAMPLE STUDENT INFO DIAGNOSTIC '+JSON.stringify({designId:design.id,templateDesignId:template.designId,sample:design.sample,fields:studentInfo.fields,student:data.student}));
    }
    template.name=design.name+' · '+caseName;
    template.page={...template.page,margin:26};
    const filename=design.id+'-'+caseName;
    const pdfPath=join(outputDir,filename+'.pdf');
    const started=performance.now();
    const blob=await generatePdfBlob(template,[data]);
    const generationMs=Math.round(performance.now()-started);
    const bytes=new Uint8Array(await blob.arrayBuffer());
    await writeFile(pdfPath,bytes);
    const info=execFileSync('pdfinfo',[pdfPath],{encoding:'utf8'});
    const pages=Number(info.match(/^Pages:\s+(\d+)/m)?.[1]||0);
    const extractedText=execFileSync('pdftotext',[pdfPath,'-'],{encoding:'utf8'});
    const normalizedText=extractedText.replace(/\s+/g,' ').trim().toLowerCase();
    const containsText=value=>normalizedText.includes(String(value||'').replace(/\s+/g,' ').trim().toLowerCase());
    const expectedSchoolName=data.school?.name;
    const expectedStudentName=data.student?.name;
    const expectedComment=['modern-banner','nursery-ratings','nigerian-dense'].includes(design.id)?(data.teacherComment||data.principalComment||data.headTeacherComment):(data.headTeacherComment||data.teacherComment||data.principalComment);
    const firstExpectedSubject=design.id==='nursery-ratings'?data.learningAreas?.[0]?.learningArea:data.subjects?.[0]?.subject;
    if(expectedSchoolName&&!containsText(expectedSchoolName))throw new Error('School name missing from PDF text: '+filename);
    if(expectedStudentName&&!containsText(expectedStudentName))throw new Error('Full student name missing from PDF text: '+filename+'; expected='+JSON.stringify(expectedStudentName)+'; extracted text: '+normalizedText.slice(0,1800));
    if(design.sample){
      const expectedStudentDetails=[
        ['admission number',data.student?.admissionNo],
        ['class',data.student?.className || data.student?.class],
        ['gender',data.student?.gender],
      ].filter(([,value])=>value!==null&&value!==undefined&&String(value).trim()!=='');
      for(const [label,value] of expectedStudentDetails){
        if(!containsText(value))throw new Error('Student '+label+' missing from PDF text: '+filename+'; expected='+JSON.stringify(value)+'; extracted text: '+normalizedText.slice(0,2400));
      }
    }
    if(expectedComment&&!containsText(expectedComment)){
      const pageCount=Number(info.match(/^Pages:\s+(\d+)/m)?.[1]||0);
      console.error('COMMENT DIAGNOSTIC '+filename+' expected='+JSON.stringify(expectedComment)+' pages='+pageCount);
      for(let page=1;page<=pageCount;page+=1){
        const pageText=execFileSync('pdftotext',['-f',String(page),'-l',String(page),pdfPath,'-'],{encoding:'utf8'}).replace(/\s+/g,' ').trim();
        console.error('COMMENT DIAGNOSTIC PAGE '+page+': '+pageText);
      }
      throw new Error('Comment text missing from PDF text: '+filename);
    }
    if(firstExpectedSubject&&!containsText(firstExpectedSubject))throw new Error('First subject or learning area missing from PDF text: '+filename+'; extracted text: '+normalizedText.slice(0,1800));
    if(design.id==='classic-green'&&caseName==='attendance-off'){
      if(containsText('ATTENDANCE SUMMARY'))throw new Error('Disabled attendance section remains in PDF: '+filename);
      if(!containsText('SUBJECT PERFORMANCE SUMMARY'))throw new Error('Other summary content did not reflow after attendance was disabled: '+filename);
    }
    if(design.id==='classic-green'&&caseName==='enabled-domains-not-assessed'){
      if(!containsText('AFFECTIVE DOMAIN')||!containsText('PSYCHOMOTOR DOMAIN'))throw new Error('Enabled development sections are missing without ratings: '+filename);
      if(!containsText('—'))throw new Error('Unrated development traits must show a dash: '+filename);
    }
    if(design.id==='nigerian-dense'&&caseName==='10-subjects'){
      const pageOne=execFileSync('pdftotext',['-f','1','-l','1',pdfPath,'-'],{encoding:'utf8'}).toUpperCase();
      const pageTwo=execFileSync('pdftotext',['-f','2','-l','2',pdfPath,'-'],{encoding:'utf8'}).toUpperCase();
      if(pageOne.includes('AFFECTIVE DOMAIN')||pageOne.includes('CLASS TEACHER'))throw new Error('Dense bottom panels split across pages: '+filename);
      if(!pageTwo.includes('AFFECTIVE DOMAIN')||!pageTwo.includes('CLASS TEACHER'))throw new Error('Dense continuation page is missing domains or comments: '+filename);
    }
    if(design.sample&&caseName==='14-subjects-3-incomplete'){
      if(pages!==1)throw new Error('Fourteen subjects must fit on one A4 page for '+design.id+'; generated '+pages+' pages.');
      const pageOne=execFileSync('pdftotext',['-f','1','-l','1',pdfPath,'-'],{encoding:'utf8'}).replace(/\s+/g,' ').trim();
      for(const heading of ['ATTENDANCE SUMMARY','PERFORMANCE SUMMARY','KEY TO GRADES','AFFECTIVE DOMAIN','PSYCHOMOTOR DOMAIN','SCHOOL SUMMARY','PRINCIPAL COMMENT','CLASS TEACHER COMMENT']){
        if(!pageOne.toUpperCase().includes(heading))throw new Error('Fixed section '+heading+' is missing from the one-page report for '+design.id);
      }
      if(!pageOne.includes('—'))throw new Error('Missing subject, attendance, rating or comment values must render as dashes for '+design.id);
    }
    const sizeBytes=(await stat(pdfPath)).size;
    if(!pages||!sizeBytes)throw new Error('The renderer produced an empty PDF for '+filename);
    const imagePrefix=join(outputDir,filename);
    execFileSync('pdftoppm',['-f','1','-l',String(Math.min(pages,2)),'-png','-r','110',pdfPath,imagePrefix]);
    await stat(imagePrefix+'-1.png');
    results.push({design:design.id,fixture:caseName,pages,sizeBytes,generationMs,pdf:filename+'.pdf',screenshots:[filename+'-1.png',...(pages>1?[filename+'-2.png']:[])]});
    console.log(design.id+'/'+caseName+': '+pages+' page(s), '+sizeBytes+' bytes, '+generationMs+' ms');
  }

  const classBase=design.id==='nursery-ratings'?fixtures.nursery:fixtures.tenSubjects;
  const classRecords=Array.from({length:42},(_,index)=>({
    ...classBase,
    student:{...classBase.student,name:'Fixture Student '+String(index+1).padStart(2,'0'),admissionNo:'FIX-'+String(index+1).padStart(3,'0')},
  }));
  const classLevel=design.id==='nursery-ratings'?'Nursery':'Primary';
  const classSettings=defaultReportCardSettings(['Nursery','Primary','JSS','SSS']);
  classSettings.designByLevel[classLevel.toLowerCase()]=design.id;
  const classTemplate=buildReportTemplate(classSettings,classLevel);
  classTemplate.name=design.name+' · 42-student class';
  classTemplate.page={...classTemplate.page,margin:26};
  const classFilename=design.id+'-42-students';
  const classPdfPath=join(outputDir,classFilename+'.pdf');
  const classStarted=performance.now();
  const classBlob=await generatePdfBlob(classTemplate,classRecords);
  const classGenerationMs=Math.round(performance.now()-classStarted);
  await writeFile(classPdfPath,new Uint8Array(await classBlob.arrayBuffer()));
  const classInfo=execFileSync('pdfinfo',[classPdfPath],{encoding:'utf8'});
  const classPages=Number(classInfo.match(/^Pages:\s+(\d+)/m)?.[1]||0);
  const classSizeBytes=(await stat(classPdfPath)).size;
  if(classPages<42||!classSizeBytes)throw new Error('42-student PDF is incomplete for '+design.id);
  const classImagePrefix=join(outputDir,classFilename);
  execFileSync('pdftoppm',['-f','1','-l','1','-png','-r','90',classPdfPath,classImagePrefix]);
  results.push({design:design.id,fixture:'42-students',students:42,pages:classPages,sizeBytes:classSizeBytes,generationMs:classGenerationMs,pdf:classFilename+'.pdf',screenshots:[classFilename+'-1.png']});
  console.log(design.id+'/42-students: '+classPages+' page(s), '+classSizeBytes+' bytes, '+classGenerationMs+' ms');
}
await writeFile(join(outputDir,'summary.json'),JSON.stringify({generatedAt:new Date().toISOString(),count:results.length,results},null,2));
console.log('Rendered '+results.length+' report-card PDF fixtures to '+outputDir);
await vite.close();
