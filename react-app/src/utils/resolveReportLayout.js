const EMPTY = value => value === null || value === undefined || value === '';
const FIELD_VALUES = (field, data) => ({
  name:data.student?.name, admissionNo:data.student?.admissionNo, gender:data.student?.gender,
  class:data.student?.className, level:data.student?.level, position:data.classPosition,
  promotion:data.promotion, classSize:data.classSize, photo:data.student?.photoUrl,
  nextTermBegins:data.nextTermBegins, dateIssued:data.dateIssued, headTeacherComment:data.headTeacherComment,
  teacherSignature:data.signatures?.teacherImage, principalSignature:data.signatures?.principalImage,
  opened:data.attendance?.opened, present:data.attendance?.present, late:data.attendance?.late,
  absent:data.attendance?.absent, percent:data.attendance?.percent, status:data.attendance?.status,
  passed:data.summary?.passed, failed:data.summary?.failed, subjectsOffered:data.summary?.subjectsOffered,
  subjectsWithResults:data.summary?.subjectsWithResults, total:data.summary?.overallTotal,
  average:data.summary?.average, grade:data.summary?.grade, teacherComment:data.teacherComment,
  principalComment:data.principalComment,
}[field]);

const flatten = sections => (sections || []).flatMap(section =>
  section.type === 'row' ? (section.visible === false ? [] : section.children || []) : [section]
);

function hasDomain(template, data, domain) {
  const sections = flatten(template.sections);
  const configured = sections.some(section => section.visible !== false &&
    (section.id || '').toLowerCase().includes(domain));
  const development = data.development || data.developmentAssessment || {};
  const traits = development.settings?.[domain + 'Traits'] || development[domain + 'Traits'] ||
    data[domain + 'Traits'] || [];
  const ratings = development.ratings?.[domain] || data.ratings?.[domain] || data[domain] || {};
  const hasRatings = Object.keys(ratings || {}).some(key => ratings[key] !== null && ratings[key] !== undefined && ratings[key] !== '');
  return configured && traits.length > 0 && hasRatings;
}

export function resolveLayout(template, data, options = {}) {
  const contentWidth = options.availableWidth || 539;
  const subjectCount = data.subjects?.length || 0;
  const affective = hasDomain(template, data, 'affective');
  const psychomotor = hasDomain(template, data, 'psychomotor');
  const domains = Number(affective) + Number(psychomotor);
  const fixedHeight = 520 + (domains ? 48 : 0);
  const availableHeight = options.availableHeight || 786;
  const subjectSpace = Math.max(18 * subjectCount, availableHeight - fixedHeight);
  const rowHeight = Math.max(18, Math.min(subjectCount > 15 ? 18 : 24, subjectSpace / Math.max(1, subjectCount)));
  const tableFontSize = subjectCount > 15 || rowHeight <= 18 ? 9 : 9;
  const sections = flatten(template.sections).filter(section => section.visible !== false);
  const schoolSummary = domains === 2 ? 34 : domains === 1 ? 50 : 100;
  const domainWidth = domains === 2 ? 31 : 50;
  return {
    sections,
    contentWidth,
    subjectCount,
    rowHeight,
    tableFontSize,
    affective,
    psychomotor,
    domains,
    schoolSummaryWidth:schoolSummary,
    affectiveWidth:affective ? domainWidth : 0,
    psychomotorWidth:psychomotor ? domainWidth : 0,
    tableColumns:[
      {id:'no',width:28},{id:'subject',width:150},{id:'ca1',width:40},{id:'ca2',width:40},
      {id:'ca3',width:40},{id:'exam',width:44},{id:'total',width:44},{id:'grade',width:44},{id:'remark',width:109},
    ],
  };
}

export { hasDomain };
