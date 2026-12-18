import { mkdir, writeFile, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createServer } from 'vite';

const vite=await createServer({server:{middlewareMode:true},appType:'custom'});
const {generatePdfBlob}=await vite.ssrLoadModule('/src/utils/reportPdfGenerator.jsx');
const {createClassicTemplate}=await vite.ssrLoadModule('/src/utils/reportTemplateSchema.js');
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
    : standardCases;
  for(const [caseName,data] of cases){
    const template=createClassicTemplate();
    template.name=design.name+' · '+caseName;
    template.designId=design.id;
    template.theme={...design.theme};
    template.page={...template.page,fontFamily:design.fontFamily,margin:26};
    template.sections=design.defaultSections.map(id=>template.sections.find(section=>section.id===id)).filter(Boolean);
    const table=template.sections.find(section=>section.type==='table');
    if(table&&design.id==='nigerian-dense'){
      table.columns=['no','subject','ca1','ca2','exam','total','grade','subjectPosition','remark']
        .map(id=>({id,required:['subject','total','grade'].includes(id)}));
    }
    if(table&&design.id==='nursery-ratings'){
      table.columns=['subject','total','grade','remark'].map(id=>({id,required:['subject','total','grade'].includes(id)}));
    }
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
    const expectedSchoolName=String(data.school?.name||'').toUpperCase();
    const expectedStudentName=data.student?.name;
    const expectedComment=['modern-banner','nursery-ratings','nigerian-dense'].includes(design.id)?(data.teacherComment||data.principalComment||data.headTeacherComment):(data.headTeacherComment||data.teacherComment||data.principalComment);
    const firstExpectedSubject=design.id==='nursery-ratings'?data.learningAreas?.[0]?.learningArea:data.subjects?.[0]?.subject;
    if(expectedSchoolName&&!extractedText.includes(expectedSchoolName))throw new Error('School name missing from PDF text: '+filename);
    if(expectedStudentName&&!extractedText.includes(expectedStudentName))throw new Error('Student name missing from PDF text: '+filename);
    if(expectedComment&&!extractedText.includes(expectedComment))throw new Error('Comment text missing from PDF text: '+filename);
    if(firstExpectedSubject&&!extractedText.includes(firstExpectedSubject))throw new Error('First subject or learning area missing from PDF text: '+filename);
    const sizeBytes=(await stat(pdfPath)).size;
    if(!pages||!sizeBytes)throw new Error('The renderer produced an empty PDF for '+filename);
    const imagePrefix=join(outputDir,filename);
    execFileSync('pdftoppm',['-f','1','-l',String(Math.min(pages,2)),'-png','-r','110',pdfPath,imagePrefix]);
    await stat(imagePrefix+'-1.png');
    results.push({design:design.id,fixture:caseName,pages,sizeBytes,generationMs,pdf:filename+'.pdf',screenshots:[filename+'-1.png',...(pages>1?[filename+'-2.png']:[])]});
    console.log(design.id+'/'+caseName+': '+pages+' page(s), '+sizeBytes+' bytes, '+generationMs+' ms');
  }
}
await writeFile(join(outputDir,'summary.json'),JSON.stringify({generatedAt:new Date().toISOString(),count:results.length,results},null,2));
console.log('Rendered '+results.length+' report-card PDF fixtures to '+outputDir);
await vite.close();
