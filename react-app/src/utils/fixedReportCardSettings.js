import { getReportDesign } from '../report-designs/registry.js';

export const REPORT_SHOW_GROUPS = [
  { title:'Student information', items:[['photo','Photo'],['position','Position in class'],['promotion','Promotion'],['classSize','Class size']] },
  { title:'Results table', items:[['ca3Column','CA3 column'],['remarkColumn','Remark column'],['classAverage','Class average'],['subjectPosition','Position in subject']] },
  { title:'Summaries', items:[['attendance','Attendance'],['resultSummary','Result summary'],['gradeKey','Grading key'],['schoolSummary','School dates and fees'],['nextTermAndFees','Next term and fees']] },
  { title:'Behaviour', items:[['affective','Affective traits'],['psychomotor','Psychomotor skills'],['comments','Comments and signatures']] },
  { title:'Extras', items:[['verificationQr','Verification QR'],['stamp','School stamp'],['watermark','Logo watermark'],['pageBorder','Page border']] },
];

export const REPORT_ACCENTS = ['#2f7a5f','#1d4ed8','#7c3aed','#be123c','#c2410c','#0f766e','#334155','#a16207'];
export const defaultReportCardSettings = levels => ({
  version:1,
  designByLevel:Object.fromEntries(levels.map(level=>[levelKey(level),levelKey(level)==='nursery'?'nursery-ratings':'classic-green'])),
  look:{accent:'#2f7a5f',textSize:'normal'},
  show:{
    photo:true,verificationQr:false,stamp:false,watermark:false,pageBorder:false,
    attendance:true,resultSummary:true,gradeKey:true,schoolSummary:true,affective:true,psychomotor:true,
    comments:true,nextTermAndFees:true,position:true,promotion:true,classSize:true,classAverage:true,
    subjectPosition:true,remarkColumn:true,ca3Column:true,
  },
  footerText:'',
});
export const levelKey = level => String(level||'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');

export function designAllowedForLevel(design, level) {
  const key=levelKey(level);
  return (design.levels||[]).some(item=>levelKey(item)===key) || (design.levels||[]).includes(key);
}
export function toggleSupportHint(design,key) {
  return (design.supports||[]).includes(key) ? '' : 'Not available in this design.';
}
export function buildReportTemplate(settings, level, sampleData=null) {
  const key=levelKey(level);
  const design=getReportDesign(settings.designByLevel?.[key] || (key==='nursery'?'nursery-ratings':'classic-green'));
  const show=settings.show||{};
  const sectionToggle={
    attendance:'attendance',summary:'resultSummary','grade-key':'gradeKey','school-summary':'schoolSummary',
    'affective-assessment':'affective','psychomotor-assessment':'psychomotor',comments:'comments',footer:'nextTermAndFees',
  };
  const definitions={
    header:{id:'header',type:'header',visible:true,locked:true},
    'student-info':{id:'student-info',type:'infoGrid',visible:true,locked:true,fields:['name','admissionNo','gender','class','level','position','promotion','classSize','photo']},
    results:{id:'results',type:'table',visible:true,locked:true,columns:['no','subject','ca1','ca2','ca3','exam','total','grade','remark','classAverage','subjectPosition'].map(id=>({id,required:['subject','total','grade'].includes(id)}))},
    attendance:{id:'attendance',type:'keyValue',visible:true,title:'Attendance',fields:['opened','present','late','absent','percent','status']},
    summary:{id:'summary',type:'keyValue',visible:true,title:'Result Summary',fields:['subjectsOffered','subjectsWithResults','passed','failed','total','average','grade','position']},
    'grade-key':{id:'grade-key',type:'gradeKey',visible:true},
    'school-summary':{id:'school-summary',type:'keyValue',visible:true,title:'School Summary',fields:['schoolCloses','schoolFees','feesBalance']},
    'affective-assessment':{id:'affective-assessment',type:'keyValue',visible:true,fields:[]},
    'psychomotor-assessment':{id:'psychomotor-assessment',type:'keyValue',visible:true,fields:[]},
    comments:{id:'comments',type:'comments',visible:true,fields:['teacherComment','headTeacherComment','principalComment','teacherSignature','principalSignature']},
    footer:{id:'footer',type:'footer',visible:true,fields:['nextTermBegins','dateIssued'],options:{footerText:settings.footerText||''}},
  };
  const sections=(design.defaultSections||[]).filter(id=>!sectionToggle[id] || (design.supports.includes(sectionToggle[id]) && show[sectionToggle[id]]!==false)).map(id=>({...definitions[id]})).filter(Boolean);
  const info=sections.find(section=>section.id==='student-info');
  if(info) info.fields=info.fields.filter(field=>{
    if(field==='photo')return show.photo!==false&&design.supports.includes('photo');
    if(field==='position')return show.position!==false&&design.supports.includes('position');
    if(field==='promotion')return show.promotion!==false&&design.supports.includes('promotion');
    if(field==='classSize')return show.classSize!==false&&design.supports.includes('classSize');
    return true;
  });
  const table=sections.find(section=>section.type==='table');
  if(table)table.columns=table.columns.filter(column=>{
    if(column.id==='ca3')return show.ca3Column!==false&&design.supports.includes('ca3Column');
    if(column.id==='remark')return show.remarkColumn!==false&&design.supports.includes('remarkColumn');
    if(column.id==='classAverage')return show.classAverage!==false&&design.supports.includes('classAverage');
    if(column.id==='subjectPosition')return show.subjectPosition!==false&&design.supports.includes('subjectPosition');
    return true;
  });
  const theme={...design.theme,accent:settings.look?.accent||design.theme.accent};
  theme.headerFill=theme.headerFill===design.theme.accent?theme.accent:theme.headerFill;
  return {
    name:design.name,version:settings.version||1,designId:design.id,
    page:{size:'A4',margin:28,baseFont:settings.look?.textSize==='small'?9:settings.look?.textSize==='large'?11:10,fontFamily:design.fontFamily},
    theme,features:{
      showPhoto:show.photo!==false&&design.supports.includes('photo'),showQR:show.verificationQr===true&&design.supports.includes('verificationQr'),showStamp:show.stamp===true&&design.supports.includes('stamp'),
      showWatermark:show.watermark===true&&design.supports.includes('watermark'),showPageBorder:show.pageBorder===true&&design.supports.includes('pageBorder'),
    },
    sections,
    reportCardSettings:settings,
  };
}
