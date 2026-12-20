export default {
  id:'classic-green',
  name:'Classic Green (Legacy)',
  description:'Approved traditional report card with a centred school header, green title bar and balanced summary tables.',
  levels:['nursery','primary','jss','sss'],
  supports:['photo','verificationQr','stamp','watermark','pageBorder','attendance','resultSummary','gradeKey','schoolSummary','affective','psychomotor','comments','nextTermAndFees','position','promotion','classSize','classAverage','subjectPosition','remarkColumn','ca3Column'],
  thumbnail:null,
  fontFamily:'Helvetica',
  theme:{accent:'#1B7A66',accent2:'#0F4C40',headerFill:'#1B7A66',zebra:'#F4FAF8',border:'#B7D0C6',ink:'#1F2D28',muted:'#5A6F66',pageBg:'#FFFFFF',radius:5,density:'normal'},
  blockVariants:{header:'classic',info:'grid',summary:'tables',table:'zebra',ratings:'text',comments:'boxed',signatures:'line',footer:'rule'},
  pageDecor:{border:'none',watermark:true,bottomBand:false},
  photo:{size:0},
  defaultSections:['header','student-info','results','attendance','summary','grade-key','school-summary','affective-assessment','psychomotor-assessment','comments','footer'],
};