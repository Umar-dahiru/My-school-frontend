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
const photoUrl='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAHgAAACWCAIAAACaSNt3AAAFVElEQVR4nO2dP2gdRxCHR8YQSOEihSGty6iJcVCXTknjTgRBikCMS4OU0oZAMDY4ZRRIGSJIIRBBXRpbnRpjHKLGKdUKVKhQIVCXYuA43t3t7e3N/Gb2vfkqCd3em/30u7k/ujutXV5dU6DPLesCVoUQDSJEgwjRIEI0iNuTlr66vlGqo1LufPxR5pK5okNxL6wlR/e46FA8So7ukR4dlvNJu0ol2o/lzS8+Sy9w/P4/TCVprq5vhnK9NnQK7sHyqN8uHoz3uvYousBvF0PjE0RbWRZR3MZKd9e1oxMWcctK6yyjJ9H4OAN04KO9EGr7RGNCZx5tY9HI+du6thSNn7mhazPRVnO2+lwb0bZbscmnG4g23y+Z1IAW7cEyA67E/vBuRYCK9hNnBllPJBoETrS3ODOwqiLRIECifcaZwdQWiQaBEO05zgygwkg0iBANIkSDUBftv0Ez2nVGokGEaBC6oo9/+k51/bKoVhuJBqEouq44M3o1T7vjv4CnDx8Q0c9//zO0wN6jr7RrYHb/eDP0Iy5SlWgdILRE19g3GKXKI9EgQjSIEA0iRIMI0SBCNIgQDSJEg/Aoemf/eGf/2Gq4ElqiN5//WTawcVQma+ZwmlF5Gl+JXrAzVdbM4ar4Er3EKIou2AZ//X4z8W3DyenZyelZ8fAESn2DtB/obF8J+/TuJ5mjeJNPaGLLX35+r2z4AucXl83XgqIXHuhUf3K2cZ0vepST07MhywU0omXj7O7J2an0Ng3/6N9Ao9b1ZNGuE3I3qXvXgApRN6KLzkSwQRMqB5X16EobNFUnul5wotef7ME+Kx9YVfUlWrZBw6hJdL0NmuoSXTXq996J0851RW0E/ZawD7/tSq1q/hUP1T1h9dc6GiqKM1Utui5CNAi0aD+nLeBKPCb68Ojd4dE72zWI41H0UmIg2kP3wNfgMdHbWxtEVLzt80BeiR9sRI8Gqth1jmWTTcpjopnGdabuZklvWWYsX9SdczretjxkMGeZBlicF07BvV9U2t7aaDyORttnlhnjV89PusY0JDrfL7I7V5boNp4DO4rxzhAZMdvjd/ujDsz8zc+S7EWTvgVzy+RENGm68GCZ/IgmHSNOLJMr0STtxY9l8iaa5Oy4skwORZOEI2+WyadoIlp/std+tCSf84tLh5bJ+Zkhu858+KXsFwPDtWhmVLdzxUwFopkqbCZw2qOXjxANwnXr+PaXo6lDDn7Y0qhkPi7+5+wCXz9+SUT//vWqbPj9b54R0evff5SsaTroR5TzYb9MsWWGXTNWxt2JbvtlZlpm2q4ZsHFHoruKScgy03VNQN0uRPcqJlHLTK9rgug2Fj2kmBQsM0OuSVm35aMVCcuUNFJMep3pemQBJTp/Sto9uheNaBskelJwpHI9aT2AaKuLLpjDfNcFa9B2rSu6uPo5rovHqrpWFD2z7jJfM7cGPddaO0PBijN3j4IHLSL7RsTOUDYXOQZlDw01ci0vWqPKtEeNA3DxWQiL1utxQzY1LDOyc5EUrX2E1HWqZ5kRnFFlf8pqm9W2LIuYaNh1A/YLsyw1L5nDO+TVGRMKDviW58UodSEgeunjTBJzjESDmCt6FeLMzJxpJBrELNGrE2dmznwj0SBCNIhy0avWN5jiWUeiQYRoECEaRIgGUSh6NfeETNncI9EgQjSIEA2iR/TCnwaCAroOI9Eg+kVHqOfQay8SDWJQdIS6jCFvqUSH66kkjI20jnCdT9pVzw00vXTvqlnZs/DuzTQ5ccx9uwGvy/x5fG/kb/HTXiMRnYRKJcThHYgQDaJc9NuDF4J11ELxrCPRIP4HX3n1iRlduDYAAAAASUVORK5CYII=';
const subjects=[
  ['English Language',18,17,16,42],['Mathematics',19,18,17,40],['Basic Science',17,16,18,41],
  ['Social Studies',16,18,17,39],['Computer Studies',19,17,18,40],['Civic Education',18,18,17,38],
  ['Agricultural Science',17,16,18,40],['Creative Arts',19,18,18,39],['Business Studies',16,17,18,42],
  ['Physical Education',18,19,17,41],
  ['History',17,18,16,40],['French',18,17,18,39],
].map(([subject,ca1,ca2,ca3,exam],index)=>({id:'fake-'+index,subject,ca1,ca2,ca3,exam,total:ca1+ca2+ca3+exam,grade:'A',remark:'Excellent'}));
const base={
  school:{name:'Fake School',motto:'Knowledge, Integrity and Excellence',address:'Zaria, Kaduna State, Nigeria',phone:'0803 000 0000',email:'info@fakeschool.example',logoUrl:'data:image/png;base64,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'},
  student:{id:'FAKE-001',name:'Aisha Ibrahim',admissionNo:'FS/JSS1/2026/001',gender:'Female',className:'JSS 1',level:'JSS'},
  term:'First Term',session:'2026/2027',dateIssued:'20 December 2026',reportTitle:'STUDENT PERFORMANCE REPORT',
  attendance:{opened:60, present:57,late:1,absent:2,percent:95,status:'Good'},
  period:{schoolCloses:'18 December 2026',nextTermBegins:'12 January 2027'},
  fees:{JSS:{amount:25000,note:'Pay at the school accounts office.'}},
  summary:{subjectsOffered:10,subjectsWithResults:10,overallTotal:subjects.reduce((sum,item)=>sum+item.total,0),maximumTotal:1000,average:92.7,cumulativeAverage:88.6,grade:'A',passed:10,failed:0},
  classPosition:4,classSize:32,promotion:'Promoted',nextTermBegins:'12 January 2027',
  gradeKey:[{range:'80-100',grade:'A',label:'Excellent'},{range:'70-79',grade:'B',label:'Very Good'},{range:'60-69',grade:'C',label:'Good'},{range:'50-59',grade:'D',label:'Pass'},{range:'0-49',grade:'F',label:'Fail'}],
  teacherComment:'Aisha is a diligent learner who participates actively and completes her assignments on time.',
  headTeacherComment:'A very good performance. Keep working hard.',
  principalComment:'Excellent effort. Continue to aim higher.',
  signatures:{teacherName:'Mr. Musa Bello',principalName:'Mrs. Amina Yusuf',teacherImage:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAPAAAAA8CAYAAABYfzddAAACtElEQVR4nO3cQXKCQBCF4TGVU7jO2rt4Uu/iOmuvYRYpqtACYaB7htf9f7tUojDT/UYwwOn5fBYAmr567wCA7QgwIIwAA8IIMCCMAAPCCDAgjAADwggwIIwAA8IIMCCMAAPCCDAgjAADwggwIIwAA8IIMCCMAEPa+XJN/USKU/Ynckw1wON+O/XYFyxbE9hM9Usd4LWrd6aGOLJxvaZqsvT7iFIGeG2hvRvifQHJ0nS1auuQKcjpAryluFYNUXu+Fr351tg69y0W3yPUJ1WA9xR1b0PUvD7TJ8gnFvNgOZdLC3CPWqUJsMenqOfhXPYQewVvz8I99/qetUoRYOsJri3q1u1mDbHXuLd891GzDz3qlSrALb6IGrNeLLKEuFe9xo5wyL5G+AB7NsPUtjybLkOAW9dr/LPVNluGOHSAI316ZQhxxHqV4juWsJdSRmqGsaiXDkar13gMnjULG+BBhGYopV1D9BalXqW0GUvIAEc93Iw2nkGGBclrjOECHLkZSvFviJ6iLlADj5qFCnC086glEUIcYQxLPE9/QgV4ED28Uc6HMy24XuMLE+Co571zWo7TY5HIFN53lvPZ7P/AnrfO0Qx+8zml57XJ6qzrNRtgi6uKWtwwn7kZSvG9ztvjGm/qZTv+yQBb3EGz9vV7HmmTvRkGvW67qw0z9fpnOQ8fP4FrNtK6iWiGVz3vdX5/j6n3oV6vrObj4znwmo14FIZnH21zlEfPeN+hFYXF/C9+idXrwW9HfPqBgtpF99PfWe0PtZq3N8RV30L3eggbD3+rxwKoY0+IQ99OmB0Ln46tISbAwEFsOd0gwICwMJdSAhl9W7/h+XL9tX5PwMPjfvvpvQ97cQgNCOMQGhBGgAFhBBgQRoABYQQYEEaAAWEEGBBGgAFhBBgQRoABYQQYEEaAAWF/KsdL2VbozA4AAAAASUVORK5CYII=',principalImage:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAPAAAAA8CAYAAABYfzddAAACr0lEQVR4nO3cS3LqMBCF4SaVVTDOmL2wUvbCOONsgwxSVAgxtvVoSaf1f7NbdWOQu48sMPLhdrsZAE1vvd8AgHwEGBBGgAFhBBgQRoABYQQYEEaAAWEEGBBGgAFhBBgQRoABYQQYEEaAAWEEGBBGgAFhBBgQRoDh6ng688QIRwe1J3IcT+fb1/Vy6P0+sGwrsNSuruEDTEPoeKzVUl2Wakn9ygwd4J4NQbOl2apV6f/HsiEDnFPcmg2x93Mbjfej5Nx7BXmWCXi4AJcWtEUzcfX4VeNc1DqfeybeaPUaKsAehUxdzqW89uxBrj3+0pXX1t9FrNcwAfY4uWvHzA1tymtE1mLp++q4JbWLVq8hAux5UteWVS0miohajNfz7kOkeg0VYO+T6XkPOVJTbGlZr8d/t77SK+ge4FbN0EKUplgTaYwRxtL1p5TRfman2gQ5Iow1whi6BTjC7Lcm2uRkFnNM995THVv3zQzRwhttPHfRJ1wzzRB3CbDiicoRcZwRw/s4JrWadb0CR2wGM+2GWBLpi8ZXVMfWPMARGnoP1YZ4Nku9zDQ/Dze9jTTD56hnLa5eXvdLZ66XWZsxl9ZuMcAeOzlmbAYz/5+I7tF6U4g677HX/HXg7gDnHHzpeLM1g5nfVsetY+W+7uz1Mqu7cvLc2rh7CU0zlFHYJln6OtHUCLH3+Uz6DJy6XqcZ/uo5CW7Vjlr9N+KDCp5lf4lFQ+QZ4WrYYodWFL2fDrOlyrfQNESa1D2v3t9gU6N1I0y6r1S/jURD7DPj41+UjTTpPuq+nXBmrFy0jPiwQwIMZPB82EAKAgwI676dEEC+99oHPJ7On7WPCXj4ul4+er+HUiyhAWEsoQFhBBgQRoABYQQYEEaAAWEEGBBGgAFhBBgQRoABYQQYEEaAAWEEGBD2DQiIST2anW+mAAAAAElFTkSuQmCC'},
  verifyUrl:'https://nextech.example/verify/FAKE-001',
};
const ratingScale=[{score:5,label:'Excellent'},{score:4,label:'Very Good'},{score:3,label:'Good'},{score:2,label:'Fair'},{score:1,label:'Poor'}];
const traitLabels={punctuality:'Punctuality',neatness:'Neatness',honesty:'Honesty',cooperation:'Cooperation',self_control:'Self-control',reliability:'Reliability',politeness:'Politeness',responsibility:'Responsibility',handwriting:'Handwriting',drawing:'Drawing and painting',crafts:'Crafts',sports:'Games/Sports',communication:'Communication',creativity:'Creativity'};
function developmentFor(key,missing=false){
  const map=SAMPLE_TEMPLATE_TRAITS[key];
  const affectiveTraits=map.affective.map(id=>({id,label:traitLabels[id]}));
  const psychomotorTraits=map.psychomotor.map(id=>({id,label:(key==='comingKings'||key==='comingKingsOriginal')&&id==='sports'?'Sports':traitLabels[id]}));
  const ratings=ids=>Object.fromEntries(ids.map((id,index)=>[id,missing?null:([5,4,5,4,3,5,4,5][index%8])]));
  return {settings:{affectiveTraits,psychomotorTraits,ratingScale},ratings:{affective:ratings(map.affective),psychomotor:ratings(map.psychomotor)}};
}
const summaryFor=(rows,caCount)=>{
  const total=rows.reduce((sum,item)=>sum+Number(item.total||0),0);
  const maximumTotal=rows.length*(Number(caCount)*20+50);
  const average=maximumTotal?Math.round(total/maximumTotal*10000)/100:null;
  return {subjectsOffered:rows.length,subjectsWithResults:rows.length,overallTotal:total,maximumTotal,average,cumulativeAverage:base.summary.cumulativeAverage,grade:average>=80?'A':average>=70?'B':average>=60?'C':'D',passed:rows.filter(item=>item.total>=40).length,failed:rows.filter(item=>item.total<40).length};
};
const twoCaSubjects=subjects.map(({ca3,...item})=>({...item,total:item.ca1+item.ca2+item.exam}));
const makeEdgeSubjects=()=>Array.from({length:18},(_,i)=>({...subjects[i%subjects.length],id:'edge-'+i,subject:['Advanced Mathematics and Quantitative Reasoning','English Language and Literature','Basic Science and Technology','Civic and Social Responsibility'][i%4]+' '+(i+1)}));
const sampleIds=['classic-green-sample','classic-blue-sample','coming-kings-original-sample','citadel-original-sample'];
const cases=[
  ...sampleIds.flatMap((designId,index)=>{
    const ca3=index%2===1;
    const photoData={...base,summary:summaryFor(ca3?subjects:twoCaSubjects,ca3?3:2),subjects:ca3?subjects:twoCaSubjects,development:developmentFor(index===0?'comingKings':index===1?'citadelDemo':index===2?'comingKingsOriginal':'citadelOriginal')};
    return [
      {designId,file:'fake-school-'+designId+'-photo.pdf',data:{...photoData,student:{...base.student,photoUrl}},ca3,photo:true},
      {designId,file:'fake-school-'+designId+'-no-photo.pdf',data:{...photoData,student:{...base.student,photoUrl:null}},ca3,photo:false},
    ];
  }),
  ...sampleIds.map((designId,index)=>{
    const ca3=index%2===1;
    const rows=[...subjects,...subjects.slice(0,2).map((item,index)=>({...item,id:'fourteen-extra-'+index,subject:['Music','Home Economics'][index]}))].map(item=>({...item,total:item.ca1+item.ca2+(ca3?item.ca3:0)+item.exam}));
    return {designId,file:'fake-school-'+designId+'-14-subjects.pdf',data:{...base,summary:summaryFor(rows,ca3?3:2),subjects:rows.map(item=>ca3?item:(({ca3:ignored,...rest})=>rest)(item)),development:developmentFor(index===0||index===2?'comingKings':'citadelDemo')},ca3,photo:false};
  }),
  ...sampleIds.map((designId,index)=>{
    const ca3=index%2===1;
    const rows=makeEdgeSubjects().map((item)=>({...item,total:item.ca1+item.ca2+(ca3?item.ca3:0)+item.exam}));
    return {designId,file:'fake-school-'+designId+'-edge-cases.pdf',data:{...base,summary:summaryFor(rows,ca3?3:2),student:{...base.student,name:'A Very Long Student Name That Tests Report Card Width And Wrapping',photoUrl:null},subjects:rows.map(item=>ca3?item:(({ca3:ignored,...rest})=>rest)(item)),development:developmentFor(index===0||index===2?'comingKings':'citadelDemo',true)},ca3,photo:false};
  }),
  ...sampleIds.flatMap((designId,index)=>{
    const ca3=index%2===1;
    const rows=ca3?subjects:twoCaSubjects;
    const common={...base,subjects:rows,summary:summaryFor(rows,ca3?3:2),student:{...base.student,photoUrl:null},development:developmentFor(index===0||index===2?'comingKings':'citadelDemo',true)};
    return [
      {designId,file:'fake-school-'+designId+'-missing-comments.pdf',data:{...common,teacherComment:'',headTeacherComment:'',principalComment:''},ca3,photo:false},
      {designId,file:'fake-school-'+designId+'-missing-signatures.pdf',data:{...common,signatures:{teacherName:'',principalName:'',teacherImage:null,principalImage:null}},ca3,photo:false},
      {designId,file:'fake-school-'+designId+'-missing-fees.pdf',data:{...common,fees:{JSS:{amount:null,note:''}}},ca3,photo:false},
    ];
  }),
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
  if((item.file.endsWith('-photo.pdf')||item.file.endsWith('-no-photo.pdf')||item.file.includes('-14-subjects.pdf'))&&pages!==1)throw new Error('Normal and 14-subject sample reports must fit on one A4 page: '+item.file+' ('+pages+' pages)');
  if(item.file.includes('-missing-')&&pages!==1)throw new Error('Missing-data sample report must fit on one A4 page: '+item.file+' ('+pages+' pages)');
  const grayscalePath=pdfPath.replace(/\.pdf$/,'-grayscale.pdf');
  execFileSync('gs',['-q','-dBATCH','-dNOPAUSE','-sDEVICE=pdfwrite','-sColorConversionStrategy=Gray','-dProcessColorModel=/DeviceGray','-dCompatibilityLevel=1.4','-dPDFSETTINGS=/prepress','-sOutputFile='+grayscalePath,pdfPath]);
  const grayscaleInfo=execFileSync('pdfinfo',[grayscalePath],{encoding:'utf8'});
  const grayscalePages=Number(grayscaleInfo.match(/^Pages:\s+(\d+)/m)?.[1]||0);
  const grayscaleText=execFileSync('pdftotext',[grayscalePath,'-'],{encoding:'utf8'});
  const colorText=execFileSync('pdftotext',[pdfPath,'-'],{encoding:'utf8'});
  const sortedWords=text=>(text.toLocaleLowerCase().match(/[\\p{L}\\p{N}]+(?:['’\\-][\\p{L}\\p{N}]+)*/gu)||[]).sort();
  const grayscaleWords=sortedWords(grayscaleText);
  const colorWords=sortedWords(colorText);
  const sameWords=grayscaleWords.length===colorWords.length&&grayscaleWords.every((word,index)=>word===colorWords[index]);
  if(grayscalePages!==pages||!sameWords)throw new Error('Grayscale conversion changed page count or extracted word content: '+item.file+'; color words='+colorWords.length+'; grayscale words='+grayscaleWords.length);
  execFileSync('pdftoppm',['-gray','-f','1','-l',String(Math.min(grayscalePages,2)),'-png','-r','120',grayscalePath,prefix+'-grayscale']);
  if(item.file.includes('-edge-cases.pdf')){
    if(pages!==2)throw new Error('18-subject sample report must use exactly two pages: '+item.file+' ('+pages+' pages)');
    const firstPage=execFileSync('pdftotext',['-f','1','-l','1',pdfPath,'-'],{encoding:'utf8'}).replace(/\s+/g,' ');
    const secondPage=execFileSync('pdftotext',['-f','2','-l','2',pdfPath,'-'],{encoding:'utf8'}).replace(/\s+/g,' ');
    if(!secondPage.includes('English Language and Literature 18'))throw new Error('Page two is missing the final subject row: '+item.file+'; extracted page two: '+secondPage.slice(0,2600));
    if(!secondPage.toLowerCase().includes('subject results')||!secondPage.toLowerCase().includes('ca1')||!secondPage.toLowerCase().includes('grade'))throw new Error('Page two is missing the repeated subject-table header: '+item.file+'; extracted page two: '+secondPage.slice(0,3000));
    const schoolSummaryOnPageOne=item.designId==='citadel-original-sample';
    if(schoolSummaryOnPageOne){
      if(!firstPage.includes('SCHOOL SUMMARY')||secondPage.includes('SCHOOL SUMMARY'))throw new Error('Navy Sidebar must place School Summary on page one below Key to Grades, not page two: '+item.file);
    }else if(!secondPage.includes('SCHOOL SUMMARY')){
      throw new Error('Page two is missing School Summary for this template: '+item.file);
    }
    if(!secondPage.includes('PSYCHOMOTOR DOMAIN')||!secondPage.includes('AFFECTIVE DOMAIN')||!secondPage.includes('PRINCIPAL COMMENT')||!secondPage.includes('CLASS TEACHER COMMENT'))throw new Error('Page two is missing development tables or comments: '+item.file);
  }
  const pdfText=execFileSync('pdftotext',[pdfPath,'-'],{encoding:'utf8'}).replace(/\s+/g,' ').toLowerCase();
  const layoutText=execFileSync('pdftotext',['-layout',pdfPath,'-'],{encoding:'utf8'});
  const layoutLines=layoutText.split(/\r?\n/);
  const feeLabelIndex=layoutLines.findIndex(line=>/next term fees/i.test(line));
  const feeValueLine=feeLabelIndex>=0?layoutLines.slice(feeLabelIndex+1).find(line=>line.trim()):'';
  const positionValue=item.data.classPosition==null?'':(typeof item.data.classPosition==='string'&&/out of|of \d/i.test(item.data.classPosition)?item.data.classPosition:(()=>{const number=Number(item.data.classPosition);const suffix=number%100>=11&&number%100<=13?'th':({1:'st',2:'nd',3:'rd'}[number%10]||'th');return number+suffix+' out of '+(item.data.classSize||'—')+' students';})());
  const requiredStudentDetails=[['student name',item.data.student?.name],['admission number',item.data.student?.admissionNo],['gender',item.data.student?.gender],['class/section',item.data.student?.className || item.data.student?.class],['education level',item.data.student?.level || item.data.student?.educationLevel],['class position',positionValue],['promotion',item.data.promotion]];
  for(const [label,value] of requiredStudentDetails){const expected=String(value ?? '').replace(/\s+/g,' ').trim().toLowerCase();if(!expected||!pdfText.includes(expected))throw new Error('Student '+label+' missing from PDF text: '+item.file+'; expected='+JSON.stringify(value));}
  if(pdfText.includes('cumulative average'))throw new Error('Cumulative average must remain hidden: '+item.file);
  if(settings.show.verificationQr&&!pdfText.includes('scan to verify'))throw new Error('Enabled QR caption missing from sample template signature row: '+item.file);
  if(!pdfText.includes('school summary')||!pdfText.includes('term closes')||!pdfText.includes('next term begins')||!pdfText.includes('next term fees'))throw new Error('School summary is missing a required date or fee cell: '+item.file);
  if((pdfText.match(/next term begins/g)||[]).length!==1)throw new Error('Next term begins must appear only in School Summary, not the footer: '+item.file);
  if(pdfText.indexOf('school summary')>pdfText.indexOf('principal comment'))throw new Error('School Summary must appear above the comment panels: '+item.file);
  if(!item.file.includes('missing-fees')&&(!pdfText.includes('25,000')||!pdfText.includes('fee notes')))throw new Error('Fixture fee amount and fee note did not reach the school summary: '+item.file);
  if(item.file.includes('missing-comments')&&(!pdfText.includes('principal comment')||!pdfText.includes('class teacher comment')||pdfText.includes('excellent effort. continue to aim higher.')||pdfText.includes('aisha is a diligent learner')||!pdfText.includes('mrs. amina yusuf')||!pdfText.includes('mr. musa bello')))throw new Error('Missing-comments fixture did not preserve signatures or still contains comment text: '+item.file);
  if(item.file.includes('missing-signatures')&&(!pdfText.includes('excellent effort. continue to aim higher.')||!pdfText.includes('aisha is a diligent learner')||pdfText.includes('mrs. amina yusuf')||pdfText.includes('mr. musa bello')))throw new Error('Missing-signatures fixture did not preserve comments or still contains signature names: '+item.file);
  if(item.file.includes('missing-fees')){const feeCellLine=item.file.includes('citadel-original-sample')?layoutLines.find(line=>/next term fees/i.test(line))||'':feeValueLine;if(pdfText.includes('25,000')||pdfText.includes('fee notes')||!feeCellLine.includes('—'))throw new Error('Missing-fees fixture did not show a dash in the next-term-fees cell: '+item.file);}
  console.log(item.file+': '+pages+' page(s), '+sizeBytes+' bytes');
}
await vite.close();
