import React from 'react';
import { resolveLayout, getSectionOrderRank } from './resolveReportLayout.js';
import { getReportDesign } from '../report-designs/registry.js';
import { SAMPLE_TEMPLATE_TRAITS } from '../report-designs/sample-template-fields.js';
import { chunkArray, mergePdfParts } from './reportPdfChunks.js';

const DASH = '—';
const lightTint = color => {
  const match=String(color||'').match(/^#([0-9a-f]{6})$/i);
  if(!match)return '#F3F4F6';
  const channels=[0,2,4].map(index=>parseInt(match[1].slice(index,index+2),16));
  return '#'+channels.map(value=>Math.round(value*0.12+255*0.88).toString(16).padStart(2,'0')).join('').toUpperCase();
};
const textValue = value => value === null || value === undefined || value === '' || (typeof value === 'string' && value.trim().toLowerCase() === 'pending') ? DASH : String(value);
const money = value => {
  if (value === null || value === undefined || value === '') return DASH;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? 'NGN ' + numeric.toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2}) : String(value);
};
const imageCache = new Map();
const qrCache = new Map();

async function photoDataUrl(source) {
  if(!source)return null;
  if(typeof source==='string'&&source.startsWith('data:image/'))return source;
  const cacheKey='photo:'+source;
  if(imageCache.has(cacheKey))return imageCache.get(cacheKey);
  try {
    const response=await fetch(source,{mode:'cors'});
    if(!response.ok)return null;
    const blob=await response.blob();
    const bitmap=await createImageBitmap(blob);
    const scale=Math.min(1,150/bitmap.width,150/bitmap.height);
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const context=canvas.getContext('2d');
    if(!context){bitmap.close?.();return null;}
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close?.();
    const image=canvas.toDataURL('image/jpeg',0.82);
    imageCache.set(cacheKey,image);
    return image;
  } catch { return null; }
}

async function qrDataUrl(value) {
  if(!value)return null;
  if(qrCache.has(value))return qrCache.get(value);
  try { const module=await import('qrcode'); const QRCode=module.default || module; const image=await QRCode.toDataURL(value,{width:128,margin:0,errorCorrectionLevel:'M'}); qrCache.set(value,image); return image; } catch { return null; }
}

async function logoDataUrl(source) {
  if (!source) return null;
  if (source.startsWith('data:')) return source;
  if (imageCache.has(source)) return imageCache.get(source);
  try {
    const response = await fetch(source,{mode:'cors'});
    if (!response.ok) return null;
    const blob = await response.blob();
    const value = await new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    imageCache.set(source,value);
    return value;
  } catch { return null; }
}

function hydrate(data) {
  const meta = data.meta || {};
  const reportSettings = data.reportSettings || meta.reportSettings || meta.extras || {};
  const level = data.student?.level || meta.class?.level || '';
  const sectionSettings = reportSettings.levels?.[level] || reportSettings.levels?.[String(level).toLowerCase()] || {};
  const savedSignatures = data.signatures || {};
  const header = reportSettings.header || {};
  const layout = reportSettings.layouts?.[level] || {};
  const school = data.school || meta.school || {};
  return {
    ...data,
    school:{...school,motto:header.motto || school.motto,phone:header.phone || school.phone,email:header.email || school.email},
    term:data.term || meta.term || 'First Term',
    session:data.session || meta.session || meta.year || '',
    dateIssued:data.dateIssued || meta.dateIssued,
    reportTitle:data.reportTitle || meta.reportTitle || header.title || 'STUDENT ACADEMIC REPORT CARD',
    gradeKey:data.gradeKey || meta.gradeKey || reportSettings.gradeKeys?.[level] || [],
    nextTermBegins:data.nextTermBegins ?? meta.nextTermBegins,
    period:data.period || meta.period || reportSettings.period || {},
    fees:data.fees || meta.fees || reportSettings.fees || reportSettings.fee || {},
    reportSettings,
    signatures:{...savedSignatures,principalName:savedSignatures.principalName || sectionSettings.principalName || '',principalImage:savedSignatures.principalImage || sectionSettings.signature || null},
    staffDesignation:data.staffDesignation || sectionSettings.staffDesignation || sectionSettings.designation || data.teacherDesignation || '',
    principalDesignation:data.principalDesignation || sectionSettings.principalDesignation || '',
    developmentSettings:data.developmentSettings || reportSettings.developmentSettings?.settings || {},
    customFields:data.customFields || meta.customFields || layout.customFields || [],
  };
}

export async function generatePdfBlob(template, students, {onProgress=()=>{},signal}={}) {
  if (!Array.isArray(students) || !students.length) throw new Error('At least one student report is required.');
  const {pdf,Document,Page,Text,View,Image,StyleSheet,Font} = await import('@react-pdf/renderer');
  Font.registerHyphenationCallback(word => [word]);
  const records = await Promise.all(students.map(async raw => {
    const data=hydrate(raw);
    const assets={
      logo: data.reportSettings?.header?.showLogo === false ? null : await logoDataUrl(data.school?.logoUrl || data.school?.logo || null),
      photo: data.student?.photoUrl ? await photoDataUrl(data.student.photoUrl) : null,
      teacherSignature: data.signatures?.teacherImage ? await logoDataUrl(data.signatures.teacherImage) : null,
      principalSignature: data.signatures?.principalImage ? await logoDataUrl(data.signatures.principalImage) : null,
      stamp: data.school?.stampUrl ? await logoDataUrl(data.school.stampUrl) : null,
      qr: template.features?.showQR ? await qrDataUrl(data.verifyUrl || data.report?.verifyUrl) : null,
    };
    return {...data,__pdfAssets:assets};
  }));
  const logo = records[0]?.__pdfAssets?.logo || null;
  const chunks = chunkArray(records,10);
  const parts = [];
  let completed = 0;
  for (let chunkIndex=0;chunkIndex<chunks.length;chunkIndex+=1) {
    if (signal?.aborted) throw new DOMException('PDF generation cancelled.','AbortError');
    const docs = React.createElement(Document,null,...chunks[chunkIndex].map((data,index) =>
      React.createElement(ReportCard,{key:completed+index,template,data,logo:data.__pdfAssets?.logo || logo,assets:data.__pdfAssets || {},components:{Page,Text,View,Image,StyleSheet}})));
    const blob = await pdf(docs).toBlob();
    parts.push(new Uint8Array(await blob.arrayBuffer()));
    completed += chunks[chunkIndex].length;
    onProgress(completed,records.length);
    if (chunkIndex+1<chunks.length) await new Promise(resolve => setTimeout(resolve,0));
  }
  if (signal?.aborted) throw new DOMException('PDF generation cancelled.','AbortError');
  return mergePdfParts(parts);
}

function ReportCard({template,data,logo,assets={},components}) {
  const {Page,Text,View,Image,StyleSheet}=components;
  const school=data.school || {};
  const student=data.student || {};
  const design=getReportDesign(template.designId);
  const tokens={...design.theme,...(template.theme || {})};
  const fontFamily=template.page?.fontFamily || design.fontFamily || 'Helvetica';
  const theme={
    accent:tokens.accent || '#1B7A66', accent2:tokens.accent2 || '#0F4C40',
    headerFill:tokens.headerFill || tokens.accent || '#1B7A66',
    border:tokens.border || '#B7D0C6', ink:tokens.ink || '#1F2D28',
    muted:tokens.muted || '#5A6F66', stripe:tokens.zebra || '#F4FAF8',
    pageBg:tokens.pageBg || '#FFFFFF',
  };
  const resolvedLayout=resolveLayout(template,data,{availableWidth:533,availableHeight:786,design});
  const originalSample=['coming-kings-original-sample','citadel-original-sample'].includes(design.id);
  const layout=design.sample?{...resolvedLayout,rowHeight:16,tableFontSize:9}:resolvedLayout;
  const flatSections=(template.sections||[]).flatMap(section=>section.type==='row'?(section.children||[]):[section]);
  const resolvedFlatSections=(layout.sections||[]).flatMap(section=>section.type==='row'?(section.children||[]):[section]);
  const sectionEnabled=id=>resolvedFlatSections.some(section=>section.id===id);
  const reportShow=template.reportCardSettings?.show || {};
  const infoFields=new Set(flatSections.find(item=>item.id==='student-info')?.fields || ['name','admissionNo','gender','class','level','position','promotion','classSize']);
  const showPhoto=Boolean(template.features?.showPhoto && assets.photo);
  const showPhotoPlaceholder=Boolean(template.features?.showPhotoPlaceholder && !assets.photo);
  const subjectCount=data.subjects?.length || 0;
  const fontSize=layout.tableFontSize;
  const level=String(student.level || student.educationLevel || '').toLowerCase();
  const secondary=/secondary|jss|sss|senior|junior/.test(level);
  const settings=data.reportSettings || {};
  const period=data.period || {};
  const feeLevel=student.level || student.educationLevel || '';
  const feeConfig=data.fees?.[feeLevel] || data.fees?.[String(feeLevel).toLowerCase()] || {};
  const closeDate=period.schoolCloses || data.schoolCloses || data.meta?.schoolCloses;
  const resumeDate=period.nextTermBegins || period.schoolResumes || data.schoolResumes || data.nextTermBegins;
  const customFields=Array.isArray(data.customFields) ? data.customFields : [];
  const schoolRows=[
    ['School closes on',closeDate],
    ...(feeConfig.note ? [['School Fees Note',feeConfig.note]] : []),
    ['Fees Balance',feeConfig.balance ?? data.feesBalance],
    ...customFields.map(item=>[item.label,item.value]),
  ].filter(row=>row[1] !== null && row[1] !== undefined && row[1] !== '');
  const nextTermRows=[
    ['Next term begins',resumeDate],
    ['Next term fees ('+feeLevel+')',feeConfig.amount ?? data.nextTermFees ?? data.schoolFees],
  ].filter(row=>row[1] !== null && row[1] !== undefined && row[1] !== '');
  const development=data.development || data.developmentAssessment || {};
  const ratings=development.ratings || data.ratings || {};
  const devSettings=development.settings || data.developmentSettings || {};
  const sampleTraitKey=({'classic-green-sample':'comingKings','classic-blue-sample':'citadelDemo','coming-kings-original-sample':'comingKingsOriginal','citadel-original-sample':'citadelOriginal'})[design.id];
  const sampleTraits=sampleTraitKey?SAMPLE_TEMPLATE_TRAITS[sampleTraitKey]:null;
  const allAffective=devSettings.affectiveTraits || development.affectiveTraits || data.affectiveTraits || [];
  const allPsychomotor=devSettings.psychomotorTraits || development.psychomotorTraits || data.psychomotorTraits || [];
  const affectiveTraits=sampleTraits ? sampleTraits.affective.map(id=>allAffective.find(item=>item.id===id)||({id,label:({punctuality:'Punctuality',neatness:'Neatness',honesty:'Honesty',cooperation:'Cooperation',self_control:'Self-control',reliability:'Reliability',politeness:'Politeness',responsibility:'Responsibility'})[id]})) : allAffective;
  const psychomotorTraits=sampleTraits ? sampleTraits.psychomotor.map(id=>allPsychomotor.find(item=>item.id===id)||({id,label:({handwriting:'Handwriting',drawing:'Drawing and painting',crafts:'Crafts',sports:['classic-green-sample','coming-kings-original-sample'].includes(design.id)?'Sports':'Games/Sports',communication:'Communication',creativity:'Creativity'})[id]})) : allPsychomotor;
  const affectiveValues=ratings.affective || data.affective || {};
  const psychomotorValues=ratings.psychomotor || data.psychomotor || {};
  const ratingScale=devSettings.ratingScale || development.ratingScale || data.ratingScale || [];
  const scaleNote=ratingScale.map(item=>String(item.score)+' = '+item.label).join(' · ');
  const summary=data.summary || {};
  const attendance=data.attendance || {};
  const gradeKey=data.gradeKey || []; const showLogo=data.reportSettings?.header?.showLogo !== false;
  const defaultGradeColors=['#15803D','#65A30D','#CA8A04','#EA580C','#DC2626','#991B1B'];
  const gradeColorFor=grade=>{const index=gradeKey.findIndex(item=>item.grade===grade);return index<0?theme.accent:(gradeKey[index].color || defaultGradeColors[Math.min(index,defaultGradeColors.length-1)] || theme.accent);};
  const sourceSubjects=Array.isArray(data.subjects)?data.subjects:[];
  const isRealSubject=subject=>Boolean(subject && (
    (typeof subject.subject==='string' && subject.subject.trim()) ||
    (typeof subject.subjectName==='string' && subject.subjectName.trim()) ||
    (typeof subject.name==='string' && subject.name.trim()) ||
    (typeof subject.learningArea==='string' && subject.learningArea.trim())
  ));
  const subjects=(design.id==='nursery-ratings' && Array.isArray(data.learningAreas) && data.learningAreas.length
    ? data.learningAreas.map(item=>({...item,subject:item.learningArea || item.name || item.subject,remark:item.remark || item.comment}))
    : sourceSubjects).filter(isRealSubject);
  const classTeacherComment=['modern-banner','nursery-ratings','nigerian-dense'].includes(design.id) ? (data.teacherComment || data.principalComment || data.headTeacherComment || (design.sample?DASH:'')) : (level.includes('primary') || level.includes('nursery')) ? (data.headTeacherComment || data.teacherComment || (design.sample?DASH:'')) : (data.teacherComment || development.teacherComment || (design.sample?DASH:''));
  const principalComment=data.principalComment || (design.sample?DASH:'');
  const commentFields=[['CLASS TEACHER\'S COMMENT',classTeacherComment],['PRINCIPAL\'S COMMENT',principalComment]];
  const secondaryComments=[
    ['CLASS TEACHER\'S COMMENT',data.teacherComment || development.teacherComment],
    ['PRINCIPAL\'S COMMENT',data.principalComment],
  ].filter(item=>item[1]);
  const styles=StyleSheet.create({
    page:{paddingTop:design.sample?14:(design.layout==='results-with-sidebar'?20:(template.page?.margin || 28)),paddingHorizontal:design.sample?20:(design.layout==='results-with-sidebar'?20:(template.page?.margin || 28)),paddingBottom:design.sample?34:(design.layout==='results-with-sidebar'?28:34),fontFamily,fontSize:template.page?.baseFont || 10,color:theme.ink,backgroundColor:theme.pageBg,borderWidth:(design.pageDecor?.border==='thin'||template.features?.showPageBorder)?0.6:0,borderColor:theme.border},
    header:{height:design.id==='citadel-original-sample'?52:design.sample?58:design.blockVariants.header==='banner-compact'?58:74,flexDirection:'row',alignItems:'center',justifyContent:'space-between',backgroundColor:design.sample?'#FFFFFF':['modern-banner'].includes(design.id)?theme.headerFill:'transparent',borderBottomWidth:design.sample?1:0,borderColor:theme.accent,borderRadius:0,paddingHorizontal:design.sample?2:['modern-banner'].includes(design.id)?6:0},
    logoSlot:{width:66,height:62,justifyContent:'center',alignItems:'flex-start'},
    logo:{width:56,height:56,objectFit:'contain'},
    headerText:{flexGrow:1,flexBasis:0,alignItems:'center',justifyContent:'center',paddingHorizontal:2},
    rightSlot:{width:66,height:62,justifyContent:'center',alignItems:'flex-end'},
    photo:{width:design.photo?.size || 58,height:design.photo?.size || 58,objectFit:'cover',borderRadius:design.id==='modern-banner'?7:3},
    photoPlaceholder:{width:design.photo?.size || 58,height:design.photo?.size || 58,borderWidth:1,borderStyle:'solid',borderColor:theme.border,backgroundColor:'#F1F5F9',alignItems:'center',justifyContent:'center'},
    qrImage:{width:38,height:38,objectFit:'contain',marginTop:3},
    qrCaption:{fontSize:6.5,color:theme.muted,textAlign:'center',width:92},
    schoolName:{fontSize:design.id==='nigerian-dense'?13:12,fontWeight:'bold',color:theme.accent,textAlign:design.id==='nursery-ratings'?'left':'center'},
    motto:{fontSize:8.5,fontStyle:'italic',color:theme.muted,textAlign:'center',marginTop:3},
    headerLine:{fontSize:8,color:theme.muted,textAlign:'center',marginTop:2},
    reportBar:{width:'100%',marginTop:2,backgroundColor:design.sample?lightTint(theme.accent):theme.headerFill,borderWidth:design.sample?0.7:0,borderBottomWidth:design.sample?1.2:0,borderColor:theme.accent,borderRadius:design.sample?0:(tokens.radius ?? 6),paddingVertical:design.sample?2:design.blockVariants.header==='banner-compact'?2:3,paddingHorizontal:8,alignItems:design.sample?'stretch':design.id==='nursery-ratings'?'flex-start':'center',justifyContent:'center'},
    reportTitle:{fontSize:design.id==='nigerian-dense'?9:10.5,fontWeight:'bold',color:design.sample||design.id==='nursery-ratings'?theme.accent:'#ffffff',textAlign:design.id==='nursery-ratings'?'left':'center'},
    reportSub:{fontSize:8.5,color:design.sample||design.id==='nursery-ratings'?theme.accent:design.id==='modern-banner'?theme.accent2:'#ffffff',marginTop:2,textAlign:'center'},
    section:{marginTop:design.layout==='results-with-sidebar'?2:design.sample?2:5},
    sectionBar:{backgroundColor:design.sample?lightTint(theme.accent):theme.accent,borderWidth:design.sample?0.6:0,borderBottomWidth:design.sample?1:0,borderColor:theme.accent,borderRadius:design.sample?0:5,paddingVertical:design.sample?3:4,paddingHorizontal:design.sample?5:7,marginBottom:0},
    sectionTitle:{fontSize:design.sample?8.5:9,fontWeight:'bold',color:design.sample?theme.accent:'#ffffff'},
    grid:{borderTopWidth:0.5,borderLeftWidth:0.5,borderColor:theme.border},
    infoRow:{minHeight:design.sample?27:design.layout==='results-with-sidebar'?32:36,flexDirection:'row',alignItems:'stretch'},
    infoCell:{width:'25%',minHeight:design.sample?27:design.layout==='results-with-sidebar'?32:36,paddingHorizontal:5,paddingVertical:3,borderRightWidth:0.5,borderBottomWidth:0.5,borderColor:theme.border,justifyContent:'center'},
    infoLabel:{fontSize:7,color:theme.muted,lineHeight:8.5},
    infoValue:{fontSize:9,color:theme.ink,lineHeight:11},
    table:{width:'100%',borderTopWidth:0.5,borderLeftWidth:0.5,borderColor:theme.border},
    tableHead:{width:'100%',flexDirection:'row',backgroundColor:design.sample?lightTint(theme.accent):design.id==='modern-banner'?'#123F36':theme.accent,borderBottomWidth:design.sample?1.2:0.5,borderColor:design.sample?theme.accent:theme.border},
    th:{height:design.sample?16:design.layout==='results-with-sidebar'?16:20,justifyContent:'center',alignItems:'center',paddingHorizontal:2,borderRightWidth:0.5,borderColor:theme.border},
    thText:{fontSize:design.sample?8.5:design.layout==='results-with-sidebar'?7.5:9,fontWeight:'bold',color:design.sample?theme.ink:'#ffffff',textAlign:'center'},
    tr:{flexDirection:'row',borderBottomWidth:0.5,borderColor:theme.border},
    td:{justifyContent:'center',alignItems:'center',paddingHorizontal:2,borderRightWidth:0.5,borderColor:theme.border},
    tdText:{fontSize:fontSize,textAlign:'center'},
    leftCell:{alignItems:'flex-start',paddingLeft:6},
    leftText:{textAlign:'left'},
    summaryRow:{flexDirection:'row',gap:8,alignItems:'stretch'},
    summaryTable:{flexGrow:1,flexBasis:0},
    keyRow:{flexDirection:'row',minHeight:design.sample?12:14,borderBottomWidth:0.5,borderColor:theme.border},
    keyCell:{width:'50%',justifyContent:'center',paddingHorizontal:4,borderRightWidth:0.5,borderColor:theme.border},
    kvLabel:{fontSize:7.5,color:theme.muted},
    kvValue:{fontSize:8,fontWeight:'bold'},
    schoolDomainRow:{flexDirection:'row',gap:8,alignItems:'stretch'},
    schoolTable:{borderTopWidth:0.5,borderLeftWidth:0.5,borderColor:theme.border},
    domainTable:{borderTopWidth:0.5,borderLeftWidth:0.5,borderColor:theme.border,flexGrow:1},
    commentRow:{flexDirection:'row',gap:8,alignItems:design.sample?'stretch':'flex-start'},
    commentBox:{minHeight:design.id==='coming-kings-original-sample'?26:design.sample?28:design.layout==='results-with-sidebar'?24:40,flexGrow:0,borderWidth:0.5,borderColor:theme.border,backgroundColor:['modern-banner','nursery-ratings'].includes(design.id)?theme.stripe:'#FFFFFF',padding:design.sample?4:design.layout==='results-with-sidebar'?3:5,justifyContent:'flex-start'},
    commentText:{fontSize:design.sample?8.5:design.layout==='results-with-sidebar'?7.5:8,lineHeight:1.2,color:theme.ink},
    signatureRow:{height:design.sample?22:24,flexDirection:'row',marginTop:3,borderWidth:0.5,borderColor:theme.border},
    signatureCell:{flexGrow:1,borderRightWidth:0.5,borderColor:theme.border,justifyContent:'center',paddingHorizontal:5},
    signatureLabel:{fontSize:7.5,color:theme.muted},
    signatureValue:{fontSize:8,fontWeight:'bold'},
    footer:{position:'absolute',left:design.sample?20:28,right:design.sample?20:28,bottom:design.id==='coming-kings-original-sample'?2:8,alignItems:'stretch'},
    footerRule:{height:1,backgroundColor:theme.accent,width:'100%',marginBottom:3},
    footerText:{fontSize:8,fontStyle:'italic',color:theme.accent,textAlign:'center'},
  });
  const ordinal=value=>{
    const number=Number(value);
    if(!Number.isFinite(number))return textValue(value);
    const suffix=number%100>=11&&number%100<=13?'th':({1:'st',2:'nd',3:'rd'}[number%10]||'th');
    return number+suffix;
  };
  const positionText=data.classPosition==null?DASH:
    (typeof data.classPosition==='string'&&/out of|of \d/i.test(data.classPosition)
      ? data.classPosition : ordinal(data.classPosition)+' out of '+(data.classSize || DASH)+' students');
  const modernStatItems=(design.id==='coming-kings-original-sample'
    ? [['TOTAL SUBJECTS',summary.subjectsOffered ?? subjects.length],['TERM AVERAGE',summary.average]]
    : [
    ...(reportShow.resultSummary!==false?[['TOTAL',summary.overallTotal],['AVERAGE',summary.average],
      ...(summary.aggregate!=null?[['AGGREGATE',summary.aggregate]]:[]),
      ...(summary.division!=null?[['DIVISION',summary.division]]:[]),
      ...(reportShow.classAverage!==false&&summary.classAverage!=null?[['CLASS AVG.',summary.classAverage]]:[])] : []),
    ...(!design.sample&&summary.cumulativeAverage!=null?[['CUM. AVG.',summary.cumulativeAverage]]:[]),
    ...((design.sample||reportShow.attendance!==false)&&attendance.percent!=null?[['ATTENDANCE',String(attendance.percent)+'%']]:[]),
    ...((design.sample||reportShow.classSize!==false)&&data.classSize!=null?[['PUPILS',data.classSize]]:[]),
    ...((design.sample||reportShow.position!==false)?[['POSITION',positionText]]:[]),
  ]).filter(([,value])=>value!==null&&value!==undefined&&value!=='');
  const baseFieldRows=[
    ['name','Student Name',student.name],['admissionNo','Admission No.',student.admissionNo],['gender','Gender',student.gender],['class','Class / Section',student.className || student.class],
    ['level','Education Level',student.level || student.educationLevel],['position','Class Position',positionText],
    ['promotion','Promotion',data.promotion],['classSize','Total Students in Class',data.classSize],
  ];
  const visibleBaseFields=design.sample
    ? baseFieldRows.filter(([id])=>id!=='classSize')
    : baseFieldRows.filter(([id])=>infoFields.has(id));
  const fieldRows=design.id==='nigerian-dense'
    ? [['name','Name',student.name],['class','Class',student.className || student.class],['classSize','No. in class',data.classSize],['gender','Sex',student.gender],['position','Position',positionText],['promotion','Promotion',data.promotion],['term','Term',data.term],['session','Session',data.session],['attendance','Days opened',attendance.opened],['attendance','Days present',attendance.present],['attendance','Days absent',attendance.absent],['nextTermAndFees','Next term begins',resumeDate]]
      .filter(([id,,value])=>id==='term'||id==='session'||(id==='attendance'?reportShow.attendance!==false:id==='nextTermAndFees'?reportShow.nextTermAndFees!==false:infoFields.has(id))&&value!==null&&value!==undefined&&value!=='')
    : visibleBaseFields.filter(([id])=>!design.sample||id!=='classSize').map(([,label,value])=>[label,value]);
  const longStudentName=fieldRows.some(([label,value])=>/name/i.test(label)&&String(value??'').length>22);
  const infoRowGroups=design.sample
    ? [fieldRows.slice(0,4),fieldRows.slice(4,7)]
    : longStudentName
      ? [fieldRows.slice(0,3),fieldRows.slice(3,6),fieldRows.slice(6)]
      : Array.from({length:Math.ceil(fieldRows.length/4)},(_,rowIndex)=>fieldRows.slice(rowIndex*4,rowIndex*4+4));
  const titleBar=title=><View style={styles.sectionBar}><Text style={styles.sectionTitle}>{title}</Text></View>;
  const pairTable=(title,rows,width)=> <View style={[styles.summaryTable,{width,flexGrow:design.id==='citadel-original-sample'?0:1,flexBasis:design.id==='citadel-original-sample'?'auto':0}]}>{titleBar(title)}<View style={styles.table}>{rows.map((row,index)=><View key={title+index} style={[styles.keyRow,{height:rows.length?Math.max(10,(design.sample?60:78)/rows.length):10,minHeight:rows.length?Math.max(10,(design.sample?60:78)/rows.length):10}]}><View style={styles.keyCell}><Text style={styles.kvLabel}>{row[0]}</Text></View><View style={[styles.keyCell,{borderRightWidth:0}]}><Text style={styles.kvValue}>{textValue(row[1])}</Text></View></View>)}</View></View>;
  const performanceRows=[
    ['Total subjects',summary.subjectsOffered ?? subjects.length],['Subjects passed',summary.passed],['Subjects failed',summary.failed],
    ['Overall total',summary.overallTotal==null?DASH:(String(summary.overallTotal)+' / '+textValue(summary.maximumTotal))],
    ['Average',summary.average],['Grade',summary.grade],
    ['Position in class',data.classPosition==null?DASH:(typeof data.classPosition==='string'&&/out of|of \d/i.test(data.classPosition)?data.classPosition:ordinal(data.classPosition)+' of '+(data.classSize || DASH))],
  ];
  const attendanceRows=[
    ['Days school opened',attendance.opened],['Days present',attendance.present],['Days late',attendance.late],
    ['Days absent',attendance.absent],['Attendance (%)',attendance.percent==null?null:String(attendance.percent)+'%'],
    ['Status',attendance.opened==null?null:(attendance.status || (Number(attendance.percent)>=75?'Satisfactory':'Needs review'))],
  ].filter(([,value])=>design.sample||value!==null&&value!==undefined&&value!=='');
  const gradeRows=(gradeKey.length ? gradeKey : []).map((item,index)=>[item.range,(item.grade || '')+' — '+(item.label || item.remark || ''),item.color || defaultGradeColors[Math.min(index,defaultGradeColors.length-1)] || theme.accent]).filter(row=>design.sample||row[0] || row[1]);
  if(design.sample&&!gradeRows.length)gradeRows.push([DASH,DASH,theme.accent]);
  const domainRowCount=Math.max(1,affectiveTraits.length,psychomotorTraits.length);
  const domain=(name,traits,values,width)=> <View style={[styles.domainTable,{width,flexGrow:design.id==='citadel-original-sample'&&width==='100%'?0:1,flexBasis:design.id==='citadel-original-sample'&&width==='100%'?'auto':0}]}>{titleBar(design.id==='nursery-ratings'?(name==='AFFECTIVE'?'HOW I AM GROWING':'HOW I CAN DO THINGS'):name+' DOMAIN')}<View>{Array.from({length:domainRowCount},(_,index)=>traits[index] || {id:'empty-'+name+'-'+index,label:''}).map((trait,index)=>{
    const filler=!traits[index];
    const score=Number(values[trait.id]);
    const rating=ratingScale.find(item=>Number(item.score)===score)?.label || (values[trait.id]==null?DASH:String(values[trait.id]));
    return <View key={trait.id || trait.label || index} style={[styles.keyRow,{height:design.layout==='results-with-sidebar'?11:design.sample?12:14,minHeight:design.layout==='results-with-sidebar'?11:design.sample?12:14}]}>
      <View style={[styles.keyCell,{width:design.blockVariants.ratings==='dots'?'48%':'62%'}]}><Text style={styles.kvLabel}>{filler?'':(trait.label || trait.name || trait.id)}</Text></View>
      {design.blockVariants.ratings==='dots'
        ? (filler?null:<View style={{width:'52%',flexDirection:'row',alignItems:'center',justifyContent:'space-around',paddingHorizontal:3}}>{[1,2,3,4,5].map(dot=><View key={dot} style={{width:7,height:7,borderRadius:4,borderWidth:0.7,borderColor:theme.accent,backgroundColor:score>=dot?theme.accent:'#FFFFFF'}}/>)}</View>)
        : <View style={[styles.keyCell,{width:'38%',borderRightWidth:0,alignItems:'center'}]}><Text style={styles.kvValue}>{filler?'':(design.blockVariants.ratings==='numeric'?textValue(values[trait.id]):rating)}</Text></View>}
    </View>;
  })}</View>{scaleNote?<Text style={{fontSize:6.5,color:theme.muted,marginTop:2}}>Rating key: {scaleNote}</Text>:null}</View>;
  const hasSchoolSummaryData=sectionEnabled('school-summary')&&schoolRows.length>0;
  const domainWidth=design.sample?(layout.domains===2?'49%':'100%'):(layout.domains===2?(hasSchoolSummaryData?'31%':'49%'):(hasSchoolSummaryData?'49%':'100%'));
  const schoolWidth=hasSchoolSummaryData?layout.schoolSummaryWidth+'%':'0%';
  const hasPrimary=level.includes('primary') || level.includes('nursery');
  const commentHeading=hasPrimary ? 'HEAD TEACHER\'S COMMENT' : 'CLASS TEACHER\'S COMMENT';
  const mainComment=hasPrimary ? (data.headTeacherComment || data.teacherComment) : data.teacherComment;
  const teacherName=data.signatures?.teacherName || data.teacherName || '';
  const principalName=data.signatures?.principalName || data.principalName || '';
  const mainTitle=mainComment ? commentHeading : (commentFields[0]?.[0] || commentHeading);
  const tableColumns=design.id==='nursery-ratings' ? [{id:'no',width:0},{id:'subject',width:'48%'},{id:'grade',width:'18%'},{id:'remark',width:'34%'}].filter(column=>column.width!==0) : layout.tableColumns;
  const sectionOrder=layout.sectionOrder || [];
  const sectionRank=(ids,fallback)=>getSectionOrderRank(sectionOrder,ids,fallback);
  const schoolDomainParts=[
    {rank:sectionRank(['school-summary'],4),key:'school-summary',node:!design.sample&&sectionEnabled('school-summary')&&schoolRows.length
      ? design.id==='modern-banner'
        ? <View style={{width:schoolWidth,padding:5,backgroundColor:theme.stripe,borderRadius:6}}>{schoolRows.map((row,index)=><Text key={'school-line'+index} style={{fontSize:7.5,color:theme.ink,marginBottom:3}}>{row[0]}: {row[0].toLowerCase().includes('fees')?money(row[1]):textValue(row[1])}</Text>)}</View>
        : <View style={[styles.schoolTable,{width:schoolWidth}]}>{titleBar('SCHOOL SUMMARY')}{schoolRows.map((row,index)=><View key={'school'+index} style={[styles.keyRow,{minHeight:15}]}><View style={styles.keyCell}><Text style={styles.kvLabel}>{row[0]}</Text></View><View style={[styles.keyCell,{borderRightWidth:0}]}><Text style={styles.kvValue}>{row[0].toLowerCase().includes('fees')?money(row[1]):textValue(row[1])}</Text></View></View>)}</View>
      : null},
    {rank:sectionRank(['affective-assessment','affective'],5),key:'affective',node:layout.affective?domain('AFFECTIVE',affectiveTraits,affectiveValues,domainWidth):null},
    {rank:sectionRank(['psychomotor-assessment','psychomotor'],6),key:'psychomotor',node:layout.psychomotor?domain('PSYCHOMOTOR',psychomotorTraits,psychomotorValues,domainWidth):null},
  ].filter(item=>item.node).sort((a,b)=>a.rank-b.rank);
  const schoolDomainBlock=schoolDomainParts.length && design.id!=='citadel-original-sample' ? <View style={[styles.section,styles.schoolDomainRow]} wrap={false}>
    {schoolDomainParts.map(item=><React.Fragment key={item.key}>{item.node}</React.Fragment>)}
  </View> : null;
  const commentsBlock=sectionEnabled('comments') ? <View style={styles.section} wrap={false}>
    <View style={styles.commentRow}>
      <View style={{flexGrow:1,flexBasis:0}}>
        {titleBar('PRINCIPAL COMMENT')}<View style={styles.commentBox}><Text style={styles.commentText}>{principalComment}</Text></View>
      </View>
      <View style={{flexGrow:1,flexBasis:0}}>
        {titleBar('CLASS TEACHER COMMENT')}<View style={styles.commentBox}><Text style={styles.commentText}>{classTeacherComment}</Text></View>
      </View>
    </View>
    {design.sample ? <View style={{flexDirection:'row',alignItems:'flex-end',marginTop:2,gap:8}}>
      <View style={{flex:1,alignItems:'center'}}>
        {assets.principalSignature?<Image src={assets.principalSignature} style={{width:82,height:design.id==='coming-kings-original-sample'?14:18,objectFit:'contain'}}/>:<View style={{height:8,borderBottomWidth:0.7,borderColor:theme.ink,width:82}}/>}
        {principalName?<Text style={styles.signatureValue}>{principalName}</Text>:null}<Text style={styles.signatureLabel}>{data.principalDesignation || 'Principal'}</Text>
      </View>
      <View style={{flex:1,alignItems:'center'}}>
        {assets.teacherSignature?<Image src={assets.teacherSignature} style={{width:82,height:design.id==='coming-kings-original-sample'?14:18,objectFit:'contain'}}/>:<View style={{height:8,borderBottomWidth:0.7,borderColor:theme.ink,width:82}}/>}
        {teacherName?<Text style={styles.signatureValue}>{teacherName}</Text>:null}<Text style={styles.signatureLabel}>{data.staffDesignation || data.teacherDesignation || 'Class Teacher'}</Text>
      </View>
      {assets.qr?<View style={{width:58,alignItems:'center',justifyContent:'flex-end'}}>
        <Image src={assets.qr} style={{width:38,height:38}}/>
        <Text wrap={false} style={{fontSize:5.8,color:'#4B5563',textAlign:'center',width:58}}>Scan to verify</Text>
      </View>:null}
    </View> : <View style={styles.commentRow}>
      <View style={{flexGrow:1,flexBasis:0,alignItems:'center',marginTop:3}}>
        {assets.principalSignature?<Image src={assets.principalSignature} style={{width:82,height:18,objectFit:'contain'}}/>:<View style={{height:12,borderBottomWidth:0.7,borderColor:theme.ink,width:82}}/>}
        {principalName?<Text style={styles.signatureValue}>{principalName}</Text>:null}<Text style={styles.signatureLabel}>{data.principalDesignation || 'Principal'}</Text>
      </View>
      <View style={{flexGrow:1,flexBasis:0,alignItems:'center',marginTop:3}}>
        {assets.teacherSignature?<Image src={assets.teacherSignature} style={{width:82,height:18,objectFit:'contain'}}/>:<View style={{height:12,borderBottomWidth:0.7,borderColor:theme.ink,width:82}}/>}
        {teacherName?<Text style={styles.signatureValue}>{teacherName}</Text>:null}<Text style={styles.signatureLabel}>{data.staffDesignation || data.teacherDesignation || 'Class Teacher'}</Text>
      </View>
    </View>}
  </View> : null;
  const schoolSummaryItems=[
    ['Term closes',closeDate,false],
    ['Next term begins',resumeDate,false],
    ['Next term fees',!design.sample&&reportShow.nextTermAndFees===false?null:(feeConfig.amount ?? data.nextTermFees ?? data.schoolFees),true],
    ...(feeConfig.note?[['Fee notes',feeConfig.note,false]]:[]),
  ];
  const schoolSummaryBlock=design.sample&&sectionEnabled('school-summary') ? <View style={styles.section} wrap={false}>
    {titleBar('SCHOOL SUMMARY')}
    {design.id==='citadel-original-sample'
      ? <View style={{width:'100%',borderWidth:0.5,borderColor:theme.border}}>
          <View style={{flexDirection:'row',backgroundColor:theme.stripe,borderBottomWidth:0.5,borderColor:theme.border}}>
            <View style={{width:'46%',paddingHorizontal:3,paddingVertical:2,borderRightWidth:0.5,borderColor:theme.border}}><Text style={{fontSize:6,color:theme.muted,fontWeight:'bold'}}>ITEM</Text></View>
            <View style={{width:'54%',paddingHorizontal:3,paddingVertical:2}}><Text style={{fontSize:6,color:theme.muted,fontWeight:'bold'}}>DETAILS</Text></View>
          </View>
          {schoolSummaryItems.map(([label,value,isMoney],index)=><View key={label} style={{flexDirection:'row',borderBottomWidth:index===schoolSummaryItems.length-1?0:0.5,borderColor:theme.border}}>
            <View style={{width:'46%',paddingHorizontal:3,paddingVertical:3,borderRightWidth:0.5,borderColor:theme.border}}><Text style={{fontSize:6.2,color:theme.muted}}>{label}</Text></View>
            <View style={{width:'54%',paddingHorizontal:3,paddingVertical:3}}><Text style={{fontSize:7,color:theme.ink,fontWeight:'bold'}}>{value==null||value===''?DASH:isMoney?money(value):textValue(value)}</Text></View>
          </View>)}
        </View>
      : <View style={{width:'100%',flexDirection:'row',borderWidth:0.5,borderColor:theme.border}}>
          {schoolSummaryItems.map(([label,value,isMoney],index)=><View key={label} style={{flexGrow:1,flexBasis:0,minWidth:0,paddingHorizontal:5,paddingVertical:2,borderRightWidth:index===schoolSummaryItems.length-1?0:0.5,borderColor:theme.border}}>
            <Text style={{fontSize:6.5,color:theme.muted,marginBottom:1}}>{label}</Text>
            <Text style={{fontSize:8,color:theme.ink,fontWeight:'bold'}}>{value==null||value===''?DASH:isMoney?money(value):textValue(value)}</Text>
          </View>)}
        </View>}
  </View> : null;
  const gradeKeyBlock=sectionEnabled('grade-key')&&(gradeRows.length||design.sample) ? <View style={[styles.summaryTable,design.id==='citadel-original-sample'?{width:'100%',flexGrow:0,flexBasis:'auto'}:null]}>{titleBar('KEY TO GRADES')}{design.id==='modern-banner'
    ? <View style={{flexDirection:'row',flexWrap:'wrap',padding:3,backgroundColor:theme.stripe}}>{gradeRows.map((row,index)=><Text key={'grade'+index} style={{fontSize:6.5,color:theme.ink,marginRight:5}}>{row[0]} · {row[1]}</Text>)}</View>
    : design.id==='nigerian-dense'
      ? <View style={{flexDirection:'row',flexWrap:'wrap',borderTopWidth:0.5,borderLeftWidth:0.5,borderColor:theme.border}}>{gradeRows.map((row,index)=><View key={'grade'+index} style={{width:'33.333%',padding:3,borderRightWidth:0.5,borderBottomWidth:0.5,borderColor:theme.border,alignItems:'center'}}><Text style={{fontSize:6.5,color:theme.muted}}>{row[0]}</Text><Text style={{fontSize:8,fontWeight:'bold',color:theme.accent}}>{row[1]}</Text></View>)}</View>
      : <View style={styles.table}>{gradeRows.map((row,index)=><View key={'grade'+index} style={[styles.keyRow,{height:Math.max(10,(design.sample?60:78)/gradeRows.length),minHeight:Math.max(10,(design.sample?60:78)/gradeRows.length)}]}><View style={styles.keyCell}><Text style={styles.kvLabel}>{row[0]}</Text></View><View style={[styles.keyCell,{borderRightWidth:0}]}><Text style={styles.kvValue}>{row[1]}</Text></View></View>)}</View>}</View> : null;
  const performanceSummaryBlock=<View style={[styles.section,{width:'100%'}]}>{titleBar('PERFORMANCE SUMMARY')}<View style={{width:'100%',flexDirection:'row',flexWrap:'wrap',borderWidth:0.5,borderColor:theme.border}}>{performanceRows.map((row,index)=><View key={'performance-'+index} style={{flexGrow:1,flexBasis:'13%',minWidth:66,paddingHorizontal:4,paddingVertical:design.sample?2:3,borderRightWidth:0.5,borderBottomWidth:0.5,borderColor:theme.border}}><Text style={{fontSize:6.5,color:theme.muted}}>{row[0]}</Text><Text style={{fontSize:8.5,fontWeight:'bold',color:theme.ink}}>{textValue(row[1])}</Text></View>)}</View></View>;
  const summaryParts=[
    {rank:sectionRank(['summary'],3),key:'summary',node:sectionEnabled('summary')?(design.sample?performanceSummaryBlock:pairTable('SUBJECT PERFORMANCE SUMMARY',performanceRows)):null},
    {rank:sectionRank(['attendance'],4),key:'attendance',node:sectionEnabled('attendance')&&attendanceRows.length?pairTable('ATTENDANCE SUMMARY',attendanceRows,design.id==='citadel-original-sample'?'100%':undefined):null},
    {rank:sectionRank(['grade-key'],5),key:'grade-key',node:gradeKeyBlock},
  ].filter(item=>item.node).sort((a,b)=>a.rank-b.rank);
  const citadelTableWidth=555*0.68;
  const citadelSubjectWidth=Math.min(154,citadelTableWidth*0.42);
  const citadelRemarkWidth=44;
  const citadelGradeWidth=28;
  const citadelOtherWidth=(citadelTableWidth-citadelSubjectWidth-citadelRemarkWidth-citadelGradeWidth)/Math.max(1,tableColumns.length-3);
  const citadelColumnWidth=column=>column.id==='subject'?citadelSubjectWidth:column.id==='remark'?citadelRemarkWidth:column.id==='grade'?citadelGradeWidth:citadelOtherWidth;
  const citadelResultsBlock=<View style={[styles.section,{width:'68%'}]}>{titleBar('SUBJECT RESULTS')}<View style={styles.table}><View fixed style={styles.tableHead}>{tableColumns.map(column=><View key={column.id} style={[styles.th,{width:citadelColumnWidth(column)}]}><Text style={styles.thText}>{({no:'No.',subject:'Subject',ca1:'CA1',ca2:'CA2',ca3:'CA3',exam:'Exam',total:'Total',grade:'Grade',remark:'Remark'})[column.id]}</Text></View>)}</View>{subjects.slice(0,design.layout==='results-with-sidebar'?14:subjects.length).map((subject,index)=>{const subjectName=subject.subject||subject.subjectName||subject.learningArea||subject.name||'';const rowHeight=design.layout==='results-with-sidebar'?Math.max(16,subjectName.length>26?18:16):Math.max(layout.rowHeight,subjectName.length>28?28:layout.rowHeight);const gradeColor=subject.gradeColor||subject.color||gradeColorFor(subject.grade);return <View key={subject.id||subject.subject||index} wrap={false} style={[styles.tr,{height:rowHeight,backgroundColor:index%2===0?theme.stripe:'#FFFFFF'}]}>{tableColumns.map((column,columnIndex)=>{const value=column.id==='no'?index+1:column.id==='subject'?subjectName:subject[column.id];return <View key={column.id} style={[styles.td,{width:citadelColumnWidth(column),height:rowHeight},columnIndex===tableColumns.length-1?{borderRightWidth:0}:null]}>{column.id==='subject'?<Text style={{fontSize:fontSize,color:theme.ink,textAlign:'left',width:Math.max(40,Number(citadelColumnWidth(column))-12)}}>{String(subjectName)}</Text>:design.sample&&column.id==='grade'&&value!=null&&value!==''?<View style={{backgroundColor:lightTint(gradeColor),borderWidth:0.8,borderColor:gradeColor,borderRadius:4,paddingHorizontal:4,paddingVertical:1}}><Text style={{fontSize:fontSize-1,fontWeight:'bold',color:design.sample?'#1F2937':'#FFFFFF'}}>{String(value)}</Text></View>:<Text style={styles.tdText}>{textValue(value)}</Text>}</View>;})}</View>;})}</View></View>;
  const citadelLayoutBlock=design.layout==='results-with-sidebar' ? <View style={{flexDirection:'row',gap:8,alignItems:'flex-start',marginTop:3}}>
    {citadelResultsBlock}
    <View style={{width:'30%'}}>{summaryParts.find(item=>item.key==='attendance')?.node}{summaryParts.find(item=>item.key==='grade-key')?.node}{design.id==='citadel-original-sample'?schoolSummaryBlock:null}</View>
  </View> : null;
  const citadelContinuationResultsBlock=subjects.length>14 ? <View style={[styles.section,{width:'68%'}]}>{titleBar('SUBJECT RESULTS — CONTINUED')}<View style={styles.table}><View fixed style={styles.tableHead}>{tableColumns.map(column=><View key={column.id} style={[styles.th,{width:citadelColumnWidth(column)}]}><Text style={styles.thText}>{({no:'No.',subject:'Subject',ca1:'CA1',ca2:'CA2',ca3:'CA3',exam:'Exam',total:'Total',grade:'Grade',remark:'Remark'})[column.id]}</Text></View>)}</View>{subjects.slice(14).map((subject,offset)=>{const index=offset+14;const subjectName=subject.subject||subject.subjectName||subject.learningArea||subject.name||'';const rowHeight=design.layout==='results-with-sidebar'?Math.max(15,subjectName.length>26?20:15):Math.max(layout.rowHeight,subjectName.length>28?28:layout.rowHeight);const gradeColor=subject.gradeColor||subject.color||gradeColorFor(subject.grade);return <View key={subject.id||subject.subject||index} wrap={false} style={[styles.tr,{height:rowHeight,backgroundColor:index%2===0?theme.stripe:'#FFFFFF'}]}>{tableColumns.map((column,columnIndex)=>{const value=column.id==='no'?index+1:column.id==='subject'?subjectName:subject[column.id];return <View key={column.id} style={[styles.td,{width:citadelColumnWidth(column),height:rowHeight},columnIndex===tableColumns.length-1?{borderRightWidth:0}:null]}>{column.id==='subject'?<Text style={{fontSize:fontSize,color:theme.ink,textAlign:'left',width:Math.max(40,Number(citadelColumnWidth(column))-12)}}>{String(subjectName)}</Text>:design.sample&&column.id==='grade'&&value!=null&&value!==''?<View style={{backgroundColor:lightTint(gradeColor),borderWidth:0.8,borderColor:gradeColor,borderRadius:4,paddingHorizontal:4,paddingVertical:1}}><Text style={{fontSize:fontSize-1,fontWeight:'bold',color:design.sample?'#1F2937':'#FFFFFF'}}>{String(value)}</Text></View>:<Text style={styles.tdText}>{textValue(value)}</Text>}</View>;})}</View>;})}</View></View> : null;

  const sampleContinuationResultsBlock=design.sample&&design.layout!=='results-with-sidebar'&&subjects.length>14 ? <View style={[styles.section,{width:'100%'}]}>{titleBar('SUBJECT RESULTS — CONTINUED')}<View style={styles.table}><View fixed style={styles.tableHead}>{tableColumns.map(column=><View key={column.id} style={[styles.th,{width:column.width}]}><Text style={styles.thText}>{({no:'No.',subject:'Subject',ca1:'CA1',ca2:'CA2',ca3:'CA3',exam:'Exam',total:'Total',grade:'Grade',remark:'Remark'})[column.id]}</Text></View>)}</View>{subjects.slice(14).map((subject,offset)=>{const index=offset+14;const subjectName=subject.subject||subject.subjectName||subject.learningArea||subject.name||'';const rowHeight=Math.max(layout.rowHeight,subjectName.length>28?28:layout.rowHeight);const gradeColor=subject.gradeColor||subject.color||gradeColorFor(subject.grade);return <View key={subject.id||subject.subject||index} wrap={false} style={[styles.tr,{height:rowHeight,backgroundColor:index%2===0?theme.stripe:'#FFFFFF'}]}>{tableColumns.map((column,columnIndex)=>{const value=column.id==='no'?index+1:column.id==='subject'?subjectName:subject[column.id];const isLeft=column.id==='subject';return <View key={column.id} style={[styles.td,{width:column.width,height:rowHeight},...(isLeft?[styles.leftCell]:[]),columnIndex===tableColumns.length-1?{borderRightWidth:0}:null]}>{column.id==='subject'?<Text style={{fontSize:fontSize,color:theme.ink,textAlign:'left',width:Math.max(40,Number(column.width)-12)}}>{String(subjectName)}</Text>:design.sample&&column.id==='grade'&&value!=null&&value!==''?<View style={{backgroundColor:lightTint(gradeColor),borderWidth:0.8,borderColor:gradeColor,borderRadius:5,paddingHorizontal:5,paddingVertical:2}}><Text style={{fontSize:fontSize-1,fontWeight:'bold',color:design.sample?'#1F2937':'#FFFFFF',textAlign:'center'}}>{String(value)}</Text></View>:<Text style={styles.tdText}>{textValue(value)}</Text>}</View>;})}</View>;})}</View></View> : null;
  const citadelDomainsBlock=<View style={[styles.section,{flexDirection:'row',gap:8,alignItems:'stretch'}]} wrap={false}>
    {layout.psychomotor?domain('PSYCHOMOTOR',psychomotorTraits,psychomotorValues,'49%'):null}
    {layout.affective?domain('AFFECTIVE',affectiveTraits,affectiveValues,'49%'):null}
  </View>;
  const footerContent=sectionEnabled('footer') && ((!design.sample&&nextTermRows.length>0) || Boolean(template.footerText) || (design.sample&&assets.qr)) ? <View fixed style={styles.footer}>
    <View style={styles.footerRule}/>
    <View style={{width:'100%',flexDirection:'row',alignItems:'flex-end',justifyContent:'space-between'}}>
      <View style={{flexGrow:1,flexBasis:0,paddingRight:design.sample&&assets.qr?8:0}}>
        {!design.sample&&reportShow.nextTermAndFees!==false&&nextTermRows.length?<Text style={styles.footerText}>{nextTermRows.map(row=>row[0]+': '+(row[0].toLowerCase().includes('fees')?money(row[1]):textValue(row[1]))).join(' · ')}</Text>:null}
        {template.footerText?<Text style={[styles.footerText,{textAlign:design.sample?'left':'center'}]}>{template.footerText}</Text>:null}
      </View>

    </View>
  </View>:null;
  const orderedPrimaryBlocks=[
    {rank:sectionRank(['header'],0),key:'header',node:<>{sectionEnabled('header') ? <><View style={[styles.header,design.id==='citadel-original-sample'?{borderBottomWidth:2,borderColor:theme.accent,paddingBottom:4}:null]}>
      <View style={styles.logoSlot}>{logo && showLogo ? <Image src={logo} style={styles.logo}/> : null}</View>
      <View style={styles.headerText}>
        <Text style={styles.schoolName}>{String(school.name || '').toUpperCase()}</Text>
        {school.motto ? <Text style={styles.motto}>{school.motto}</Text> : null}
        {school.address ? <Text style={styles.headerLine}>{school.address}</Text> : null}
        {(school.phone || school.email) ? <Text style={styles.headerLine}>{[school.phone ? 'Tel: '+school.phone : '',school.email ? 'Email: '+school.email : ''].filter(Boolean).join(' | ')}</Text> : null}
      </View>
      <View style={styles.rightSlot}>{showPhoto ? <Image src={assets.photo} style={styles.photo}/> : showPhotoPlaceholder ? <View style={styles.photoPlaceholder}><View style={{width:13,height:13,borderRadius:7,backgroundColor:'#94A3B8',marginBottom:3}}/><View style={{width:29,height:14,borderTopLeftRadius:14,borderTopRightRadius:14,backgroundColor:'#94A3B8'}}/></View> : null}{template.features?.showQR && assets.qr && !design.sample ? <><Image src={assets.qr} style={styles.qrImage}/><Text style={styles.qrCaption}>Scan to verify authenticity</Text></> : null}</View>
    </View>
    <View style={styles.reportBar}>
      <Text style={styles.reportTitle}>{design.id==='nigerian-dense'?'PRIMARY / SECONDARY SCHOOL REPORT SHEET':(data.reportTitle || 'STUDENT ACADEMIC REPORT CARD')}</Text>
      <Text style={styles.reportSub}>{data.term} | {data.session} Session</Text>

    </View>
    </> : null}</>},
    {rank:sectionRank(['student-info'],1)+0.1,key:'modern-stats',node:<>{['modern-banner','coming-kings-original-sample'].includes(design.id) && sectionEnabled('student-info') && modernStatItems.length ? <View style={{flexDirection:'row',justifyContent:'space-between',backgroundColor:'#EEF5F2',borderRadius:6,padding:6,marginTop:5}}>
      {modernStatItems.map(([label,value])=><View key={label} style={{flexGrow:1,alignItems:'center'}}><Text style={{fontSize:7,color:theme.muted}}>{label}</Text><Text style={{fontSize:10,fontWeight:'bold',color:theme.accent}}>{textValue(value)}</Text></View>)}
    </View> : null}</>},
    {rank:sectionRank(['student-info'],1),key:'student-info',node:design.sample?<View wrap={false} style={[styles.section,{width:'100%',borderWidth:0.5,borderColor:theme.border,backgroundColor:'#FFFFFF'}]}>
      {infoRowGroups.map((rows,rowIndex)=><View key={'student-info-row-'+rowIndex} style={[styles.keyRow,{width:'100%',height:32,minHeight:32}]}>{rows.map(([label,value])=><View key={label} style={[styles.keyCell,{width:(100/rows.length)+'%',height:32,borderBottomWidth:0.5}]}><Text style={styles.kvLabel}>{label}</Text><Text style={styles.kvValue}>{textValue(value)}</Text></View>)}</View>)}
    </View>:<><View style={styles.section}>
      <View style={styles.grid}>{infoRowGroups.map((rows,rowIndex)=><View key={'info-row-'+rowIndex} style={styles.infoRow}>{rows.map((row,cellIndex)=>{const width=longStudentName?(rowIndex===0?(cellIndex===0?'50%':'25%'):(rows.length===3?'33.333%':'50%')):rows.some(item=>item[0]==='Admission No.')?(row[0]==='Admission No.'?'32%':'22.666%'):'25%';return <View key={row[0]} style={[styles.infoCell,{width}]}><Text style={{fontSize:8.5,color:theme.ink}}>{String(row[0]).replace(/[–—-]$/,'')}: {row[1]==null||row[1]===''?DASH:String(row[1]).replace(/^\\s*[-–—]\\s*(?=\\S)/,'')}</Text></View>;})}</View>)}</View>
    </View></>},
    {rank:sectionRank(['results'],2),key:'results',node:design.layout==='results-with-sidebar'?null:<><View style={styles.section}>
      {titleBar(design.id==='nursery-ratings'?'LEARNING AREAS':'SUBJECT RESULTS')}
      <View style={styles.table}>
        <View fixed style={styles.tableHead}>
          {tableColumns.map(column=><View key={column.id} style={[styles.th,{width:column.width}]}><Text style={styles.thText}>{({no:'No.',subject:design.id==='nursery-ratings'?'Learning area':'Subject',ca1:'CA1',ca2:'CA2',ca3:'CA3',exam:'Exam',total:'Total',grade:'Grade',remark:'Remark',classAverage:'C. Avg.',subjectPosition:'Position',teacherInitials:'Teacher',highest:'Highest',lowest:'Lowest'})[column.id]}</Text></View>)}
        </View>
        {(design.sample && subjects.length>14 ? subjects.slice(0,14) : subjects).map((subject,index)=>{
          const subjectName=subject.subject || subject.subjectName || subject.learningArea || subject.name || '';
          const rowHeight=Math.max(layout.rowHeight,subjectName.length>28?28:layout.rowHeight);
          const remarkColor=subject.gradeColor || subject.color || gradeColorFor(subject.grade);
          return <View key={subject.id || subject.subject || index} wrap={false} style={[styles.tr,{height:rowHeight,backgroundColor:index%2===0?theme.stripe:'#FFFFFF'}]}>
            {tableColumns.map((column,columnIndex)=>{
              const value=column.id==='no'?index+1:column.id==='subject'?subjectName:subject[column.id];
              const isLeft=column.id==='subject';
              const cellStyle=[styles.td,{width:column.width,height:rowHeight},...(isLeft?[styles.leftCell]:[])];
              const textStyle=[styles.tdText,...(isLeft?[styles.leftText,{lineHeight:fontSize+1,width:'100%',color:theme.ink}]:[])];
              return <View key={column.id} style={[cellStyle,columnIndex===tableColumns.length-1?{borderRightWidth:0}:null]}>{column.id==='subject'
                ? <Text style={{fontSize:fontSize,color:theme.ink,textAlign:'left',width:Math.max(40,Number(column.width)-12)}}>{String(subjectName)}</Text>
                : column.id==='grade'&&value!=null&&value!==''
                  ? <View style={{backgroundColor:lightTint(remarkColor),borderWidth:0.8,borderColor:remarkColor,borderRadius:5,paddingHorizontal:5,paddingVertical:2}}><Text style={{fontSize:fontSize-1,fontWeight:'bold',color:design.sample?'#1F2937':'#FFFFFF',textAlign:'center'}}>{String(value)}</Text></View>
                  : column.id==='remark'&&!design.sample&&value!=null&&value!==''
                  ? <View style={{backgroundColor:lightTint(remarkColor),borderWidth:0.8,borderColor:remarkColor,borderRadius:5,paddingHorizontal:5,paddingVertical:2}}><Text style={{fontSize:fontSize-1,fontWeight:'bold',color:design.sample?'#1F2937':'#FFFFFF',textAlign:'center'}}>{String(value)}</Text></View>
                  : <Text style={textStyle}>{textValue(value)}</Text>}</View>;
            })}
          </View>;
        })}
      </View>
      {summary.subjectsWithResults < summary.subjectsOffered ? <Text style={{fontSize:7.5,color:theme.muted,marginTop:2}}>Some results are incomplete. Overall results are pending.</Text> : null}
    </View></>},
    {rank:sectionRank(['summary','attendance','grade-key'],3),key:'summary-group',node:<>{design.id==='nursery-ratings' ? (sectionEnabled('grade-key')&&gradeRows.length ? <View style={{flexDirection:'row',flexWrap:'wrap',marginTop:5,padding:5,backgroundColor:theme.stripe,borderRadius:5}}>{gradeRows.map((row,index)=><Text key={'nursery-grade-'+index} style={{fontSize:7,color:theme.ink,marginRight:8}}>{row[0]} · {row[1]}</Text>)}</View>:null) : design.layout==='results-with-sidebar' ? <>{citadelLayoutBlock}{sectionEnabled('summary')?performanceSummaryBlock:null}</> : design.sample ? <>{sectionEnabled('summary')?performanceSummaryBlock:null}<View style={[styles.section,styles.summaryRow]} wrap={false}>{summaryParts.filter(item=>item.key!=='summary').map(item=><React.Fragment key={item.key}>{item.node}</React.Fragment>)}</View></> : summaryParts.length ? <View style={[styles.section,styles.summaryRow]} wrap={false}>{summaryParts.map(item=><React.Fragment key={item.key}>{item.node}</React.Fragment>)}</View> : null}</>},
    {rank:sectionRank(['school-summary','affective-assessment','psychomotor-assessment'],4),key:'school-domains',node:!layout.continuationRequired ? <>{design.layout==='results-with-sidebar'?citadelDomainsBlock:schoolDomainBlock}</> : null},
    {rank:sectionRank(['school-summary'],4.8),key:'school-summary',node:design.id!=='citadel-original-sample'&&!layout.continuationRequired?schoolSummaryBlock:null},
    {rank:sectionRank(['comments'],5),key:'comments',node:!layout.continuationRequired ? <>{commentsBlock}</> : null},
    {rank:sectionRank(['footer'],6),key:'footer',node:sectionEnabled('footer')&&(!design.sample||!layout.continuationRequired)?footerContent:null},
  ].sort((a,b)=>a.rank-b.rank);
  return <><Page size="A4" style={styles.page} wrap>
    {template.features?.showWatermark && design.pageDecor?.watermark && logo ? <Image fixed src={logo} style={{position:'absolute',top:245,left:205,width:150,height:150,opacity:0.06,objectFit:'contain'}}/> : null}
    {orderedPrimaryBlocks.filter(block=>block.key==='header').map(block=><React.Fragment key={block.key}>{block.node}</React.Fragment>)}
    {orderedPrimaryBlocks.filter(block=>block.key!=='header').map(block=><React.Fragment key={block.key}>{block.node}</React.Fragment>)}
  </Page>
  {layout.continuationRequired ? <Page size="A4" style={styles.page} wrap>
    <View style={{height:38,justifyContent:'center',borderBottomWidth:0.7,borderColor:theme.border,marginBottom:8}}>
      <Text style={{fontSize:8,fontWeight:'bold',color:theme.accent}}>{String(school.name||'').toUpperCase()} · REPORT CARD CONTINUED</Text>
      <Text style={{fontSize:7,color:theme.muted}}>{student.name || ''} · {data.term || ''} {data.session || ''}</Text>
    </View>
    {design.layout==='results-with-sidebar'?citadelContinuationResultsBlock:sampleContinuationResultsBlock}{design.layout==='results-with-sidebar'?citadelDomainsBlock:schoolDomainBlock}{design.id!=='citadel-original-sample'&&sectionEnabled('school-summary')?schoolSummaryBlock:null}{commentsBlock}{sectionEnabled('footer')?footerContent:null}
  </Page> : null}
  </>;
}