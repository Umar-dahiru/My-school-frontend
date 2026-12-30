import { isSchoolAdmin } from '../roles.js';
import * as XLSX from 'xlsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { generateLocalReportComment, LOCAL_REPORT_COMMENT_BANK_ENABLED } from '../utils/localReportCommentBank.js';
import { useNavigate } from 'react-router-dom';
import { get, post, put, token, savedUser } from '../../../js/api.js';
import { useConfirmDialog } from '../components/ConfirmDialog.jsx';
import { downloadA4Pdf } from '../utils/a4PdfExport.js';
import ToggleSwitch from '../components/ToggleSwitch.jsx';

const TERMS = ['First Term', 'Second Term', 'Third Term'];
const SCORE_KEYS = ['ca1', 'ca2', 'ca3', 'exam'];
const emptyMessage = 'Choose a class and subject to open the score sheet.';
const cls = 'rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100';
function Field({ label, children }) { return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>; }
function gradeFor(total, config) {
  const found = config?.grades?.find(item => total >= Number(item.min));
  return found ? { grade: found.grade, remark: found.remark } : { grade: '-', remark: '-' };
}

export default function AssessmentsPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const admin = isSchoolAdmin(user);
  const { confirm: confirmAction, prompt: promptText } = useConfirmDialog();
  const [settings, setSettings] = useState({});
  const [classes, setClasses] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [gradingLevels, setGradingLevels] = useState({});
  const [year, setYear] = useState('');
  const [term, setTerm] = useState('First Term');
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [sheet, setSheet] = useState(null);
  const [rows, setRows] = useState([]);
  const [browse, setBrowse] = useState(false);
  const [records, setRecords] = useState([]);
  const [mySheets, setMySheets] = useState([]);
  const [teacherId, setTeacherId] = useState('');
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correcting, setCorrecting] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(() => localStorage.getItem('ss_assessment_auto_advance') !== 'off');
  const [advanceMode, setAdvanceMode] = useState(() => localStorage.getItem('ss_assessment_advance_mode') || 'vertical');
  const [activeDraftKey, setActiveDraftKey] = useState('');
  const [localDirty, setLocalDirty] = useState(false);
  const [localDraftRecovered, setLocalDraftRecovered] = useState(false);
  const [developmentOpen, setDevelopmentOpen] = useState(false);
  const [developmentLoading, setDevelopmentLoading] = useState(false);
  const [developmentSaving, setDevelopmentSaving] = useState(false);
  const [developmentData, setDevelopmentData] = useState(null);
  const [developmentStudents, setDevelopmentStudents] = useState([]);
  const [developmentRecords, setDevelopmentRecords] = useState({});
  const [developmentReportByStudent, setDevelopmentReportByStudent] = useState({});
  const [commentBankEnabled, setCommentBankEnabled] = useState(LOCAL_REPORT_COMMENT_BANK_ENABLED);
  const [commentSuggestionMessages, setCommentSuggestionMessages] = useState({});
  const [commentVariantByStudent, setCommentVariantByStudent] = useState({});

  const selectedClass = classes.find(item => String(item.id) === String(classId));
  const gradingConfig = selectedClass?.level ? gradingLevels[selectedClass.level] : null;
  const activeFields = useMemo(() => {
    if (!gradingConfig) return SCORE_KEYS;
    const count = Number(gradingConfig.caCount ?? 3);
    return [...['ca1', 'ca2', 'ca3'].slice(0, count), 'exam'];
  }, [gradingConfig]);
  const maxima = useMemo(() => ({
    ca1: gradingConfig?.caMarks?.[0] ?? 10,
    ca2: gradingConfig?.caMarks?.[1] ?? 10,
    ca3: gradingConfig?.caMarks?.[2] ?? 10,
    exam: gradingConfig?.examMarks ?? 70
  }), [gradingConfig]);

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    Promise.all([
      get('/settings'),
      get('/classes'),
      get('/grading-config'),
      admin ? get('/teachers') : get('/assignments/mine')
    ]).then(([s, c, g, people]) => {
      setSettings(s);
      setYear(s.academicYear || '');
      setTerm(s.currentTerm || 'First Term');
      const teacherAssignments = admin ? [] : (people.data || []);
      setAssignments(teacherAssignments);
      setClasses(admin ? (c.data || []) : (c.data || []).filter(item => teacherAssignments.some(a => String(a.classId) === String(item.id))));
      setGradingLevels(g.levels || {});
      if (admin) setTeachers(people.data || []);
    }).catch(e => setError(e.message || 'Unable to load assessment setup.'))
      .finally(() => setLoading(false));
  }, [admin, navigate, user]);

  const loadSubjects = useCallback(async (id) => {
    setSubjectId('');
    setSheet(null); setRows([]); setBrowse(false);
    if (!id) { setSubjects([]); return; }
    try {
      if (admin) {
        const result = await get('/classes/' + id);
        setSubjects(result.subjects || []);
      } else {
        const assigned = assignments.filter(a => String(a.classId) === String(id));
        setSubjects([...new Map(assigned.map(a => [String(a.subjectId), { id: a.subjectId, name: a.subjectName }])).values()]);
      }
    } catch (e) { setSubjects([]); setError(e.message || 'Unable to load class subjects.'); }
  }, [admin, assignments]);

  function makeDraftKey(pick) {
    const owner = user?.id || user?.email || user?.name || 'user';
    return 'ss_assessment_unsaved:' + encodeURIComponent(owner) + ':' +
      [pick.year, pick.term, pick.classId, pick.subjectId].map(encodeURIComponent).join(':');
  }

  function clearLocalDraft() {
    if (activeDraftKey) localStorage.removeItem(activeDraftKey);
    setLocalDirty(false);
    setLocalDraftRecovered(false);
  }

  function advanceScoreFocus(input, key) {
    if (!autoAdvance || !input) return;
    const row = input.closest('tr');
    const nextRow = row?.nextElementSibling;
    let next = null;
    if (advanceMode === 'horizontal') {
      const nextKey = activeFields[activeFields.indexOf(key) + 1];
      next = nextKey ? row?.querySelector('[data-score-key="' + nextKey + '"]') : nextRow?.querySelector('[data-score-key="' + activeFields[0] + '"]');
    } else {
      next = nextRow?.querySelector('[data-score-key="' + key + '"]');
    }
    if (next) {
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  useEffect(() => {
    if (!localDirty || !activeDraftKey || !rows.length || !(sheet?.canEdit || (admin && correcting))) return;
    const hasScores = rows.some(row => activeFields.some(key => row[key] !== ''));
    if (!hasScores) {
      localStorage.removeItem(activeDraftKey);
      return;
    }
    try {
      const records = rows.map(row => ({
        studentId: row.studentId,
        ...Object.fromEntries(SCORE_KEYS.map(key => [key, row[key] === '' ? null : (row[key] == null ? null : Number(row[key]))]))
      }));
      localStorage.setItem(activeDraftKey, JSON.stringify({ savedAt: new Date().toISOString(), records }));
    } catch {
      setNotice('Could not save a local recovery copy. Check available device storage.');
    }
  }, [activeDraftKey, activeFields, admin, correcting, localDirty, rows, sheet]);

  const loadSheet = useCallback(async () => {
    if (!classId || !subjectId || !year || !term) return;
    setBusy(true); setError(''); setBrowse(false); setCorrecting(false);
    try {
      const result = await get('/assessments/sheet', { classId, subjectId, year, term });
      if (!Array.isArray(result?.data) || !result?.sheet || typeof result.sheet.canEdit !== 'boolean') {
        throw new Error('The server returned an unexpected assessment sheet response. Refresh the page or contact support.');
      }
      const pick = { year, term, classId, subjectId };
      const draftKey = makeDraftKey(pick);
      setActiveDraftKey(draftKey);
      let nextRows = (result.data || []).map(student => ({
        ...student,
        ca1: student.ca1 ?? '',
        ca2: student.ca2 ?? '',
        ca3: student.ca3 ?? '',
        exam: student.exam ?? ''
      }));
      let recovered = false;
      try {
        const local = JSON.parse(localStorage.getItem(draftKey) || 'null');
        if (Array.isArray(local?.records)) {
          const saved = new Map(local.records.map(record => [record.studentId, record]));
          nextRows = nextRows.map(student => {
            const localRow = saved.get(student.studentId);
            if (!localRow) return student;
            const merged = { ...student };
            SCORE_KEYS.forEach(key => {
              if (Object.prototype.hasOwnProperty.call(localRow, key)) merged[key] = localRow[key] ?? '';
            });
            return merged;
          });
          recovered = true;
        }
      } catch {}
      setLocalDraftRecovered(recovered);
      setLocalDirty(recovered);
      setSheet(result.sheet);
      setRows(nextRows);
    } catch (e) { setError(e.message || 'Unable to open score sheet.'); setSheet(null); setRows([]); }
    finally { setBusy(false); }
  }, [classId, subjectId, year, term]);

  async function openDevelopmentAssessment() {
    if (!classId) return;
    setDevelopmentOpen(true);
    setDevelopmentLoading(true);
    setCommentBankEnabled(LOCAL_REPORT_COMMENT_BANK_ENABLED);
    setCommentSuggestionMessages({});
    setCommentVariantByStudent({});
    setDevelopmentReportByStudent({});
    setError('');
    try {
      const [studentResult, development] = await Promise.all([
        get('/reports/class/' + classId + '/students', { year }),
        get('/reports/class/' + classId + '/development', { year, term }),
      ]);
      const roster = studentResult.data || [];
      const saved = Object.fromEntries((development.records || []).map(row => [row.studentId, row]));
      // The class-development endpoint already applies the selected report template's
      // trait mapping using the teacher's class access. Do not call admin-only /report-settings.
      setDevelopmentStudents(roster);
      setDevelopmentData(development);
      try {
        let reportPage = await get('/reports/class/' + classId + '/data', { year, term, offset: 0, limit: 50 });
        const reportRows = [...(reportPage.students || [])];
        let offset = reportRows.length;
        while (reportPage.meta?.hasMore) {
          reportPage = await get('/reports/class/' + classId + '/data', { year, term, offset, limit: 50 });
          reportRows.push(...(reportPage.students || []));
          offset = reportRows.length;
        }
        setDevelopmentReportByStudent(Object.fromEntries(reportRows.map(row => [String(row.student?.id || row.studentId), row])));
      } catch {
        setDevelopmentReportByStudent({});
      }
      setDevelopmentRecords(Object.fromEntries(roster.map(student => [student.id, {
        ratings: {
          affective: { ...(saved[student.id]?.ratings?.affective || {}) },
          psychomotor: { ...(saved[student.id]?.ratings?.psychomotor || {}) },
        },
        teacherComment: saved[student.id]?.teacherComment || '',
      }])));
    } catch (e) {
      setError(e.message || 'Unable to load development assessment.');
      setDevelopmentOpen(false);
    } finally {
      setDevelopmentLoading(false);
    }
  }

  function suggestDevelopmentComment(student) {
    const report = developmentReportByStudent[String(student.id)] || {};
    const variant = commentVariantByStudent[student.id] ?? 0;
    const result = generateLocalReportComment({
      enabled: commentBankEnabled,
      name: student.name,
      average: report.unroundedAverage ?? report.average,
      gradingBands: report.gradingBands || [],
      attendance: report.attendance || null,
      attendancePercent: report.attendanceRate,
      ratings: developmentRecords[student.id]?.ratings || {},
      ratingScale: developmentData?.settings?.ratingScale || [],
      level: selectedClass?.level || '',
      variants: { academic: variant, attendance: variant, behaviour: variant },
    });
    if (!result.text) {
      setCommentSuggestionMessages(old => ({ ...old, [student.id]: result.message || 'A comment could not be generated.' }));
      return;
    }
    setDevelopmentRecords(old => ({
      ...old,
      [student.id]: {
        ...(old[student.id] || { ratings: { affective: {}, psychomotor: {} } }),
        teacherComment: result.text,
      },
    }));
    setCommentVariantByStudent(old => ({ ...old, [student.id]: (variant + 1) % 3 }));
    setCommentSuggestionMessages(old => ({ ...old, [student.id]: 'Option ' + (variant + 1) + ' inserted locally. Click again for another wording, then review before saving.' }));
  }

  function updateDevelopmentRating(studentId, group, traitId, rawValue) {
    setDevelopmentRecords(old => ({
      ...old,
      [studentId]: {
        ...(old[studentId] || { ratings: { affective: {}, psychomotor: {} }, teacherComment: '' }),
        ratings: {
          ...(old[studentId]?.ratings || {}),
          [group]: { ...(old[studentId]?.ratings?.[group] || {}), [traitId]: rawValue === '' ? null : Number(rawValue) },
        },
      },
    }));
  }

  async function saveDevelopmentAssessment() {
    if (!classId || !developmentData) return;
    setDevelopmentSaving(true);
    setError('');
    setNotice('');
    try {
      const records = developmentStudents.map(student => ({
        studentId: student.id,
        ...(developmentRecords[student.id] || { ratings: { affective: {}, psychomotor: {} }, teacherComment: '' }),
      }));
      const result = await put('/reports/class/' + classId + '/development', { year, term, records });
      setNotice('Development assessments saved for ' + result.saved + ' students.');
      setDevelopmentOpen(false);
    } catch (e) {
      setError(e.message || 'Unable to save development assessments.');
    } finally {
      setDevelopmentSaving(false);
    }
  }

  const loadMySheets = useCallback(async () => {
    if (admin || !year || !term) return;
    try {
      const result = await get('/results/status', { year, term });
      setMySheets(Array.isArray(result.data) ? result.data : []);
    } catch (e) {
      setError(e.message || 'Unable to load your result submission status.');
    }
  }, [admin, year, term]);

  useEffect(() => {
    if (!admin && year && term) loadMySheets();
  }, [admin, year, term, loadMySheets]);

  useEffect(() => {
    if (!browse && !loading && classId && subjectId && year && term) loadSheet();
  }, [browse, classId, subjectId, year, term, loading, loadSheet]);

  async function openAssignedSheet(row) {
    setBrowse(false);
    setClassId(String(row.classId));
    await loadSubjects(row.classId);
    setSubjectId(String(row.subjectId));
  }

  async function browseResults() {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await get('/assessments', { year, term, ...(classId ? { classId } : {}), ...(subjectId ? { subjectId } : {}), ...(teacherId ? { teacherId } : {}), page: 1, limit: 100 });
      setRecords(result.data || []); setBrowse(true); setSheet(null);
    } catch (e) { setError(e.message || 'Unable to browse assessment records.'); }
    finally { setBusy(false); }
  }

  function updateScore(studentId, key, value) {
    setLocalDirty(true);
    setRows(current => current.map(row => row.studentId === studentId ? { ...row, [key]: value } : row));
  }

  function payloadRecords() {
    return rows.map(row => Object.fromEntries([
      ['studentId', row.studentId],
      ...SCORE_KEYS.map(key => [key, activeFields.includes(key) ? (row[key] === '' ? null : Number(row[key])) : 0])
    ]));
  }

  function validate() {
    for (const row of rows) {
      for (const key of activeFields) {
        if (row[key] === '') continue;
        const value = Number(row[key]);
        if (!Number.isInteger(value) || value < 0 || value > maxima[key]) {
          return row.name + ': ' + key.toUpperCase() + ' must be a whole number between 0 and ' + maxima[key] + '.';
        }
      }
    }
    return '';
  }

  async function saveDraft() {
    const issue = validate(); if (issue) { setError(issue); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await put('/results/draft', { classId, subjectId, year, term, records: payloadRecords() });
      setNotice('Draft saved. ' + result.saved + ' student record(s) contain scores.');
      clearLocalDraft();
      await Promise.all([loadSheet(), loadMySheets()]);
    } catch (e) { setError(e.message || 'Unable to save assessment draft.'); }
    finally { setBusy(false); }
  }

  async function submitScores() {
    const issue = validate(); if (issue) { setError(issue); return; }
    const missingCount = rows.filter(row => activeFields.some(key => row[key] === '')).length;
    const warning = missingCount ? ' ' + missingCount + ' student(s) have missing score components. Review the missing-score list before submitting.' : ' All student score entries are complete.';
    const approvalMessage = admin || !settings.requireApproval ? ' These results will be final after submission.' : ' Submitted scores will be locked while they wait for administrator review.';
    if (!(await confirmAction({ title: 'Submit assessment results?', message: 'Submit scores for ' + rows.length + ' student(s)?' + warning + approvalMessage, confirmLabel: 'Submit results', tone: 'success' }))) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await post('/results/submit', { classId, subjectId, year, term, records: payloadRecords() });
      if (!['approved', 'submitted'].includes(result?.status)) {
        throw new Error('The server accepted the request but returned an unexpected submission status. Your local recovery copy has been kept; refresh the sheet before trying again.');
      }
      setNotice(result.status === 'approved' ? 'Results submitted and approved.' : 'Results submitted for administrator review.');
      clearLocalDraft();
      await Promise.all([loadSheet(), loadMySheets()]);
    } catch (e) { setError(e.message || 'Unable to submit scores.'); }
    finally { setBusy(false); }
  }

  async function review(decision) {
    let note = '';
    if (decision === 'return') {
      note = await promptText({ title: 'Return results to the teacher', message: 'Add a note describing what needs attention. You can also skip the note and return the sheet without instructions.', label: 'Reason / correction instructions', placeholder: 'Describe the scores or entries that need attention…', maxLength: 1000, cancelLabel: 'Cancel', skipLabel: 'Skip', confirmLabel: 'Continue' });
      if (note === null) return;
    }
    const approved = decision === 'approve';
    if (!(await confirmAction({ title: approved ? 'Approve these results?' : 'Return these results?', message: approved ? 'Approved results become final and can appear on report cards.' : 'The score sheet will be reopened for the teacher with your correction note.', confirmLabel: approved ? 'Approve results' : 'Return to teacher', tone: approved ? 'success' : 'danger' }))) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await post('/results/review', { classId, subjectId, year, term, decision, note });
      setNotice(decision === 'approve' ? 'Results approved.' : 'Results returned to the teacher.');
      await Promise.all([loadSheet(), loadMySheets()]);
    } catch (e) { setError(e.message || 'Unable to review results.'); }
    finally { setBusy(false); }
  }

  async function beginCorrection() {
    const reason = await promptText({ title: 'Reason for score correction', message: 'Enter the reason for changing these saved scores. You may skip this step if no note is required.', label: 'Correction reason', placeholder: 'Explain why the scores are changing…', maxLength: 1000, cancelLabel: 'Cancel', skipLabel: 'Skip', confirmLabel: 'Continue' });
    if (reason === null) return;
    setCorrectionReason(reason);
    setCorrecting(true);
    setError('');
  }

  async function saveCorrection() {
    const issue = validate(); if (issue) { setError(issue); return; }
    if (!(await confirmAction({ title: 'Save score correction?', message: 'The old and new scores and the reason (if provided) will be recorded in the audit history.', confirmLabel: 'Save correction', tone: 'success' }))) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await post('/results/correct', { classId, subjectId, year, term, reason: correctionReason.trim(), records: payloadRecords() });
      setNotice('Correction saved. ' + result.corrected + ' score value(s) changed.');
      clearLocalDraft();
      setCorrectionReason(''); setCorrecting(false);
      await loadSheet();
    } catch (e) { setError(e.message || 'Unable to save correction.'); }
    finally { setBusy(false); }
  }

  async function clearScores() {
    if (!(await confirmAction({ title: 'Clear scores on this sheet?', message: 'This clears the scores currently shown on this device. The saved server draft remains unchanged until you save the cleared sheet.', confirmLabel: 'Clear scores', tone: 'danger' }))) return;
    setRows(current => current.map(row => ({ ...row, ...Object.fromEntries(activeFields.map(key => [key, ''])) })));
    setLocalDirty(true);
    setLocalDraftRecovered(false);
    setError('');
    setNotice('Scores cleared from the sheet. Save the draft or submit when you are ready to update the server.');
  }

  function downloadTemplate() {
    if (!rows.length) return;
    const scoreRows = [
      ['S/N', 'Admission No', 'Student name', ...activeFields.map(key => key.toUpperCase() + ' (' + maxima[key] + ')')],
      ...rows.map((row, index) => [index + 1, row.admissionNo, row.name, ...activeFields.map(key => row[key] ?? '')])
    ];
    const scoreSheet = XLSX.utils.aoa_to_sheet(scoreRows);
    scoreSheet['!cols'] = [{ wch: 6 }, { wch: 24 }, { wch: 34 }, ...activeFields.map(() => ({ wch: 12 }))];
    const infoSheet = XLSX.utils.aoa_to_sheet([['Class', selectedClass?.name || ''], ['Subject', subjects.find(item => String(item.id) === String(subjectId))?.name || ''], ['Term', term], ['Academic year', year], ['How to fill', 'Enter whole-number scores within the maximum shown in each column. Do not change Admission No or the header row.']]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, scoreSheet, 'Scores');
    XLSX.utils.book_append_sheet(workbook, infoSheet, 'Info');
    const safeName = (selectedClass?.name || 'Class').replace(/[\\/:*?"<>|]/g, '-');
    XLSX.writeFile(workbook, 'Scores - ' + safeName + ' - ' + term + '.xlsx');
  }

  async function importTemplate(file) {
    if (!file || !rows.length) return;
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const worksheet = workbook.Sheets.Scores || workbook.Sheets[workbook.SheetNames[0]];
      const imported = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
      const readCell = (record, name) => {
        const key = Object.keys(record).find(value => value.toLowerCase().replace(/[^a-z0-9]/g, '').startsWith(name));
        return key === undefined ? '' : record[key];
      };
      const byAdmission = new Map(rows.map(row => [String(row.admissionNo).trim(), row.studentId]));
      const updates = new Map();
      const problems = [];
      imported.forEach((record, index) => {
        const admission = String(readCell(record, 'admissionno')).trim();
        if (!admission) return;
        const studentId = byAdmission.get(admission);
        if (!studentId) { problems.push('Row ' + (index + 2) + ': ' + admission + ' is not in this class.'); return; }
        const values = Object.fromEntries(activeFields.map(key => [key, readCell(record, key)]));
        const invalid = activeFields.filter(key => {
          const value = String(values[key]).trim();
          return value !== '' && (!Number.isInteger(Number(value)) || Number(value) < 0 || Number(value) > maxima[key]);
        });
        if (invalid.length) { problems.push('Row ' + (index + 2) + ' (' + admission + '): check ' + invalid.map(key => key.toUpperCase()).join(', ') + '.'); return; }
        updates.set(studentId, values);
      });
      if (!updates.size && problems.length) { setError(problems.slice(0, 4).join(' ')); return; }
      setRows(current => current.map(row => {
        const values = updates.get(row.studentId);
        return values ? { ...row, ...Object.fromEntries(activeFields.map(key => [key, String(values[key]).trim() === '' ? row[key] : String(Number(values[key]))])) } : row;
      }));
      setLocalDirty(true);
      setLocalDraftRecovered(false);
      setNotice(updates.size + ' student row(s) imported.' + (problems.length ? ' ' + problems.length + ' row(s) need attention.' : ' Review the scores, then save a draft or submit.'));
      setError(problems.slice(0, 4).join(' '));
    } catch (e) {
      setError(e.message || 'Unable to read this Excel template.');
    }
  }

  async function downloadResultsSheetPdf() {
    const page = document.getElementById('assessment-results-sheet');
    if (!page) { setError('Open a results sheet before downloading the PDF.'); return; }
    setBusy(true); setError('');
    try {
      const className = selectedClass?.name || 'Class';
      const subjectName = subjects.find(subject => String(subject.id) === String(subjectId))?.name || 'Results';
      await downloadA4Pdf({ elements: [page], orientation: 'landscape', filename: (className + ' - ' + subjectName + ' - ' + term + ' ' + year + ' Results Sheet.pdf').replace(/[\\/:*?\"<>|]/g, '-') });
      setNotice('Results-sheet PDF downloaded.');
    } catch (error) { setError(error.message || 'Unable to generate the results-sheet PDF.'); }
    finally { setBusy(false); }
  }

  const completeCount = rows.filter(row => activeFields.every(key => row[key] !== '')).length;
  const missingRows = rows.map(row => ({ ...row, missing: activeFields.filter(key => row[key] === '') })).filter(row => row.missing.length > 0);
  const years = Array.from(new Set([settings.academicYear, year].filter(Boolean)));
  const developmentSettings = developmentData?.settings || {};
  const developmentScale = [...(developmentSettings.ratingScale || [])].sort((a, b) => b.score - a.score);
  const developmentTraits = [
    ['affective', 'Affective / behavioural', developmentSettings.affectiveTraits || []],
    ['psychomotor', 'Psychomotor / practical', developmentSettings.psychomotorTraits || []],
  ];

  if (!token() || !user) return null;
  if (loading) return <main className="min-h-screen bg-slate-50 p-8 text-slate-500">Loading assessments…</main>;

  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">Academic management</p><h1 className="mt-1 text-3xl font-bold">Assessments</h1><p className="mt-2 text-sm text-slate-500">Enter scores, save drafts and submit results for review.</p></div><div className="flex flex-wrap gap-2">{admin && <><button onClick={browseResults} disabled={busy} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Browse results</button><button onClick={() => navigate('/results-review')} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Results review</button></>}</div></header>
    {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}{error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <section className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Academic year"><select className={cls + ' mt-1 w-full'} value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></Field>
      <Field label="Term"><select className={cls + ' mt-1 w-full'} value={term} onChange={e => setTerm(e.target.value)}>{TERMS.map(t => <option key={t}>{t}</option>)}</select></Field>
      <Field label="Class"><select className={cls + ' mt-1 w-full'} value={classId} onChange={e => { setBrowse(false); setClassId(e.target.value); loadSubjects(e.target.value); }}><option value="">Select class</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label="Subject"><select className={cls + ' mt-1 w-full'} value={subjectId} onChange={e => { setBrowse(false); setSubjectId(e.target.value); }} disabled={!classId}><option value="">Select subject</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}{s.type ? ' (' + s.type + ')' : ''}</option>)}</select></Field>
      {admin && browse && <Field label="Teacher filter"><select className={cls + ' mt-1 w-full'} value={teacherId} onChange={e => setTeacherId(e.target.value)}><option value="">All teachers</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>}
    </section>
    {classId && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div><h2 className="font-bold">Development assessment</h2><p className="text-xs text-slate-500">Enter behavioural and practical ratings for {selectedClass?.name || 'this class'} · {term} {year}.</p></div>
      <button type="button" onClick={openDevelopmentAssessment} className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-100">Open development assessment</button>
    </div>}
    {developmentOpen && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setDevelopmentOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="development-assessment-title" className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4"><div><h2 id="development-assessment-title" className="text-lg font-bold">Development assessment · {selectedClass?.name}</h2><p className="mt-1 text-xs text-slate-500">{selectedClass?.level} · {term} {year}</p></div><button type="button" onClick={() => setDevelopmentOpen(false)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Close</button></header>
        {developmentLoading ? <div className="p-8 text-sm text-slate-500">Loading students and assessment settings…</div> : <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          <p className="text-xs text-slate-500">Use the configured rating scale. Leave a rating blank when a student was not assessed. Saved ratings keep their configuration snapshot.</p>
          <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={commentBankEnabled} onChange={event => setCommentBankEnabled(event.target.checked)}/><span><strong className="block text-amber-950">Enable local comment suggestions (test only)</strong><span className="text-xs text-amber-800">Off by default. Suggestions are generated in this browser only and are inserted only when you click the button.</span></span></label>
          {developmentStudents.map(student => <details key={student.id} className="rounded-xl border border-slate-200 p-4"><summary className="cursor-pointer font-semibold">{student.name} <span className="font-normal text-slate-500">· {student.admissionNo}</span></summary>
            <div className="mt-4 grid gap-5 md:grid-cols-2">{developmentTraits.map(([group,label,traits]) => <div key={group}><h3 className="mb-2 text-sm font-bold">{label}</h3>{traits.map(trait => <label key={trait.id} className="mb-3 block text-sm">{trait.label}<select className={cls + ' mt-1 w-full'} value={developmentRecords[student.id]?.ratings?.[group]?.[trait.id] ?? ''} onChange={e => updateDevelopmentRating(student.id,group,trait.id,e.target.value)}><option value="">Not assessed</option>{developmentScale.map(item => <option key={item.score} value={item.score}>{item.label} ({item.score})</option>)}</select></label>)}</div>)}</div>
            <label className="mt-4 block text-sm font-medium">Development comment<textarea className={cls + ' mt-1 w-full'} rows="2" maxLength="500" value={developmentRecords[student.id]?.teacherComment || ''} onChange={e => setDevelopmentRecords(old => ({ ...old, [student.id]: { ...(old[student.id] || { ratings: { affective: {}, psychomotor: {} } }), teacherComment: e.target.value } }))}/></label>
            {commentBankEnabled && <div className="mt-2"><button type="button" onClick={() => suggestDevelopmentComment(student)} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800">Generate suggestion · Option {(commentVariantByStudent[student.id] ?? 0) + 1}</button>{commentSuggestionMessages[student.id] && <p role="status" className="mt-2 text-xs text-slate-600">{commentSuggestionMessages[student.id]}</p>}</div>}
          </details>)}
          {!developmentStudents.length && <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">No students are available for this class and academic period.</p>}
        </div>}
        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-4"><button type="button" onClick={() => setDevelopmentOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold">Cancel</button><button type="button" disabled={developmentLoading || developmentSaving || !developmentStudents.length} onClick={saveDevelopmentAssessment} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{developmentSaving ? 'Saving…' : 'Save development assessment'}</button></footer>
      </section>
    </div>}
    {!admin && mySheets.length > 0 && <section className="mb-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold">My result submissions</h2><p className="mt-1 text-xs text-slate-500">Track drafts, returned sheets and results awaiting administrator approval.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Class','Subject','Scores entered','Status','Action'].map(label => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{mySheets.map(row => <tr key={row.classId + ':' + row.subjectId}><td className="px-4 py-3 font-semibold">{row.className}</td><td className="px-4 py-3">{row.subjectName}</td><td className="px-4 py-3">{Math.max(row.entered || 0, row.drafted || 0)} / {row.students || 0}</td><td className="px-4 py-3"><span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + (row.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : row.status === 'submitted' ? 'bg-blue-50 text-blue-700' : row.status === 'returned' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600')}>{String(row.status || 'not_started').replace('_', ' ')}</span>{row.status === 'returned' && row.reviewNote && <p className="mt-1 max-w-xs text-xs text-amber-800">{row.reviewNote}</p>}</td><td className="px-4 py-3"><button type="button" onClick={() => openAssignedSheet(row)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50">Open sheet</button></td></tr>)}</tbody></table></div></section>}

    {browse ? <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold">Saved assessment records</h2><p className="mt-1 text-xs text-slate-500">{records.length} records · first 100 shown</p></div><div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Student','Class','Subject','Teacher','CA1','CA2','CA3','Exam','Total','Grade','Sheet status'].map(h => <th key={h} className="px-3 py-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{records.map(r => <tr key={r.id}>{[r.studentName,r.className,r.subjectName,r.teacherName || '-',r.ca1,r.ca2,r.ca3,r.exam,r.total,r.grade,r.sheetStatus || '-'].map((v,i) => <td key={i} className="px-3 py-3">{v ?? '-'}</td>)}</tr>)}</tbody></table>{!records.length && <p className="p-8 text-center text-sm text-slate-500">No results found for these filters.</p>}</div></section> : sheet && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold">{selectedClass?.name} · {subjects.find(s => String(s.id) === String(subjectId))?.name}</h2><p className="mt-1 text-xs text-slate-500">{term} {year} · Status: <span className="font-semibold">{sheet.status}</span></p></div><div className="flex items-center gap-2"><p className="text-sm text-slate-500">{completeCount} / {rows.length} students complete</p><button type="button" onClick={downloadResultsSheetPdf} disabled={busy || !rows.length} className="rounded-xl bg-blue-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Download Results Sheet PDF</button></div></div>
      {sheet.status === 'returned' && sheet.reviewNote && <p className="border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">Administrator note: {sheet.reviewNote}</p>}
      {localDraftRecovered && <div className="border-b border-blue-100 bg-blue-50 px-5 py-3 text-sm text-blue-900"><strong>Recovered unsaved entries.</strong> Scores saved on this device have been restored. Save a draft or submit to store them on the school server. <button type="button" onClick={clearLocalDraft} className="ml-2 font-bold underline">Discard recovery copy</button></div>}
      {admin && ['submitted','approved','returned'].includes(sheet.status) && <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/80 px-5 py-3">
        {sheet.status === 'submitted' && <button disabled={busy} onClick={() => review('approve')} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Approve results</button>}
        <button disabled={busy} onClick={() => review('return')} className="rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-50">Return to teacher</button>
        {!correcting && <button disabled={busy} onClick={beginCorrection} className="rounded-xl border border-blue-300 bg-white px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">Correct scores</button>}
        {correcting && <><span className="mr-2 text-xs text-slate-500">Correction mode{correctionReason ? ' · reason added' : ' · no reason note'}</span><button disabled={busy} onClick={saveCorrection} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Save correction</button><button disabled={busy} onClick={() => { setCorrecting(false); setCorrectionReason(''); }} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold">Cancel correction</button></>}
      </div>}
      {(sheet.canEdit || (admin && correcting)) && <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 px-5 py-3 text-sm"><ToggleSwitch checked={autoAdvance} onChange={value => { setAutoAdvance(value); localStorage.setItem('ss_assessment_auto_advance', value ? 'on' : 'off'); }} label="Auto-advance" /><label className="flex items-center gap-2 text-slate-600">Direction<select value={advanceMode} onChange={e => { const value=e.target.value; setAdvanceMode(value); localStorage.setItem('ss_assessment_advance_mode', value); }} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"><option value="vertical">Vertical — next student</option><option value="horizontal">Horizontal — next score</option></select></label><button type="button" onClick={downloadTemplate} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold">Download Excel template</button><label className="cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50">Upload filled template<input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { importTemplate(e.target.files?.[0]); e.target.value=''; }}/></label></div>}
      <div id="assessment-results-sheet" className="overflow-x-auto bg-white p-3" style={{ width: "max-content", minWidth: "100%" }}><h2 className="mb-3 text-center text-base font-bold">{selectedClass?.name} · {subjects.find(s => String(s.id) === String(subjectId))?.name} · {term} {year}</h2><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-3">Student</th>{activeFields.map(key => <th key={key} className="px-3 py-3">{key.toUpperCase()} / {maxima[key]}</th>)}<th className="px-3 py-3">Total</th><th className="px-3 py-3">Grade</th><th className="px-3 py-3">Remark</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map(row => { const complete = activeFields.every(key => row[key] !== ''); const total = complete ? activeFields.reduce((sum,key) => sum + Number(row[key]),0) : null; const grade = total == null ? {grade:'-',remark:'-'} : gradeFor(total,gradingConfig); const editable = (sheet.canEdit || correcting) && (!sheet.canEdit ? admin : true); return <tr key={row.studentId} className={complete ? '' : 'bg-amber-50/40'}><td className="px-3 py-3 font-medium">{row.name}<p className="text-xs font-normal text-slate-500">{row.admissionNo}</p></td>{activeFields.map(key => { const invalid = row[key] !== '' && (!Number.isInteger(Number(row[key])) || Number(row[key]) < 0 || Number(row[key]) > maxima[key]); return <td key={key} className="px-3 py-2"><input aria-label={row.name + ' ' + key} aria-invalid={invalid} data-score-key={key} type="number" inputMode="numeric" min="0" max={maxima[key]} step="1" disabled={!editable} value={row[key]} onChange={e => { const value=e.target.value; updateScore(row.studentId,key,value); if (value !== '' && Number.isInteger(Number(value)) && Number(value) <= maxima[key] && value.length >= String(Math.max(0, Number(maxima[key]) || 0)).length) advanceScoreFocus(e.currentTarget,key); }} className={'w-20 rounded-lg border px-2.5 py-2 outline-none transition disabled:bg-slate-100 ' + (invalid ? 'border-red-500 bg-red-50 text-red-700 focus:border-red-600 focus:ring-2 focus:ring-red-100' : 'border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100')} /></td>; })}<td className="px-3 py-3 font-semibold">{total ?? '-'}</td><td className="px-3 py-3">{grade.grade}</td><td className="px-3 py-3">{grade.remark}</td></tr>; })}</tbody></table></div>
      {missingRows.length > 0 && <div className="border-t border-amber-100 bg-amber-50/70 px-5 py-4 text-sm text-amber-900"><strong>Missing score tracking · {missingRows.length} student(s)</strong><ul className="mt-2 grid gap-1 sm:grid-cols-2">{missingRows.slice(0,8).map(row => <li key={row.studentId}>{row.name}: {row.missing.map(key => key.toUpperCase()).join(', ')}</li>)}</ul>{missingRows.length > 8 && <p className="mt-1 text-xs">And {missingRows.length - 8} more student(s).</p>}<p className="mt-2 text-xs text-amber-800">Blank score components remain blank in the draft and are shown as missing for review.</p></div>}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 p-4">{sheet.canEdit && <><button disabled={busy} onClick={saveDraft} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Save draft</button><button disabled={busy || !rows.length} onClick={submitScores} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">{admin || !settings.requireApproval ? 'Submit results' : 'Submit for approval'}</button>{['draft','returned'].includes(sheet.status) && <button disabled={busy} onClick={clearScores} className="rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">Clear scores</button>}</>}</div>
    </section>}
    {!sheet && !browse && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">{emptyMessage}</div>}
  </div></main>;
}
