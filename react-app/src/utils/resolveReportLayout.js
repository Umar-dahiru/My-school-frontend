const EMPTY = value => value === null || value === undefined || value === '';
const FIXED_SAMPLE_IDS = new Set(['classic-green-sample','classic-blue-sample','coming-kings-original-sample','citadel-original-sample']);
const isFixedSample = template => FIXED_SAMPLE_IDS.has(template?.designId);

export function getSectionOrderRank(sectionOrder, ids, fallback=0) {
  const ranks=(ids || []).map(id=>(sectionOrder || []).indexOf(id)).filter(index=>index>=0);
  return ranks.length ? Math.min(...ranks) : 100+fallback;
}
const FIELD_VALUES = (field, data) => ({
  name:data.student?.name, admissionNo:data.student?.admissionNo, gender:data.student?.gender,
  class:data.student?.className, level:data.student?.level, position:data.classPosition,
  promotion:data.promotion, classSize:data.classSize, photo:data.student?.photoUrl,
  nextTermBegins:data.nextTermBegins || data.period?.nextTermBegins, nextTermFees:data.fees?.[data.student?.level]?.amount ?? data.nextTermFees ?? data.schoolFees,
  schoolCloses:data.period?.schoolCloses || data.schoolCloses, schoolFees:data.fees?.[data.student?.level]?.amount ?? data.schoolFees,
  feesBalance:data.fees?.[data.student?.level]?.balance ?? data.feesBalance,
  dateIssued:data.dateIssued, headTeacherComment:data.headTeacherComment,
  teacherSignature:data.signatures?.teacherImage, principalSignature:data.signatures?.principalImage,
  opened:data.attendance?.opened, present:data.attendance?.present, late:data.attendance?.late,
  absent:data.attendance?.absent, percent:data.attendance?.percent, status:data.attendance?.status,
  passed:data.summary?.passed, failed:data.summary?.failed, subjectsOffered:data.summary?.subjectsOffered,
  subjectsWithResults:data.summary?.subjectsWithResults, total:data.summary?.overallTotal,
  average:data.summary?.average, grade:data.summary?.grade, teacherComment:data.teacherComment,
  principalComment:data.principalComment,
}[field]);

const flatten = (sections, fixedLayout = false) => (sections || []).flatMap(section =>
  section.type === 'row' ? (fixedLayout || section.visible !== false ? section.children || [] : []) : [section]
);

function hasDomain(template, data, domain) {
  const fixedLayout = isFixedSample(template);
  const sections = flatten(template.sections, fixedLayout);
  const matching = sections.filter(section => (section.id || '').toLowerCase().includes(domain));
  const level = data.student?.level || data.meta?.class?.level || '';
  const layoutEnabled = data.reportSettings?.layouts?.[level]?.[domain + 'Assessment'];
  // Fixed sample templates own their sections; legacy per-level flags cannot hide them.
  const configured = fixedLayout ? matching.length > 0 : matching.length
    ? matching.some(section => section.visible !== false) || layoutEnabled === true
    : layoutEnabled === true;
  const development = data.development || data.developmentAssessment || {};
  const traits = development.settings?.[domain + 'Traits'] || development[domain + 'Traits'] || data[domain + 'Traits'] || [];
  // Fixed sample domains remain visible even when no ratings have been entered.
  return configured && (traits.length > 0 || fixedLayout);
}

function resolveSection(section, data, narrow, width, fixedLayout = false) {
  if (section.visible === false && !fixedLayout) return null;
  const keepEmpty = fixedLayout || Boolean(section.options?.keepEmpty) || Boolean(section.locked) ||
    (section.type === 'footer' && Boolean(section.options?.footerText));
  const copy = {...section};
  if (Array.isArray(section.fields) && !fixedLayout) {
    const required = section.locked && section.type === 'infoGrid' ? ['name','admissionNo'] : [];
    copy.fields = section.fields.filter(field => required.includes(field) || !EMPTY(FIELD_VALUES(field,data)));
    if (!copy.fields.length && !keepEmpty) return null;
    if (section.type === 'infoGrid') copy.columnCount = Math.min(copy.fields.length || 1,narrow ? 2 : 4);
  }
  if (section.type === 'table') {
    copy.columns = fixedLayout
      ? [...(section.columns || [])]
      : (section.columns || []).filter(column => column.required ||
        (data.subjects || []).some(subject => !EMPTY(subject[column.id])));
    if (!copy.columns.some(column => column.id === 'subject')) copy.columns.unshift({id:'subject',required:true});
    const weights = copy.columns.map(column => Number(column.weight) > 0 ? Number(column.weight) : (column.id === 'subject' ? 2.5 : 1));
    const total = weights.reduce((sum,value)=>sum+value,0) || 1;
    copy.columns = copy.columns.map((column,index)=>({...column,width:width*weights[index]/total}));
  }

  if (section.type === 'gradeKey' && !(data.gradeKey || []).length && !keepEmpty) return null;
  return copy;
}

export function resolveLayout(template, data, options = {}) {
  const design = options.design || null;
  const designId = template.designId || design?.id || 'classic-green';
  const fixedLayout = Boolean(design?.sample) || FIXED_SAMPLE_IDS.has(designId);
  const contentWidth = options.availableWidth || 539;
  const subjectCount = (data.subjects || []).filter(subject => subject && [subject.subject,subject.subjectName,subject.name,subject.learningArea].some(value=>typeof value==='string'&&value.trim())).length;
  const affective = hasDomain(template,data,'affective');
  const psychomotor = hasDomain(template,data,'psychomotor');
  const domains = Number(affective) + Number(psychomotor);
  const availableHeight = options.availableHeight || 786;
  const fixedHeight = 500 + (domains ? 54 : 0) + (designId === 'nigerian-dense' ? 140 : 0);
  const normalRowHeight = 20;
  const compactRowHeight = Math.max(16,Math.min(18,(availableHeight-fixedHeight)/Math.max(1,subjectCount)));
  const normalFits = fixedHeight + subjectCount * normalRowHeight <= availableHeight;
  const compactFits = fixedHeight + subjectCount * compactRowHeight <= availableHeight;
  const fitMode = normalFits ? 'normal' : compactFits ? 'compact' : 'continuation';
  const rowHeight = fitMode === 'normal' ? normalRowHeight : compactRowHeight;
  const normalFontSize = template.page?.baseFont || 10;
  const compactFontSize = Math.max(8.5,Math.min(9,normalFontSize-0.5));
  const tableFontSize = fitMode === 'normal' ? normalFontSize : fitMode === 'compact' ? compactFontSize : 8;
  const source=template.sections || [];
  const sections=source.map(section=>{
    if(section.type==='row'){
      if(section.visible===false&&!fixedLayout)return null;
      const children=(section.children || []).map(child=>resolveSection(child,data,Boolean(options.narrow),contentWidth,fixedLayout)).filter(Boolean);
      if(!children.length)return null;
      const childWidth=100/children.length;
      const fitted=children.map(child=>child.type==='table'
        ? {...child,columns:child.columns.map(column=>({...column,width:column.width*childWidth/100}))}
        : child);
      return {...section,children:fitted,childWidth};
    }
    return resolveSection(section,data,Boolean(options.narrow),contentWidth,fixedLayout);
  }).filter(Boolean);
  const table=flatten(sections).find(section=>section.type==='table');
  // Preserve the authored template order as a stable, flat sequence for the PDF
  // renderer. Row children retain their relative order at the row's position.
  const sectionOrder=source.flatMap(section=>section.type==='row'
    ? (section.children || []).filter(child=>child.visible!==false).map(child=>child.id)
    : (section.visible===false ? [] : [section.id])).filter(Boolean);

  return {
    sections,sectionOrder,contentWidth,subjectCount,rowHeight,tableFontSize,fitMode,continuationRequired:fitMode==='continuation',designId,
    affective,psychomotor,domains,
    schoolSummaryWidth:domains===2?34:domains===1?50:100,
    affectiveWidth:affective?(domains===2?31:50):0,
    psychomotorWidth:psychomotor?(domains===2?31:50):0,
    tableColumns:table?.columns || [],
  };
}

export { hasDomain };
