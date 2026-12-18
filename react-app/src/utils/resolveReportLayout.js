const EMPTY = value => value === null || value === undefined || value === '';
const FIELD_VALUES = (field, data) => ({
  name:data.student?.name, admissionNo:data.student?.admissionNo, gender:data.student?.gender,
  class:data.student?.className, level:data.student?.level, position:data.classPosition,
  promotion:data.promotion, classSize:data.classSize, photo:data.student?.photoUrl,
  nextTermBegins:data.nextTermBegins, dateIssued:data.dateIssued, headTeacherComment:data.headTeacherComment,
  teacherSignature:data.signatures?.teacherImage, principalSignature:data.signatures?.principalImage,
  opened:data.attendance?.opened, present:data.attendance?.present,
  late:data.attendance?.late, absent:data.attendance?.absent, percent:data.attendance?.percent,
  status:data.attendance?.status, passed:data.summary?.passed, failed:data.summary?.failed,
  subjectsOffered:data.summary?.subjectsOffered, subjectsWithResults:data.summary?.subjectsWithResults,
  total:data.summary?.overallTotal, average:data.summary?.average, grade:data.summary?.grade,
  teacherComment:data.teacherComment, principalComment:data.principalComment,
}[field]);

export function resolveLayout(template, data, options = {}) {
  const narrow = Boolean(options.narrow);
  const availableWidth = options.availableWidth || 535;
  const availableHeight = options.availableHeight || 720;
  const source = template.sections || [];
  const resolved = source.map(section => {
    if (section.type === 'row') {
      if (section.visible === false) return null;
      const children = (section.children || []).map(child => resolveSection(child, data, narrow, availableWidth)).filter(Boolean);
      if (!children.length) return null;
      const childWidth = 100 / children.length;
      const fittedChildren = children.map(child => child.type === 'table'
        ? {...child, columns:child.columns.map(column => ({...column, width:column.width * childWidth / 100}))}
        : child);
      return {...section, children:fittedChildren, childWidth};
    }
    return resolveSection(section, data, narrow, availableWidth);
  }).filter(Boolean);
  const table = resolved.find(section => section.type === 'table');
  const subjectCount = data.subjects?.length || 0;
  const rowHeight = subjectCount > 15 ? 18 : Math.max(18, Math.min(26, (availableHeight - 260) / Math.max(1, subjectCount)));
  return {
    sections:resolved,
    contentWidth:availableWidth,
    subjectCount,
    rowHeight,
    tableFontSize:subjectCount > 15 ? 9 : template.page?.baseFont || 10,
    tableColumns:table?.columns || [],
  };
}

function resolveSection(section, data, narrow, width) {
  if (section.visible === false) return null;
  const keepEmpty = Boolean(section.options?.keepEmpty) || Boolean(section.locked)
    || (section.type === 'footer' && Boolean(section.options?.footerText));
  const copy = {...section};
  if (Array.isArray(section.fields)) {
    const requiredFields = section.locked && section.type === 'infoGrid' ? ['name','admissionNo'] : [];
    copy.fields = section.fields.filter(field => requiredFields.includes(field) || !EMPTY(FIELD_VALUES(field,data)));
    if (!copy.fields.length && !keepEmpty) return null;
    if (section.type === 'infoGrid') copy.columnCount = Math.min(copy.fields.length || 1, narrow ? 2 : 4);
  }
  if (section.type === 'table') {
    copy.columns = (section.columns || []).filter(column => {
      if (column.required) return true;
      return (data.subjects || []).some(subject => !EMPTY(subject[column.id]));
    });
    if (!copy.columns.some(column => column.id === 'subject')) copy.columns.unshift({id:'subject',required:true});
    if (!copy.columns.length) return null;
    const weights = copy.columns.map(column => Number(column.weight) > 0 ? Number(column.weight) : (column.id === 'subject' ? 2.5 : 1));
    const total = weights.reduce((sum,value)=>sum+value,0);
    copy.columns = copy.columns.map((column,index)=>({...column,width:width*weights[index]/total}));
  }
  if (section.type === 'comments' && !keepEmpty && !(data.teacherComment || data.headTeacherComment || data.principalComment || (section.fields || []).some(field => field === 'teacherSignature' ? data.signatures?.teacherImage : field === 'principalSignature' ? data.signatures?.principalImage : false))) return null;
  if (section.type === 'gradeKey' && !(data.gradeKey || []).length && !keepEmpty) return null;
  return copy;
}
