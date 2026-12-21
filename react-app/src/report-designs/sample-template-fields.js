// Explicit data contracts for the two approved sample layouts.
// These IDs will be used by the sample template definitions in Step 6.
export const SAMPLE_TEMPLATE_TRAITS = {
  comingKings: {
    affective: ['punctuality','neatness','cooperation','responsibility'],
    psychomotor: ['handwriting','communication','sports','creativity'],
    labels: { sports: 'Sports' },
  },
  comingKingsOriginal: {
    affective: ['punctuality','neatness','cooperation','responsibility'],
    psychomotor: ['handwriting','communication','sports','creativity'],
    labels: { sports: 'Sports' },
  },
  citadelOriginal: {
    affective: ['punctuality','neatness','honesty','self_control','reliability','politeness'],
    psychomotor: ['handwriting','crafts','drawing','sports'],
  },
  citadelDemo: {
    affective: ['punctuality','neatness','honesty','self_control','reliability','politeness'],
    psychomotor: ['handwriting','crafts','drawing','sports'],
  },
};

export const SAMPLE_TEMPLATE_FIELDS = {
  comingKings: [
    'school.name','school.motto','school.address','school.phone','school.email','school.logoUrl',
    'academic.session','academic.term','academic.reportTitle',
    'student.name','student.admissionNo','student.className','student.gender','student.photoUrl',
    'attendance.daysPresent','attendance.daysAbsent',
    'subjects.subject','subjects.ca1','subjects.ca2','subjects.ca3','subjects.exam','subjects.total','subjects.grade','subjects.remark','subjects.gradeColor',
    'summary.totalScoreObtained','summary.totalPossibleScore','summary.studentAverage','summary.classAverage','summary.positionInClass',
    'developmentSettings.affectiveTraits','developmentSettings.psychomotorTraits','development.ratings','developmentSettings.ratingScale',
    'comments.classTeacher','comments.principal',
    'promotionDetails.status','promotionDetails.promotedToClass',
    'signatures.classTeacherName','signatures.classTeacherImage','signatures.principalName','signatures.principalImage',
    'nextTerm.begins','nextTerm.fees',
  ],
  comingKingsOriginal: [
    'school.name','school.motto','school.address','school.phone','school.email','school.logoUrl',
    'academic.session','academic.term','academic.reportTitle',
    'student.name','student.admissionNo','student.className','student.gender','student.photoUrl',
    'attendance.daysPresent','attendance.daysAbsent',
    'subjects.subject','subjects.ca1','subjects.ca2','subjects.ca3','subjects.exam','subjects.total','subjects.grade','subjects.remark','subjects.gradeColor',
    'summary.totalScoreObtained','summary.totalPossibleScore','summary.studentAverage','summary.classAverage','summary.positionInClass',
    'developmentSettings.affectiveTraits','developmentSettings.psychomotorTraits','development.ratings','developmentSettings.ratingScale',
    'comments.classTeacher','comments.principal',
    'promotionDetails.status','promotionDetails.promotedToClass',
    'signatures.classTeacherName','signatures.classTeacherImage','signatures.principalName','signatures.principalImage',
    'nextTerm.begins','nextTerm.fees',
  ],
  citadelOriginal: [
    'school.name','school.motto','school.address','school.phone','school.email','school.logoUrl',
    'academic.session','academic.term','academic.reportTitle',
    'student.name','student.admissionNo','student.className','student.gender','student.photoUrl',
    'attendance.daysPresent','attendance.daysAbsent',
    'subjects.subject','subjects.ca1','subjects.ca2','subjects.ca3','subjects.exam','subjects.total','subjects.grade','subjects.remark','subjects.gradeColor',
    'summary.totalScoreObtained','summary.totalPossibleScore','summary.studentAverage','summary.classAverage','summary.positionInClass',
    'developmentSettings.affectiveTraits','developmentSettings.psychomotorTraits','development.ratings','developmentSettings.ratingScale',
    'comments.classTeacher','comments.principal',
    'promotionDetails.status','promotionDetails.promotedToClass',
    'signatures.classTeacherName','signatures.classTeacherImage','signatures.principalName','signatures.principalImage',
    'nextTerm.begins','nextTerm.fees',
    'grading.gradeKey',
  ],
  citadelDemo: [
    'school.name','school.motto','school.address','school.phone','school.email','school.logoUrl',
    'academic.session','academic.term','academic.reportTitle',
    'student.name','student.admissionNo','student.className','student.gender','student.photoUrl',
    'attendance.daysPresent','attendance.daysAbsent',
    'subjects.subject','subjects.ca1','subjects.ca2','subjects.ca3','subjects.exam','subjects.total','subjects.grade','subjects.remark','subjects.gradeColor',
    'summary.totalScoreObtained','summary.totalPossibleScore','summary.studentAverage','summary.classAverage','summary.positionInClass',
    'developmentSettings.affectiveTraits','developmentSettings.psychomotorTraits','development.ratings','developmentSettings.ratingScale',
    'grading.gradeKey',
    'comments.classTeacher','comments.principal',
    'promotionDetails.status','promotionDetails.promotedToClass',
    'nextTerm.begins','nextTerm.fees',
  ],
};

export function hasTemplateField(templateFields, field) {
  return Array.isArray(templateFields) && templateFields.includes(field);
}
