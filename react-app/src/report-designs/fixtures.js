const subjectNames=['English Language','Mathematics','Basic Science','Social Studies','Computer Studies','Civic Education','Agricultural Science','Creative Arts','Physical Education','Home Economics','History','French','Business Studies','Literature','Geography'];
const makeSubject=(index,{incomplete=false}={})=>({
  id:'subject-'+index,subject:subjectNames[index%subjectNames.length],ca1:incomplete?null:8,ca2:incomplete?null:9,ca3:incomplete?null:8,
  exam:incomplete?null:60,total:incomplete?null:85,grade:incomplete?null:'A',remark:incomplete?null:'Excellent',
});
const development={
  settings:{ratingScale:[{score:5,label:'Excellent'},{score:4,label:'Very Good'},{score:3,label:'Good'},{score:2,label:'Fair'},{score:1,label:'Needs Improvement'}],
    affectiveTraits:[{id:'punctuality',label:'Punctuality'},{id:'cooperation',label:'Cooperation'}],
    psychomotorTraits:[{id:'handwriting',label:'Handwriting'},{id:'sports',label:'Sports'}]},
  ratings:{affective:{punctuality:5,cooperation:4},psychomotor:{handwriting:4,sports:5}},
};
const base={
  school:{name:'NEXTECH SAMPLE SCHOOL',motto:'Learning with purpose',address:'Jos, Plateau State, Nigeria'},
  student:{id:'sample-student',name:'Amina Bello',admissionNo:'SAMPLE-001',gender:'Female',className:'Primary 4',level:'Primary'},
  term:'First Term',session:'2026-2027',dateIssued:'2026-12-18',
  attendance:{opened:60,present:58,late:1,absent:2,percent:96.7,status:'Satisfactory'},
  summary:{subjectsOffered:10,subjectsWithResults:10,passed:10,failed:0,overallTotal:850,maximumTotal:1000,average:85,grade:'A'},
  classPosition:3,classSize:28,promotion:'Promoted',
  gradeKey:[{range:'80-100',grade:'A',label:'Excellent'},{range:'70-79',grade:'B',label:'Very Good'},{range:'60-69',grade:'C',label:'Good'},{range:'50-59',grade:'D',label:'Credit'},{range:'40-49',grade:'E',label:'Pass'},{range:'0-39',grade:'F',label:'Fail'}],
  development,teacherComment:'A promising learner.',headTeacherComment:'Keep up the good work.',principalComment:'Well done.',
};
export function createReportDesignFixtures(){
  const tenSubjects={...base,subjects:Array.from({length:10},(_,index)=>makeSubject(index))};
  const fourteenWithThreeEmpty={...base,subjects:Array.from({length:14},(_,index)=>makeSubject(index,{incomplete:index>=11})),summary:{...base.summary,subjectsOffered:14,subjectsWithResults:11}};
  const fifteenSubjects={...base,development:null,subjects:Array.from({length:15},(_,index)=>makeSubject(index)),summary:{...base.summary,subjectsOffered:15,subjectsWithResults:15}};
  const fifteenWithDomains={...fifteenSubjects,development};
  const nursery={
    ...base,student:{...base.student,className:'Nursery 2',level:'Nursery'},subjects:[],
    learningAreas:[
      {id:'la1',learningArea:'Language and Literacy',grade:'A',remark:'Excellent'},
      {id:'la2',learningArea:'Numeracy',grade:'A',remark:'Very Good'},
      {id:'la3',learningArea:'Creative Expression',grade:'B',remark:'Good'},
      {id:'la4',learningArea:'Physical Development',grade:'A',remark:'Excellent'},
    ],
  };
  const longName={...tenSubjects,student:{...base.student,name:'A very long student name for report card layout verification'}};
  const missingImages={...tenSubjects,school:{...base.school,logo:null},student:{...base.student,photoUrl:null}};
  const incompleteResults={...base,subjects:Array.from({length:10},(_,index)=>makeSubject(index,{incomplete:index%2===0})),summary:{...base.summary,subjectsWithResults:5,overallTotal:'Pending',average:'Pending',grade:'Pending'}};
  const eighteenSubjects={...base,subjects:Array.from({length:18},(_,index)=>makeSubject(index)),summary:{...base.summary,subjectsOffered:18,subjectsWithResults:18,passed:18,failed:0,overallTotal:18*85,maximumTotal:18*100,average:85}};
  const missingCommentsAndSignatures={...tenSubjects,teacherComment:'',headTeacherComment:'',principalComment:'',signatures:{teacherName:'',principalName:'',teacherImage:null,principalImage:null}};
  return {tenSubjects,fourteenWithThreeEmpty,fifteenSubjects,fifteenWithDomains,nursery,longName,missingImages,incompleteResults,eighteenSubjects,missingCommentsAndSignatures};
}
