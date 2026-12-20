import { mkdir, writeFile, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createServer } from 'vite';
import { createReportDesignFixtures } from '../src/report-designs/fixtures.js';

const vite=await createServer({server:{middlewareMode:true},appType:'custom'});
const {generatePdfBlob}=await vite.ssrLoadModule('/src/utils/reportPdfGenerator.jsx');
const {buildReportTemplate,defaultReportCardSettings}=await vite.ssrLoadModule('/src/utils/fixedReportCardSettings.js');
const {SAMPLE_TEMPLATE_TRAITS}=await vite.ssrLoadModule('/src/report-designs/sample-template-fields.js');
const fixtures=createReportDesignFixtures();
const outputDir=join(process.cwd(),'artifacts','report-card-pdf-fixtures');
await mkdir(outputDir,{recursive:true});
const photoUrl='data:image/jpeg;base64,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';
const subjects=[
  ['English Language',18,17,16,42],['Mathematics',19,18,17,40],['Basic Science',17,16,18,41],
  ['Social Studies',16,18,17,39],['Computer Studies',19,17,18,40],['Civic Education',18,18,17,38],
  ['Agricultural Science',17,16,18,40],['Creative Arts',19,18,18,39],['Business Studies',16,17,18,42],
  ['Physical Education',18,19,17,41],
].map(([subject,ca1,ca2,ca3,exam],index)=>({id:'fake-'+index,subject,ca1,ca2,ca3,exam,total:ca1+ca2+ca3+exam,grade:'A',remark:'Excellent'}));
const base={
  school:{name:'Fake School',motto:'Knowledge, Integrity and Excellence',address:'Zaria, Kaduna State, Nigeria',phone:'0803 000 0000',email:'info@fakeschool.example'},
  student:{id:'FAKE-001',name:'Aisha Ibrahim',admissionNo:'FS/JSS1/2026/001',gender:'Female',className:'JSS 1',level:'JSS'},
  term:'First Term',session:'2026/2027',dateIssued:'20 December 2026',reportTitle:'STUDENT PERFORMANCE REPORT',
  attendance:{opened:60, present:57,late:1,absent:2,percent:95,status:'Good'},
  summary:{subjectsOffered:10,subjectsWithResults:10,overallTotal:subjects.reduce((sum,item)=>sum+item.total,0),maximumTotal:1000,average:92.7,grade:'A',passed:10,failed:0},
  classPosition:4,classSize:32,promotion:'Promoted',nextTermBegins:'12 January 2027',
  gradeKey:[{range:'80-100',grade:'A',label:'Excellent'},{range:'70-79',grade:'B',label:'Very Good'},{range:'60-69',grade:'C',label:'Good'},{range:'50-59',grade:'D',label:'Pass'},{range:'0-49',grade:'F',label:'Fail'}],
  teacherComment:'Aisha is a diligent learner who participates actively and completes her assignments on time.',
  headTeacherComment:'A very good performance. Keep working hard.',
  principalComment:'Excellent effort. Continue to aim higher.',
  signatures:{teacherName:'Mr. Musa Bello',principalName:'Mrs. Amina Yusuf'},
  verifyUrl:'https://nextech.example/verify/FAKE-001',
};
const ratingScale=[{score:5,label:'Excellent'},{score:4,label:'Very Good'},{score:3,label:'Good'},{score:2,label:'Fair'},{score:1,label:'Poor'}];
const traitLabels={punctuality:'Punctuality',neatness:'Neatness',honesty:'Honesty',cooperation:'Cooperation',self_control:'Self-control',reliability:'Reliability',politeness:'Politeness',responsibility:'Responsibility',handwriting:'Handwriting',drawing:'Drawing and painting',crafts:'Crafts',sports:'Games/Sports',communication:'Communication',creativity:'Creativity'};
function developmentFor(key,missing=false){
  const map=SAMPLE_TEMPLATE_TRAITS[key];
  const affectiveTraits=map.affective.map(id=>({id,label:traitLabels[id]}));
  const psychomotorTraits=map.psychomotor.map(id=>({id,label:key==='comingKings'&&id==='sports'?'Sports':traitLabels[id]}));
  const ratings=ids=>Object.fromEntries(ids.map((id,index)=>[id,missing?null:([5,4,5,4,3,5,4,5][index%8])]));
  return {settings:{affectiveTraits,psychomotorTraits,ratingScale},ratings:{affective:ratings(map.affective),psychomotor:ratings(map.psychomotor)}};
}
const summaryFor=(rows,caCount)=>{
  const total=rows.reduce((sum,item)=>sum+Number(item.total||0),0);
  const maximumTotal=rows.length*(Number(caCount)*20+50);
  const average=rows.length?Math.round(total/rows.length*100)/100:null;
  return {subjectsOffered:rows.length,subjectsWithResults:rows.length,overallTotal:total,maximumTotal,average,grade:average>=80?'A':average>=70?'B':average>=60?'C':'D',passed:rows.filter(item=>item.total>=40).length,failed:rows.filter(item=>item.total<40).length};
};
const twoCaSubjects=subjects.map(({ca3,...item})=>({...item,total:item.ca1+item.ca2+item.exam}));
const cases=[
  {designId:'classic-green-sample',file:'fake-school-classic-green-photo-2cas.pdf',data:{...base,summary:summaryFor(twoCaSubjects,2),student:{...base.student,photoUrl},subjects:twoCaSubjects,development:developmentFor('comingKings')},ca3:false,photo:true},
  {designId:'classic-green-sample',file:'fake-school-classic-green-no-photo-2cas.pdf',data:{...base,summary:summaryFor(twoCaSubjects),student:{...base.student,photoUrl:null},subjects:twoCaSubjects,development:developmentFor('comingKings')},ca3:false,photo:false},
  {designId:'classic-blue-sample',file:'fake-school-classic-blue-photo-3cas.pdf',data:{...base,summary:summaryFor(subjects,3),student:{...base.student,photoUrl},subjects,development:developmentFor('citadelDemo')},ca3:true,photo:true},
  {designId:'classic-blue-sample',file:'fake-school-classic-blue-no-photo-3cas.pdf',data:{...base,summary:summaryFor(subjects),student:{...base.student,photoUrl:null},subjects,development:developmentFor('citadelDemo')},ca3:true,photo:false},
  {designId:'classic-green-sample',file:'fake-school-classic-green-edge-cases.pdf',data:{...base,summary:summaryFor(Array.from({length:18},(_,i)=>({...subjects[i%subjects.length],id:'edge-'+i})),2),student:{...base.student,name:'A Very Long Student Name That Tests Report Card Width And Wrapping',photoUrl:null},subjects:Array.from({length:18},(_,i)=>({...subjects[i%subjects.length],id:'edge-'+i,subject:['Advanced Mathematics and Quantitative Reasoning','English Language and Literature','Basic Science and Technology','Civic and Social Responsibility'][i%4]+' '+(i+1)})),development:developmentFor('comingKings',true)},ca3:false,photo:false},
  {designId:'classic-blue-sample',file:'fake-school-classic-blue-edge-cases.pdf',data:{...base,summary:summaryFor(Array.from({length:18},(_,i)=>({...subjects[i%subjects.length],id:'edge-'+i})),3),student:{...base.student,name:'A Very Long Student Name That Tests Report Card Width And Wrapping',photoUrl:null},subjects:Array.from({length:18},(_,i)=>({...subjects[i%subjects.length],id:'edge-'+i,subject:['Advanced Mathematics and Quantitative Reasoning','English Language and Literature','Basic Science and Technology','Civic and Social Responsibility'][i%4]+' '+(i+1)})),development:developmentFor('citadelDemo',true)},ca3:true,photo:false},
];
for(const item of cases){
  const settings=defaultReportCardSettings(['Nursery','Primary','JSS','SSS']);
  settings.designByLevel.jss=item.designId;
  settings.show.photo=item.photo;
  settings.show.ca3Column=item.ca3;
  settings.show.verificationQr=true;
  const template=buildReportTemplate(settings,'JSS');
  template.page={...template.page,margin:26};
  const pdfPath=join(outputDir,item.file);
  const blob=await generatePdfBlob(template,[item.data]);
  await writeFile(pdfPath,new Uint8Array(await blob.arrayBuffer()));
  const info=execFileSync('pdfinfo',[pdfPath],{encoding:'utf8'});
  const pages=Number(info.match(/^Pages:\s+(\d+)/m)?.[1]||0);
  const sizeBytes=(await stat(pdfPath)).size;
  const prefix=pdfPath.replace(/\.pdf$/,'');
  execFileSync('pdftoppm',['-f','1','-l',String(Math.min(pages,2)),'-png','-r','120',pdfPath,prefix]);
  if(!pages||!sizeBytes)throw new Error('Empty sample PDF: '+item.file);
  console.log(item.file+': '+pages+' page(s), '+sizeBytes+' bytes');
}
await vite.close();
