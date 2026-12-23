import { getReportDesign } from '../report-designs/registry.js';

export const REPORT_SHOW_GROUPS = [
  { title:'Student information', items:[['photo','Student photo'],['position','Position in class'],['promotion','Promotion decision'],['classSize','Class size']] },
  { title:'Results table', items:[['ca3Column','CA3 column'],['remarkColumn','Remark column'],['classAverage','Class average'],['subjectPosition','Subject position']] },
  { title:'Summaries', items:[['attendance','Attendance summary'],['resultSummary','Result summary'],['gradeKey','Grading key'],['schoolSummary','School dates and fees'],['nextTermAndFees','Next term and fees']] },
  { title:'Behaviour', items:[['affective','Affective traits'],['psychomotor','Psychomotor skills'],['comments','Comments and signatures']] },
  { title:'Extras', items:[['verificationQr','Verification QR'],['verificationPhoto','Photo on verification page'],['stamp','School stamp'],['watermark','Logo watermark'],['pageBorder','Page border']] },
];

export const REPORT_ACCENTS = ['#2f7a5f','#1d4ed8','#7c3aed','#be123c','#c2410c','#0f766e','#334155','#a16207'];
export const levelKey = level => { const value=String(level||'').toLowerCase(); if(/nursery|early[_\s-]*years|pre.?school|pre.?nursery/.test(value))return 'nursery'; if(/primary|elementary/.test(value))return 'primary'; if(/junior|jss/.test(value))return 'jss'; if(/senior|sss/.test(value))return 'sss'; return value.replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,''); };
export const defaultReportCardSettings = levels => ({
  version:1,
  designByLevel:Object.fromEntries(levels.map(level=>[levelKey(level),'classic-green-sample'])),
  look:{accent:'#2f7a5f',textSize:'normal'},
  show:{
    photo:true,verificationQr:true,verificationPhoto:false,stamp:false,watermark:false,pageBorder:false,
    attendance:true,resultSummary:true,gradeKey:true,schoolSummary:true,affective:true,psychomotor:true,
    comments:true,nextTermAndFees:true,position:true,promotion:true,classSize:true,classAverage:true,
    subjectPosition:true,remarkColumn:true,ca3Column:true,
  },
  footerText:'',
});

export function designAllowedForLevel(design, level) {
  const key=levelKey(level);
  return (design.levels||[]).some(item=>levelKey(item)===key) || (key!=='nursery' && design.id!=='nursery-ratings');
}
export function toggleSupportHint(design,key) {
  return (design.supports||[]).includes(key) ? '' : 'This design does not include this item.';
}

export function buildReportTemplate(settings, level) {
  const key=levelKey(level);
  const design=getReportDesign(settings.designByLevel?.[key] || 'classic-green-sample');
  const fixedLayout=design.sample===true;
  const show=settings.show||{};
  const sectionToggle={
    attendance:'attendance',
    summary:'resultSummary',
    'grade-key':'gradeKey',
    'school-summary':'schoolSummary',
    'affective-assessment':'affective',
    'psychomotor-assessment':'psychomotor',
    comments:'comments',
  };
  const definitions={
    header:{id:'header',type:'header',visible:true,locked:true},
    'student-info':{id:'student-info',type:'infoGrid',visible:true,locked:true,fields:['name','admissionNo','gender','class','level','position','promotion','classSize']},
    results:{id:'results',type:'table',visible:true,locked:true,columns:['no','subject','ca1','ca2','ca3','exam','total','grade','remark','classAverage','subjectPosition'].map(id=>({id,required:['subject','total','grade'].includes(id)}))},
    attendance:{id:'attendance',type:'keyValue',visible:true,title:'Attendance'},
    summary:{id:'summary',type:'keyValue',visible:true,title:'Result summary'},
    'grade-key':{id:'grade-key',type:'gradeKey',visible:true},
    'school-summary':{id:'school-summary',type:'keyValue',visible:true,title:'School summary'},
    'affective-assessment':{id:'affective-assessment',type:'keyValue',visible:true},
    'psychomotor-assessment':{id:'psychomotor-assessment',type:'keyValue',visible:true},
    comments:{id:'comments',type:'comments',visible:true},
    footer:{id:'footer',type:'footer',visible:true,locked:true,options:{keepEmpty:true}},
  };
  const sections=(design.defaultSections||[])
    .map(id=>id==='results-with-sidebar'?'results':id)
    .filter(id=>{
      if(!definitions[id])return false;
      if(fixedLayout)return true;
      if(id==='footer'&&show.nextTermAndFees===false)return false;
      const toggle=sectionToggle[id];
      return !toggle || ((design.supports||[]).includes(toggle) && show[toggle]!==false);
    })
    .map(id=>({...definitions[id]}));
  const info=sections.find(section=>section.id==='student-info');
  if(info&&!fixedLayout) info.fields=info.fields.filter(field=>{
    if(field==='position')return show.position!==false&&(design.supports||[]).includes('position');
    if(field==='promotion')return show.promotion!==false&&(design.supports||[]).includes('promotion');
    if(field==='classSize')return show.classSize!==false&&(design.supports||[]).includes('classSize');
    return true;
  });
  const table=sections.find(section=>section.id==='results');
  if(table&&!fixedLayout)table.columns=table.columns.filter(column=>{
    const setting={ca3:'ca3Column',remark:'remarkColumn',classAverage:'classAverage',subjectPosition:'subjectPosition'}[column.id];
    return !setting || (show[setting]!==false&&(design.supports||[]).includes(setting));
  });
  if(table&&design.id==='citadel-original-sample')table.columns=table.columns.filter(column=>!['classAverage','subjectPosition'].includes(column.id));
  const accent=design.sample?design.theme.accent:(settings.look?.accent||design.theme.accent);
  const theme={...design.theme,accent};
  if(design.id!=='nursery-ratings')theme.headerFill=accent;
  return {
    name:design.name,
    version:settings.version||1,
    designId:design.id,
    page:{size:'A4',margin:28,baseFont:settings.look?.textSize==='small'?9:settings.look?.textSize==='large'?11:10,fontFamily:design.fontFamily},
    theme,
    features:{
      showPhoto:show.photo!==false&&(design.supports||[]).includes('photo'),
      showQR:show.verificationQr===true&&(design.supports||[]).includes('verificationQr'),
      showPhotoPlaceholder:show.photo!==false&&(design.supports||[]).includes('photo'),
      showStamp:false,
      showWatermark:false,
      showPageBorder:false,
    },
    sections,
    footerText:settings.footerText || design.footerText || '',
    reportCardSettings:settings,
  };
}
