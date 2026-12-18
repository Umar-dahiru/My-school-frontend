export default {
  id:'nursery-ratings',
  name:'Nursery Ratings',
  description:'A friendly early-years report focused on growth, learning areas and descriptive ratings rather than numeric scores.',
  levels:['nursery'],
  thumbnail:null,
  fontFamily:'Helvetica',
  theme:{accent:'#267A62',accent2:'#8BBFA8',headerFill:'#E7F3ED',zebra:'#F2F8F4',border:'#C6DED1',ink:'#244238',muted:'#668075',pageBg:'#FFFFFF',radius:10,density:'normal'},
  blockVariants:{header:'nursery-pill',info:'tinted-photo-band',summary:'hidden',table:'learning-areas',ratings:'text',comments:'tinted-cards',signatures:'stamp-qr',footer:'key-line'},
  pageDecor:{border:'none',watermark:false,bottomBand:false},
  photo:{size:64},
  defaultSections:['header','student-info','results','attendance','summary','grade-key','school-summary','affective-assessment','psychomotor-assessment','comments','footer'],
};