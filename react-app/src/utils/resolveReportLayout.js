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
  const matching = sections.filter(section => (section.id || '').toLowerCase().includes(domain));
  const level = data.student?.level || data.meta?.class?.level || '';
  const layoutEnabled = data.reportSettings?.layouts?.[level]?.[domain + 'Assessment'];
  const configured = matching.length ? matching.some(section => section.visible !== false) : layoutEnabled === true;
  const development = data.development || data.developmentAssessment || {};
  const traits = development.settings?.[domain + 'Traits'] || development[domain + 'Traits'] || data[domain + 'Traits'] || [];
  const ratings = development.ratings?.[domain] || data.ratings?.[domain] || data[domain] || {};
  const hasRatings = Object.values(ratings || {}).some(value => value !== null && value !== undefined && value !== '');
  return configured && traits.length > 0 && hasRatings;
}

function resolveSection(section, data, narrow, width) {
  if (section.visible === false) return null;
  const keepEmpty = Boolean(section.options?.keepEmpty) || Boolean(section.locked) ||
    (section.type === 'footer' && Boolean(section.options?.footerText));
  const copy = {...section};
  if (Array.isArray(section.fields)) {
    const required = section.locked && section.type === 'infoGrid' ? ['name','admissionNo'] : [];
    copy.fields = section.fields.filter(field => required.includes(field) || !EMPTY(FIELD_VALUES(field,data)));
    if (!copy.fields.length && !keepEmpty) return null;
    if (section.type === 'infoGrid') copy.columnCount = Math.min(copy.fields.length || 1,narrow ? 2 : 4);
  }
  if (section.type === 'table') {
    copy.columns = (section.columns || []).filter(column => column.required ||
      (data.subjects || []).some(subject => !EMPTY(subject[column.id])));
    if (!copy.columns.some(column => column.id === 'subject')) copy.columns.unshift({id:'subject',required:true});
    const weights = copy.columns.map(column => Number(column.weight) > 0 ? Number(column.weight) : (column.id === 'subject' ? 2.5 : 1));
    const total = weights.reduce((sum,value)=>sum+value,0) || 1;
    copy.columns = copy.columns.map((column,index)=>({...column,width:width*weights[index]/total}));
  }
  if (section.type === 'comments' && !keepEmpty &&
    !(data.teacherComment || data.headTeacherComment || data.principalComment ||
      (section.fields || []).some(field => field === 'teacherSignature' ? data.signatures?.teacherImage :
        field === 'principalSignature' ? data.signatures?.principalImage : false))) return null;
  if (section.type === 'gradeKey' && !(data.gradeKey || []).length && !keepEmpty) return null;
  return copy;
}

export function resolveLayout(template, data, options = {}) {
  const contentWidth = options.availableWidth || 539;
  const subjectCount = data.subjects?.length || 0;
  const affective = hasDomain(template,data,'affective');
  const psychomotor = hasDomain(template,data,'psychomotor');
  const domains = Number(affective) + Number(psychomotor);
  const availableHeight = options.availableHeight || 786;
  const fixedHeight = 520 + (domains ? 48 : 0);
  const subjectSpace = Math.max(18 * subjectCount,availableHeight-fixedHeight);
  const rowHeight = Math.max(18,Math.min(subjectCount>15?18:24,subjectSpace/Math.max(1,subjectCount)));
  const source=template.sections || [];
  const sections=source.map(section=>{
    if(section.type==='row'){
      if(section.visible===false)return null;
      const children=(section.children || []).map(child=>resolveSection(child,data,Boolean(options.narrow),contentWidth)).filter(Boolean);
      if(!children.length)return null;
      const childWidth=100/children.length;
      const fitted=children.map(child=>child.type==='table'
        ? {...child,columns:child.columns.map(column=>({...column,width:column.width*childWidth/100}))}
        : child);
      return {...section,children:fitted,childWidth};
    }
    return resolveSection(section,data,Boolean(options.narrow),contentWidth);
  }).filter(Boolean);
  const table=flatten(sections).find(section=>section.type==='table');
  return {
    sections,contentWidth,subjectCount,rowHeight,tableFontSize:9,
    affective,psychomotor,domains,
    schoolSummaryWidth:domains===2?34:domains===1?50:100,
    affectiveWidth:affective?(domains===2?31:50):0,
    psychomotorWidth:psychomotor?(domains===2?31:50):0,
    tableColumns:table?.columns || [],
  };
}

export { hasDomain };
