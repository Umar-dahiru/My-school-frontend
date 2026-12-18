export default {
  id:'nigerian-dense',
  name:'Nigerian Dense',
  description:'A formal serif report sheet with detailed cognitive assessment columns and compact developmental ratings.',
  levels:['primary','jss','sss'],
  supports:['photo','stamp','watermark','pageBorder','attendance','resultSummary','gradeKey','schoolSummary','affective','psychomotor','comments','nextTermAndFees','position','promotion','classSize','classAverage','subjectPosition','remarkColumn','ca3Column'],
  thumbnail:null,
  fontFamily:'Times-Roman',
  theme:{accent:'#245746',accent2:'#A77C32',headerFill:'#245746',zebra:'#F3F6F3',border:'#AAB9B0',ink:'#202A24',muted:'#59675F',pageBg:'#FFFFFF',radius:1,density:'compact'},
  blockVariants:{header:'serif-centred',info:'dense-fields',summary:'compact-key',table:'cognitive',ratings:'dots',comments:'ruled',signatures:'image-or-line',footer:'date-line'},
  pageDecor:{border:'thin',watermark:false,bottomBand:false},
  photo:{size:52},
  defaultSections:['header','student-info','attendance','summary','results','grade-key','school-summary','affective-assessment','psychomotor-assessment','comments','footer'],
};