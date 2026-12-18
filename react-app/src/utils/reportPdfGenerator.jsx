import React from 'react';
import { resolveLayout } from './resolveReportLayout.js';
import { chunkArray, mergePdfParts } from './reportPdfChunks.js';

const LABELS = {
  name:'Student', admissionNo:'Admission No.', gender:'Gender', class:'Class', level:'Level',
  position:'Position', promotion:'Promotion', classSize:'Class Size', nextTermBegins:'Next Term Begins', dateIssued:'Date Issued',
  opened:'School Days', present:'Present', late:'Late', absent:'Absent', percent:'Attendance %', status:'Status',
  passed:'Passed', failed:'Failed', subjectsOffered:'Subjects Offered', subjectsWithResults:'Subjects With Results',
  total:'Overall Total', average:'Average', grade:'Grade', teacherComment:'Teacher Comment', headTeacherComment:'Head Teacher Comment', principalComment:'Principal Comment', teacherSignature:'Teacher Signature', principalSignature:'Principal Signature',
  no:'No.', subject:'Subject', ca1:'CA 1', ca2:'CA 2', ca3:'CA 3', exam:'Exam', remark:'Remark',
};
const valueText = value => value === null || value === undefined || value === '' ? '—' : String(value);
let cachedLogo = null;

async function logoDataUrl(source) {
  if (!source) return null;
  if (source.startsWith('data:')) return source;
  if (cachedLogo?.source === source) return cachedLogo.value;
  try {
    const response = await fetch(source, { mode:'cors' });
    if (!response.ok) return null;
    const blob = await response.blob();
    const value = await new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    cachedLogo = { source, value };
    return value;
  } catch {
    return null;
  }
}

export async function generatePdfBlob(template, students, { onProgress = () => {}, signal } = {}) {
  if (!Array.isArray(students) || !students.length) throw new Error('At least one student report is required.');
  const { pdf, Document, Page, Text, View, Image, StyleSheet, Font } = await import('@react-pdf/renderer');
  Font.registerHyphenationCallback(word => [word]);
  const hydratedStudents = students.map(data => ({
    ...data,
    school: data.school || data.meta?.school,
    term: data.term || data.meta?.term,
    session: data.session || data.meta?.session,
    dateIssued: data.dateIssued || data.meta?.dateIssued,\n    reportTitle: data.reportTitle || data.meta?.reportTitle,
    gradeKey: data.gradeKey || data.meta?.gradeKey,
    nextTermBegins: data.nextTermBegins ?? data.meta?.nextTermBegins,
  }));
  const logo = await logoDataUrl(hydratedStudents[0]?.school?.logoUrl || null);
  const chunks = chunkArray(hydratedStudents, 10);
  const parts = [];
  let done = 0;
  for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
    if (signal?.aborted) throw new DOMException('PDF generation cancelled.', 'AbortError');
    const chunk = chunks[chunkIndex];
    const chunkDoc = React.createElement(
      Document,
      null,
      ...chunk.map((data, index) => React.createElement(ReportCard, {
        key: done + index,
        template,
        data,
        logo,
        components: { Page, Text, View, Image, StyleSheet },
      })),
    );
    const blob = await pdf(chunkDoc).toBlob();
    parts.push(new Uint8Array(await blob.arrayBuffer()));
    done += chunk.length;
    onProgress(done, hydratedStudents.length);
    if (chunkIndex + 1 < chunks.length) await new Promise(resolve => setTimeout(resolve, 0));
  }
  if (signal?.aborted) throw new DOMException('PDF generation cancelled.', 'AbortError');
  return mergePdfParts(parts);
}

function ReportCard({ template, data, logo, components }) {
  const { Page, Text, View, Image, StyleSheet } = components;
  const layout = resolveLayout(template, data);
  const theme = template.theme;
  const styles = StyleSheet.create({
    page:{ padding:template.page.margin, fontFamily:'Helvetica', fontSize:template.page.baseFont, color:theme.ink },
    title:{ fontSize:16, fontWeight:'bold', color:theme.accent, textAlign:'center', marginBottom:5 },
    muted:{ color:theme.muted, fontSize:8 },
    section:{ marginTop:9 },
    sectionTitle:{ fontSize:10, fontWeight:'bold', color:theme.accent, borderBottomWidth:1, borderBottomColor:theme.border, paddingBottom:3, marginBottom:5 },
    info:{ flexDirection:'row', flexWrap:'wrap' },
    infoCell:{ width:'25%', paddingRight:5, paddingVertical:3 },
    label:{ fontSize:7, color:theme.muted, marginBottom:2 },
    value:{ fontSize:template.page.baseFont, flexWrap:'wrap' },
    table:{ borderTopWidth:1, borderLeftWidth:1, borderColor:theme.border },
    tableHead:{ flexDirection:'row', backgroundColor:theme.headerFill, borderBottomWidth:1, borderColor:theme.border },
    th:{ padding:4, fontSize:8, fontWeight:'bold', borderRightWidth:1, borderColor:theme.border },
    tr:{ flexDirection:'row', borderBottomWidth:1, borderColor:theme.border },
    td:{ padding:4, fontSize:layout.tableFontSize, borderRightWidth:1, borderColor:theme.border, flexWrap:'wrap' },
    pair:{ flexDirection:'row', justifyContent:'space-between', paddingVertical:2 },
    comment:{ padding:6, borderWidth:1, borderColor:theme.border, marginTop:4 },
    footer:{ marginTop:10, fontSize:8, color:theme.muted },
  });
  const fieldValue = field => ({
    name:data.student?.name, admissionNo:data.student?.admissionNo, gender:data.student?.gender,
    class:data.student?.className, level:data.student?.level, position:data.classPosition,
    promotion:data.promotion, classSize:data.classSize, photo:data.student?.photoUrl,
    nextTermBegins:data.nextTermBegins, dateIssued:data.dateIssued, opened:data.attendance?.opened, present:data.attendance?.present,
    late:data.attendance?.late, absent:data.attendance?.absent, percent:data.attendance?.percent,
    status:data.attendance?.status, passed:data.summary?.passed, failed:data.summary?.failed,
    subjectsOffered:data.summary?.subjectsOffered, subjectsWithResults:data.summary?.subjectsWithResults,
    total:data.summary?.overallTotal, average:data.summary?.average, grade:data.summary?.grade,
    teacherComment:data.teacherComment, headTeacherComment:data.headTeacherComment, principalComment:data.principalComment,
    teacherSignature:data.signatures?.teacherImage, principalSignature:data.signatures?.principalImage,
  })[field];

  const renderSection = section => {
    if (section.type === 'header') return <View style={styles.section}>
      <View style={{ alignItems:'center' }}>
        {logo ? <Image src={logo} style={{ width:48, height:48, objectFit:'contain', marginBottom:5 }} /> : null}
        <Text style={styles.title}>{data.school?.name || 'School'}</Text>
        <Text style={styles.muted}>{data.school?.address || ''}</Text>
        <Text style={styles.sectionTitle}>{section.title || data.reportTitle || 'STUDENT REPORT CARD'} · {data.term || ''} · {data.session || ''}</Text>
      </View>
    </View>;
    if (section.type === 'infoGrid') return <View style={[styles.section, styles.info]}>
      {section.fields.map(field => field === 'photo' && data.student?.photoUrl
        ? <View key={field} style={styles.infoCell}><Image src={data.student.photoUrl} style={{ width:48, height:48, objectFit:'cover' }} /></View>
        : <View key={field} style={[styles.infoCell, { width:(100/(section.columnCount || 4))+'%' }]}>
          <Text style={styles.label}>{LABELS[field] || field}</Text>
          <Text style={styles.value}>{valueText(fieldValue(field))}</Text>
        </View>)}
    </View>;
    if (section.type === 'table') return <View style={styles.section}>
      <Text style={styles.sectionTitle}>{section.title || 'Academic Results'}</Text>
      <View style={styles.table}>
        <View fixed style={styles.tableHead}>
          {section.columns.map(column => <Text key={column.id} style={[styles.th, { width:column.width }]}>{LABELS[column.id] || column.id}</Text>)}
        </View>
        {(data.subjects || []).map((subject, index) => <View key={subject.subject || index} wrap={false} style={[styles.tr, { minHeight:layout.rowHeight }]}>
          {section.columns.map(column => <Text key={column.id} style={[styles.td, { width:column.width }]}>{column.id === 'no' ? index + 1 : valueText(subject[column.id])}</Text>)}
        </View>)}
      </View>
      {data.summary?.subjectsWithResults < data.summary?.subjectsOffered
        ? <Text style={{ fontSize:8, fontStyle:'italic', color:theme.muted, marginTop:3 }}>Some results are incomplete. Overall results are Pending.</Text>
        : null}
    </View>;
    if (section.type === 'keyValue') return <View style={styles.section}>
      <Text style={styles.sectionTitle}>{section.title || 'Summary'}</Text>
      {section.fields.map(field => <View key={field} style={styles.pair}><Text>{LABELS[field] || field}</Text><Text>{valueText(fieldValue(field))}</Text></View>)}
    </View>;
    if (section.type === 'gradeKey') return <View style={styles.section}>
      <Text style={styles.sectionTitle}>{section.title || 'Grading Key'}</Text>
      {(data.gradeKey || []).map(item => <View key={item.grade} style={styles.pair}><Text>{item.range}</Text><Text>{item.grade} · {item.label}</Text></View>)}
    </View>;
    if (section.type === 'comments') return <View style={styles.section} wrap={false}>
      {section.fields.map(field => <View key={field} style={styles.comment}><Text style={styles.label}>{LABELS[field] || field}</Text>{field === 'teacherSignature' && data.signatures?.teacherImage ? <Image src={data.signatures.teacherImage} style={{width:110,height:36,objectFit:'contain'}} /> : field === 'principalSignature' && data.signatures?.principalImage ? <Image src={data.signatures.principalImage} style={{width:110,height:36,objectFit:'contain'}} /> : <Text>{valueText(fieldValue(field))}</Text>}{field === 'teacherSignature' ? <Text style={styles.muted}>{data.signatures?.teacherName || ''}</Text> : null}{field === 'principalSignature' ? <Text style={styles.muted}>{data.signatures?.principalName || ''}</Text> : null}</View>)}
    </View>;
    if (section.type === 'text') return <View style={styles.section}><Text>{section.options?.text || ''}</Text></View>;
    if (section.type === 'spacer') return <View style={{ height:Math.min(60, Math.max(4, Number(section.options?.height) || 12)) }} />;
    if (section.type === 'footer') return <View fixed style={styles.footer}>
      {section.options?.footerText ? <Text>{section.options.footerText}</Text> : section.fields.map(field => <Text key={field}>{LABELS[field] || field}: {valueText(fieldValue(field))}</Text>)}
    </View>;
    return null;
  };

  return <Page size="A4" style={styles.page} wrap>
    {layout.sections.map(section => section.type === 'row'
      ? <View key={section.id} style={{ flexDirection:'row', gap:8 }}>
        {section.children.map(child => <View key={child.id} style={{ width:section.childWidth+'%' }}>{renderSection(child)}</View>)}
      </View>
      : <View key={section.id}>{renderSection(section)}</View>)}
  </Page>;
}
