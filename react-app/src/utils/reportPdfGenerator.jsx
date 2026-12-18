import React from 'react';
import { resolveLayout } from './resolveReportLayout.js';
import { chunkArray, mergePdfParts } from './reportPdfChunks.js';

const DASH = '—';
const textValue = value => value === null || value === undefined || value === '' ? DASH : String(value);
const money = value => {
  if (value === null || value === undefined || value === '') return DASH;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? 'NGN ' + numeric.toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2}) : String(value);
};
let cachedLogo = null;

async function logoDataUrl(source) {
  if (!source) return null;
  if (source.startsWith('data:')) return source;
  if (cachedLogo?.source === source) return cachedLogo.value;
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
    cachedLogo = {source,value};
    return value;
  } catch { return null; }
}

function hydrate(data) {
  const meta = data.meta || {};
  const reportSettings = data.reportSettings || meta.reportSettings || {};
  const level = data.student?.level || meta.class?.level || '';
  const header = reportSettings.header || {};
  const layout = reportSettings.layouts?.[level] || {};
  const school = data.school || meta.school || {};
  return {
    ...data,
    school:{...school,motto:header.motto || school.motto,phone:header.phone || school.phone,email:header.email || school.email},
    term:data.term || meta.term || 'First Term',
    session:data.session || meta.session || meta.year || '',
    reportTitle:data.reportTitle || meta.reportTitle || 'STUDENT ACADEMIC REPORT CARD',
    gradeKey:data.gradeKey || meta.gradeKey || reportSettings.gradeKeys?.[level] || [],
    nextTermBegins:data.nextTermBegins ?? meta.nextTermBegins,
    period:data.period || meta.period || reportSettings.period || {},
    fees:data.fees || meta.fees || reportSettings.fees || {},
    reportSettings,
    customFields:data.customFields || meta.customFields || layout.customFields || [],
  };
}

export async function generatePdfBlob(template, students, {onProgress=()=>{},signal}={}) {
  if (!Array.isArray(students) || !students.length) throw new Error('At least one student report is required.');
  const {pdf,Document,Page,Text,View,Image,StyleSheet,Font} = await import('@react-pdf/renderer');
  Font.registerHyphenationCallback(word => [word]);
  const records = students.map(hydrate);
  const logo = records[0]?.reportSettings?.header?.showLogo === false ? null : await logoDataUrl(records[0]?.school?.logoUrl || records[0]?.school?.logo || null);
  const chunks = chunkArray(records,10);
  const parts = [];
  let completed = 0;
  for (let chunkIndex=0;chunkIndex<chunks.length;chunkIndex+=1) {
    if (signal?.aborted) throw new DOMException('PDF generation cancelled.','AbortError');
    const docs = React.createElement(Document,null,...chunks[chunkIndex].map((data,index) =>
      React.createElement(ReportCard,{key:completed+index,template,data,logo,components:{Page,Text,View,Image,StyleSheet}})));
    const blob = await pdf(docs).toBlob();
    parts.push(new Uint8Array(await blob.arrayBuffer()));
    completed += chunks[chunkIndex].length;
    onProgress(completed,records.length);
    if (chunkIndex+1<chunks.length) await new Promise(resolve => setTimeout(resolve,0));
  }
  if (signal?.aborted) throw new DOMException('PDF generation cancelled.','AbortError');
  return mergePdfParts(parts);
}

function ReportCard({template,data,logo,components}) {
  const {Page,Text,View,Image,StyleSheet}=components;
  const school=data.school || {};
  const student=data.student || {};
  const theme={accent:template.theme?.accent || '#4b947e',border:'#cbd5e1',ink:template.theme?.ink || '#172033',muted:'#64748b',stripe:'#f8fafc'};
  const layout=resolveLayout(template,data,{availableWidth:539,availableHeight:786});
  const subjectCount=data.subjects?.length || 0;
  const fontSize=layout.tableFontSize;
  const level=String(student.level || student.educationLevel || '').toLowerCase();
  const secondary=/secondary|jss|sss|senior|junior/.test(level);
  const settings=data.reportSettings || {};
  const period=data.period || {};
  const feeLevel=student.level || student.educationLevel || '';
  const feeConfig=data.fees?.[feeLevel] || data.fees?.[String(feeLevel).toLowerCase()] || {};
  const closeDate=period.schoolCloses || data.schoolCloses || data.meta?.schoolCloses;
  const resumeDate=period.nextTermBegins || period.schoolResumes || data.schoolResumes;
  const customFields=Array.isArray(data.customFields) ? data.customFields : [];
  const schoolRows=[
    ['School closes on',closeDate],
    ['School resumes on',resumeDate],
    ['Next Term School Fees ('+feeLevel+')',feeConfig.amount ?? data.nextTermFees ?? data.schoolFees],
    ...(feeConfig.note ? [['School Fees Note',feeConfig.note]] : []),
    ...customFields.map(item=>[item.label,item.value]),
  ].filter(row=>row[1] !== null && row[1] !== undefined && row[1] !== '');
  const development=data.development || data.developmentAssessment || {};
  const ratings=development.ratings || data.ratings || {};
  const devSettings=development.settings || data.developmentSettings || {};
  const affectiveTraits=devSettings.affectiveTraits || development.affectiveTraits || data.affectiveTraits || [];
  const psychomotorTraits=devSettings.psychomotorTraits || development.psychomotorTraits || data.psychomotorTraits || [];
  const affectiveValues=ratings.affective || data.affective || {};
  const psychomotorValues=ratings.psychomotor || data.psychomotor || {};
  const ratingScale=devSettings.ratingScale || development.ratingScale || data.ratingScale || [];
  const scaleNote=ratingScale.map(item=>String(item.score)+' = '+item.label).join(' · ');
  const summary=data.summary || {};
  const attendance=data.attendance || {};
  const gradeKey=data.gradeKey || []; const showLogo=data.reportSettings?.header?.showLogo !== false;
  const subjects=data.subjects || [];
  const commentFields=[
    ['CLASS TEACHER\'S COMMENT',data.teacherComment || development.teacherComment],
    ['HEAD TEACHER\'S COMMENT',data.headTeacherComment],
    ['PRINCIPAL\'S COMMENT',data.principalComment],
  ].filter(item=>item[1]);
  const secondaryComments=[
    ['CLASS TEACHER\'S COMMENT',data.teacherComment || development.teacherComment],
    ['PRINCIPAL\'S COMMENT',data.principalComment],
  ].filter(item=>item[1]);
  const styles=StyleSheet.create({
    page:{paddingTop:28,paddingHorizontal:28,paddingBottom:34,fontFamily:'Helvetica',fontSize:9,color:theme.ink,backgroundColor:'#ffffff'},
    header:{height:74,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
    logoSlot:{width:66,height:62,justifyContent:'center',alignItems:'flex-start'},
    logo:{width:56,height:56,objectFit:'contain'},
    headerText:{flexGrow:1,flexBasis:0,alignItems:'center',justifyContent:'center',paddingHorizontal:2},
    rightSlot:{width:66},
    schoolName:{fontSize:12,fontWeight:'bold',color:theme.accent,textAlign:'center',lineHeight:13.5},
    motto:{fontSize:8.5,fontStyle:'italic',color:theme.muted,textAlign:'center',marginTop:3},
    headerLine:{fontSize:8,color:theme.muted,textAlign:'center',marginTop:2},
    reportBar:{marginTop:3,backgroundColor:theme.accent,borderRadius:6,paddingVertical:5,alignItems:'center',justifyContent:'center'},
    reportTitle:{fontSize:12.5,fontWeight:'bold',color:'#ffffff',textAlign:'center'},
    reportSub:{fontSize:9.5,color:'#ffffff',marginTop:2},
    section:{marginTop:5},
    sectionBar:{backgroundColor:theme.accent,borderRadius:5,paddingVertical:4,paddingHorizontal:7,marginBottom:0},
    sectionTitle:{fontSize:9,fontWeight:'bold',color:'#ffffff'},
    grid:{flexDirection:'row',flexWrap:'wrap',borderTopWidth:0.5,borderLeftWidth:0.5,borderColor:theme.border},
    infoCell:{width:'25%',minHeight:25,paddingHorizontal:5,paddingVertical:3,borderRightWidth:0.5,borderBottomWidth:0.5,borderColor:theme.border,justifyContent:'center'},
    smallLabel:{fontSize:7.5,color:theme.muted,marginBottom:2},
    infoValue:{fontSize:9.5,fontWeight:'bold',lineHeight:11,flexWrap:'wrap'},
    table:{borderTopWidth:0.5,borderLeftWidth:0.5,borderColor:theme.border},
    tableHead:{flexDirection:'row',backgroundColor:theme.accent,borderBottomWidth:0.5,borderColor:theme.border},
    th:{height:20,justifyContent:'center',alignItems:'center',paddingHorizontal:2,borderRightWidth:0.5,borderColor:theme.border},
    thText:{fontSize:9,fontWeight:'bold',color:'#ffffff',textAlign:'center'},
    tr:{flexDirection:'row',borderBottomWidth:0.5,borderColor:theme.border},
    td:{justifyContent:'center',alignItems:'center',paddingHorizontal:2,borderRightWidth:0.5,borderColor:theme.border},
    tdText:{fontSize:fontSize,lineHeight:fontSize,textAlign:'center'},
    leftCell:{alignItems:'flex-start',paddingLeft:6},
    leftText:{textAlign:'left'},
    summaryRow:{flexDirection:'row',gap:8,alignItems:'stretch'},
    summaryTable:{flexGrow:1,flexBasis:0},
    keyRow:{flexDirection:'row',minHeight:14,borderBottomWidth:0.5,borderColor:theme.border},
    keyCell:{width:'50%',justifyContent:'center',paddingHorizontal:4,borderRightWidth:0.5,borderColor:theme.border},
    kvLabel:{fontSize:7.5,color:theme.muted},
    kvValue:{fontSize:8,fontWeight:'bold'},
    schoolDomainRow:{flexDirection:'row',gap:8,alignItems:'stretch'},
    schoolTable:{borderTopWidth:0.5,borderLeftWidth:0.5,borderColor:theme.border},
    domainTable:{borderTopWidth:0.5,borderLeftWidth:0.5,borderColor:theme.border,flexGrow:1},
    commentRow:{flexDirection:'row',gap:8},
    commentBox:{borderWidth:0.5,borderColor:theme.border,minHeight:40,padding:5,justifyContent:'center'},
    signatureRow:{flexDirection:'row',marginTop:3,borderWidth:0.5,borderColor:theme.border,minHeight:20},
    signatureCell:{flexGrow:1,borderRightWidth:0.5,borderColor:theme.border,justifyContent:'center',paddingHorizontal:5},
    signatureLabel:{fontSize:7.5,color:theme.muted},
    signatureValue:{fontSize:8,fontWeight:'bold'},
    footer:{position:'absolute',left:28,right:28,bottom:12,alignItems:'center'},
    footerRule:{height:1,backgroundColor:theme.accent,width:'72%',marginBottom:3},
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
  const fieldRows=[
    ['Student Name',student.name],['Admission No.',student.admissionNo],['Gender',student.gender],['Class / Section',student.className || student.class],
    ['Education Level',student.level || student.educationLevel],['Class Position',positionText],
    ['Promotion Recommendation',data.promotion],['Total Students in Class',data.classSize],
  ];
  const cell=(label,value,width='50%')=><View style={[styles.keyRow,{width}]}><View style={styles.keyCell}><Text style={styles.kvLabel}>{label}</Text></View><View style={[styles.keyCell,{borderRightWidth:0}]}><Text style={styles.kvValue}>{textValue(value)}</Text></View></View>;
  const titleBar=title=><View style={styles.sectionBar}><Text style={styles.sectionTitle}>{title}</Text></View>;
  const pairTable=(title,rows,width)=> <View style={[styles.summaryTable,{width}]}>{titleBar(title)}<View style={styles.table}>{rows.map((row,index)=><View key={title+index} style={[styles.keyRow,{minHeight:14}]}><View style={styles.keyCell}><Text style={styles.kvLabel}>{row[0]}</Text></View><View style={[styles.keyCell,{borderRightWidth:0}]}><Text style={styles.kvValue}>{textValue(row[1])}</Text></View></View>)}</View></View>;
  const performanceRows=[
    ['Total subjects',summary.subjectsOffered ?? subjects.length],
    ['Subjects passed',summary.passed],
    ['Subjects failed',summary.failed],
    ['Overall total',summary.overallTotal === undefined ? DASH : summary.overallTotal+' / '+(summary.maximumTotal ?? subjects.length*100)],
    ['Average',summary.average],
    ['Grade',summary.grade],
    ['Position in class',data.classPosition==null?DASH:(typeof data.classPosition==='string'&&/out of|of \d/i.test(data.classPosition)?data.classPosition:ordinal(data.classPosition)+' of '+(data.classSize || DASH))],
  ];
  const attendanceRows=[
    ['Days school opened',attendance.opened],['Days present',attendance.present],['Days late',attendance.late],
    ['Days absent',attendance.absent],['Attendance (%)',attendance.percent],['Status',attendance.status || (attendance.opened == null ? 'Not available' : DASH)],
  ];
  const gradeRows=(gradeKey.length ? gradeKey : []).map(item=>[item.range,(item.grade || '')+' — '+(item.label || item.remark || '')]);
  while(attendanceRows.length<7) attendanceRows.push(['','']);
  while(gradeRows.length<7) gradeRows.push(['','']);
  const domain=(name,traits,values,width)=> <View style={[styles.domainTable,{width}]}>{titleBar(name+' DOMAIN')}<View>{traits.map((trait,index)=><View key={trait.id || trait.label || index} style={[styles.keyRow,{minHeight:14}]}><View style={[styles.keyCell,{width:'68%'}]}><Text style={styles.kvLabel}>{trait.label || trait.name || trait.id}</Text></View><View style={[styles.keyCell,{width:'32%',borderRightWidth:0,alignItems:'center'}]}><Text style={styles.kvValue}>{textValue(values[trait.id])}</Text></View></View>)}</View><Text style={{fontSize:7.5,color:theme.muted,marginTop:2}}>{scaleNote ? 'Scale: '+scaleNote : 'Rating scale'}</Text></View>;
  const domainWidth=layout.domains===2?'31%':'49%';
  const schoolWidth=layout.domains===2?'34%':layout.domains===1?'49%':'100%';
  const hasPrimary=level.includes('primary') || level.includes('nursery');
  const commentHeading=hasPrimary ? 'HEAD TEACHER\'S COMMENT' : 'CLASS TEACHER\'S COMMENT';
  const mainComment=hasPrimary ? (data.headTeacherComment || data.teacherComment) : data.teacherComment;
  const teacherName=data.signatures?.teacherName || data.teacherName || '';
  const principalName=data.signatures?.principalName || data.principalName || '';
  const mainTitle=mainComment ? commentHeading : (commentFields[0]?.[0] || commentHeading);
  const otherComments=secondary ? secondaryComments : [];
  return <Page size="A4" style={styles.page} wrap>
    <View style={styles.header}>
      <View style={styles.logoSlot}>{logo && showLogo ? <Image src={logo} style={styles.logo}/> : null}</View>
      <View style={styles.headerText}>
        <Text style={styles.schoolName}>{String(school.name || '').toUpperCase()}</Text>
        {school.motto ? <Text style={styles.motto}>{school.motto}</Text> : null}
        {school.address ? <Text style={styles.headerLine}>{school.address}</Text> : null}
        {(school.phone || school.email) ? <Text style={styles.headerLine}>{[school.phone ? 'Tel: '+school.phone : '',school.email ? 'Email: '+school.email : ''].filter(Boolean).join(' | ')}</Text> : null}
      </View>
      <View style={styles.rightSlot}/>
    </View>
    <View style={styles.reportBar}>
      <Text style={styles.reportTitle}>STUDENT ACADEMIC REPORT CARD</Text>
      <Text style={styles.reportSub}>{data.term} | {data.session} Session</Text>
    </View>
    <View style={styles.section}>
      <View style={styles.grid}>{fieldRows.map((row,index)=><View key={row[0]} style={styles.infoCell}><Text style={styles.smallLabel}>{row[0]}:</Text><Text style={styles.infoValue}>{textValue(row[1])}</Text></View>)}</View>
    </View>
    <View style={styles.section}>
      {titleBar('SUBJECT RESULTS')}
      <View style={styles.table}>
        <View fixed style={styles.tableHead}>
          {layout.tableColumns.map(column=><View key={column.id} style={[styles.th,{width:column.width}]}><Text style={styles.thText}>{({no:'No.',subject:'Subject',ca1:'CA1',ca2:'CA2',ca3:'CA3',exam:'Exam',total:'Total',grade:'Grade',remark:'Remark'})[column.id]}</Text></View>)}
        </View>
        {subjects.map((subject,index)=><View key={subject.id || subject.subject || index} wrap={false} style={[styles.tr,{height:layout.rowHeight,backgroundColor:index%2===0?'#f8fafc':'#ffffff'}]}>
          {layout.tableColumns.map(column=>{
            const value=column.id==='no'?index+1:subject[column.id];
            const isLeft=column.id==='subject'||column.id==='remark';
            return <View key={column.id} style={[styles.td,{width:column.width,height:layout.rowHeight},isLeft?styles.leftCell:null]}><Text style={[styles.tdText,isLeft?styles.leftText:null,column.id==='remark'?{fontWeight:'bold'}:null]}>{textValue(value)}</Text></View>;
          })}
        </View>)}
      </View>
      {summary.subjectsWithResults < summary.subjectsOffered ? <Text style={{fontSize:7.5,color:theme.muted,marginTop:2}}>Some results are incomplete. Overall results are pending.</Text> : null}
    </View>
    <View style={[styles.section,styles.summaryRow]}>
      {pairTable('SUBJECT PERFORMANCE SUMMARY',performanceRows)}
      {pairTable('ATTENDANCE SUMMARY',attendanceRows)}
      <View style={styles.summaryTable}>{titleBar('KEY TO GRADES')}<View style={styles.table}>{gradeRows.map((row,index)=><View key={'grade'+index} style={styles.keyRow}><View style={styles.keyCell}><Text style={styles.kvLabel}>{row[0]}</Text></View><View style={[styles.keyCell,{borderRightWidth:0}]}><Text style={styles.kvValue}>{row[1]}</Text></View></View>)}</View></View>
    </View>
    <View style={[styles.section,styles.schoolDomainRow]}>
      <View style={[styles.schoolTable,{width:schoolWidth}]}>{titleBar('SCHOOL SUMMARY')}{schoolRows.map((row,index)=><View key={'school'+index} style={[styles.keyRow,{minHeight:15}]}><View style={styles.keyCell}><Text style={styles.kvLabel}>{row[0]}</Text></View><View style={[styles.keyCell,{borderRightWidth:0}]}><Text style={styles.kvValue}>{row[0].toLowerCase().includes('fees')?money(row[1]):textValue(row[1])}</Text></View></View>)}</View>
      {layout.affective ? domain('AFFECTIVE',affectiveTraits,affectiveValues,domainWidth) : null}
      {layout.psychomotor ? domain('PSYCHOMOTOR',psychomotorTraits,psychomotorValues,domainWidth) : null}
    </View>
    <View style={styles.section} wrap={false}>
      {secondary && secondaryComments.length>1
        ? <View style={styles.commentRow}>{secondaryComments.map(item=><View key={item[0]} style={{flexGrow:1,flexBasis:0}}>{titleBar(item[0])}<View style={styles.commentBox}><Text style={{fontSize:8,lineHeight:10}}>{item[1]}</Text></View></View>)}</View>
        : <>{titleBar(mainTitle)}<View style={styles.commentBox}><Text style={{fontSize:8,lineHeight:10}}>{textValue(mainComment)}</Text></View></>}
      <View style={styles.signatureRow}>
        <View style={styles.signatureCell}><Text style={styles.signatureLabel}>Name</Text><Text style={styles.signatureValue}>{teacherName || principalName || DASH}</Text></View>
        <View style={styles.signatureCell}><Text style={styles.signatureLabel}>Signature</Text>{data.signatures?.teacherImage || data.signatures?.principalImage ? <Image src={data.signatures.teacherImage || data.signatures.principalImage} style={{width:90,height:15,objectFit:'contain'}}/> : <Text style={styles.signatureValue}>{DASH}</Text>}</View>
        <View style={[styles.signatureCell,{borderRightWidth:0}]}><Text style={styles.signatureLabel}>Date</Text><Text style={styles.signatureValue}>{textValue(data.dateIssued)}</Text></View>
      </View>
    </View>
    <View fixed style={styles.footer}><View style={styles.footerRule}/><Text style={styles.footerText}>Together for a Brighter Future</Text></View>
  </Page>;
}
