export default {
  id:'modern-banner',
  name:'Modern Banner',
  description:'A contemporary primary and secondary report with a bold banner, student photo, stat strip and verification area.',
  levels:['primary','jss','sss'],
  supports:['photo','verificationQr','stamp','watermark','pageBorder','attendance','resultSummary','gradeKey','schoolSummary','affective','psychomotor','comments','nextTermAndFees','position','promotion','classSize','classAverage','subjectPosition','remarkColumn','ca3Column'],
  thumbnail:null,
  fontFamily:'Helvetica',
  theme:{accent:'#123F36',accent2:'#C49A42',headerFill:'#123F36',zebra:'#EEF5F2',border:'#C8D8D1',ink:'#18332C',muted:'#61766E',pageBg:'#FFFFFF',radius:8,density:'compact'},
  blockVariants:{header:'banner',info:'photo-card',summary:'stat-strip',table:'grade-pill',ratings:'text',comments:'tinted-cards',signatures:'stamp-qr',footer:'next-term-lines'},
  pageDecor:{border:'hatched',watermark:true,bottomBand:false},
  photo:{size:68},
  defaultSections:['header','student-info','attendance','summary','results','grade-key','school-summary','affective-assessment','psychomotor-assessment','comments','footer'],
};