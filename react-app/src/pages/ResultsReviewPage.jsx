import { isSchoolAdmin } from '../roles.js';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get, post, token, savedUser } from '../../../js/api.js';
import { useConfirmDialog } from '../components/ConfirmDialog.jsx';

const TERMS = ['First Term', 'Second Term', 'Third Term'];
const cls = 'rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100';
function Field({ label, children }) { return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>; }

export default function ResultsReviewPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const { confirm: confirmAction, prompt: promptText } = useConfirmDialog();
  const [year, setYear] = useState('');
  const [term, setTerm] = useState('First Term');
  const [sheets, setSheets] = useState([]);
  const [corrections, setCorrections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCorrections, setShowCorrections] = useState(false);
  const [expanded, setExpanded] = useState('');

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    if (!isSchoolAdmin(user)) { navigate('/dashboard', { replace: true }); return; }
    get('/settings').then(s => { setYear(s.academicYear || ''); setTerm(s.currentTerm || 'First Term'); })
      .catch(e => setError(e.message || 'Unable to load school settings.'))
      .finally(() => setLoading(false));
  }, [navigate, user]);

  const load = useCallback(async () => {
    if (!year || !term) return;
    setLoading(true); setError('');
    try {
      const [status, history] = await Promise.all([
        get('/results/status', { year, term }),
        get('/results/corrections', { year, term, page: 1, limit: 100 })
      ]);
      setSheets(status.data || []);
      setCorrections(history.data || []);
    } catch (e) { setError(e.message || 'Unable to load results review.'); }
    finally { setLoading(false); }
  }, [year, term]);

  useEffect(() => { if (year && term) load(); }, [year, term, load]);

  async function review(row, decision) {
    let note = '';
    if (decision === 'return') {
      note = await promptText({
        title: 'Return results to the teacher',
        message: 'Add a note explaining what needs attention, or skip the note to return the sheet without instructions.',
        label: 'Reason / correction instructions',
        placeholder: 'Describe the scores or entries that need attention…',
        maxLength: 1000,
        cancelLabel: 'Cancel',
        skipLabel: 'Skip',
        confirmLabel: 'Continue'
      });
      if (note === null) return;
    }
    const approved = decision === 'approve';
    if (!(await confirmAction({ title: approved ? 'Approve these results?' : 'Return these results?', message: approved ? 'Approved results become final and can appear on report cards.' : 'The score sheet will be reopened for the teacher with your note, if provided.', confirmLabel: approved ? 'Approve results' : 'Return to teacher', tone: approved ? 'success' : 'danger' }))) return;
    const key = row.classId + ':' + row.subjectId;
    setBusyKey(key); setError(''); setNotice('');
    try {
      await post('/results/review', { classId: row.classId, subjectId: row.subjectId, year, term, decision, note: note.trim() });
      setNotice(decision === 'approve' ? row.className + ' · ' + row.subjectName + ' approved.' : row.className + ' · ' + row.subjectName + ' returned to the teacher.');
      await load();
    } catch (e) { setError(e.message || 'Unable to update result status.'); }
    finally { setBusyKey(''); }
  }

  const totalRows = sheets.filter(s => Number(s.students) > 0);
  const groups = [
    { id: 'total-pairs', label: 'Total pairs', value: totalRows.length, rows: totalRows, description: 'Every class and subject pair with active students in this term.' },
    { id: 'awaiting-review', label: 'Awaiting review', value: sheets.filter(s => s.status === 'submitted').length, rows: sheets.filter(s => s.status === 'submitted'), description: 'Submitted score sheets waiting for an administrator decision.' },
    { id: 'approved', label: 'Approved', value: sheets.filter(s => s.status === 'approved').length, rows: sheets.filter(s => s.status === 'approved'), description: 'Approved results that can be published to report cards.' },
    { id: 'returned', label: 'Returned', value: sheets.filter(s => s.status === 'returned').length, rows: sheets.filter(s => s.status === 'returned'), description: 'Sheets returned to teachers for correction and resubmission.' },
    { id: 'drafts', label: 'Drafts', value: sheets.filter(s => s.status === 'draft').length, rows: sheets.filter(s => s.status === 'draft'), description: 'Draft sheets and teacher-by-teacher score-entry progress.' },
    { id: 'not-started', label: 'Not started', value: sheets.filter(s => s.status === 'not_started').length, rows: sheets.filter(s => s.status === 'not_started'), description: 'Class and subject pairs where score entry has not started.' }
  ];

  function scrollToList(id) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderRows(rows, showProgress = false) {
    if (loading) return <p className="p-7 text-sm text-slate-500">Loading submissions…</p>;
    if (!rows.length) return <p className="p-7 text-center text-sm text-slate-500">No sheets in this category for the selected term.</p>;
    return <div className="max-w-full overflow-x-auto overscroll-x-contain">
      <table className="w-full min-w-[980px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Class','Level','Subject','Teacher(s)','Students','Scores entered',...(showProgress ? ['Teacher progress'] : []),'Drafted','Incomplete','Status','Actions'].map(h => <th key={h} className="px-3 py-3">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map(row => {
            const key = row.classId + ':' + row.subjectId;
            const total = Math.max(0, Number(row.students) || 0);
            const entered = Math.min(total, Math.max(0, Number(row.entered) || 0));
            const drafted = Math.min(total, Math.max(0, Number(row.drafted) || 0));
            const progressCount = Math.min(total, Math.max(entered, drafted));
            const percent = total ? Math.round(progressCount / total * 100) : 0;
            return <Fragment key={key}>
              <tr>
                <td className="px-3 py-3 font-semibold">{row.className}</td>
                <td className="px-3 py-3">{row.level || '—'}</td>
                <td className="px-3 py-3">{row.subjectName}</td>
                <td className="px-3 py-3">{row.teachers || 'No teacher assigned'}</td>
                <td className="px-3 py-3">{total}</td>
                <td className="px-3 py-3">{entered}</td>
                {showProgress && <td className="min-w-48 px-3 py-3">
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs"><span className="font-semibold text-slate-700">{progressCount} / {total} students</span><span className="tabular-nums text-slate-500">{percent}%</span></div>
                  <div role="progressbar" aria-label={row.className + ' ' + row.subjectName + ' teacher score entry progress'} aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent} className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600 transition-all duration-500" style={{ width: percent + '%' }} /></div>
                </td>}
                <td className="px-3 py-3">{drafted}</td>
                <td className="px-3 py-3">{row.incompleteStudents || 0}</td>
                <td className="px-3 py-3"><span className={'rounded-full px-2 py-1 text-xs ' + (row.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : row.status === 'submitted' ? 'bg-blue-50 text-blue-700' : row.status === 'returned' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600')}>{String(row.status || 'not_started').replace('_',' ')}</span></td>
                <td className="px-3 py-3"><div className="flex gap-3">{row.status === 'submitted' && <><button disabled={busyKey === key} onClick={() => review(row,'approve')} className="font-semibold text-emerald-700 disabled:opacity-50">Approve</button><button disabled={busyKey === key} onClick={() => review(row,'return')} className="font-semibold text-amber-700 disabled:opacity-50">Return</button></>}{row.status === 'approved' && <button disabled={busyKey === key} onClick={() => review(row,'return')} className="font-semibold text-amber-700 disabled:opacity-50">Return to teacher</button>}{row.incompleteStudents > 0 && <button onClick={() => setExpanded(expanded === key ? '' : key)} className="font-semibold text-blue-700">{expanded === key ? 'Hide missing' : 'Missing scores'}</button>}</div></td>
              </tr>
              {expanded === key && <tr><td colSpan={showProgress ? 11 : 10} className="bg-amber-50 px-5 py-3"><p className="mb-2 text-sm font-semibold">Students with incomplete scores</p>{(row.incompleteDetails || []).map((item,i) => <p key={i} className="text-sm">{item.studentName} ({item.admissionNo}): {item.missing.join(', ')}</p>)}</td></tr>}
            </Fragment>;
          })}
        </tbody>
      </table>
    </div>;
  }

  if (!token() || !user) return null;
  const years = Array.from(new Set([year].filter(Boolean)));
  return <main className="min-h-screen w-full min-w-0 overflow-x-hidden bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8"><div className="mx-auto w-full min-w-0 max-w-7xl">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">Academic administration</p><h1 className="mt-1 text-3xl font-bold">Results review</h1><p className="mt-2 text-sm text-slate-500">Monitor submissions, approve results and inspect correction history.</p></div><div className="flex gap-2"><Link to="/assessments" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Assessments</Link></div></header>
    {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}{error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <section className="mb-5 grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3"><Field label="Academic year"><select className={cls + ' w-full'} value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></Field><Field label="Term"><select className={cls + ' w-full'} value={term} onChange={e => setTerm(e.target.value)}>{TERMS.map(t => <option key={t}>{t}</option>)}</select></Field><div className="flex items-end"><button onClick={load} disabled={loading} className="w-full rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Refresh</button></div></section>
    <section id="results-summary" aria-label="Results summary" className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {groups.map(group => <button key={group.id} type="button" onClick={() => scrollToList(group.id)} aria-label={'View ' + group.label + ' list, ' + group.value + ' pairs'} className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md focus:outline-none focus:ring-4 focus:ring-blue-100">
        <span className="block text-xs font-medium text-slate-500">{group.label}</span><span className="mt-1 block text-2xl font-bold tabular-nums text-slate-900">{group.value}</span><span className="mt-2 block text-xs font-semibold text-blue-700">View list ↓</span>
      </button>)}
    </section>
    <div className="space-y-5">
      {groups.map(group => <section key={group.id} id={group.id} className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-bold">{group.label} <span className="ml-1 text-sm font-medium text-slate-500">({group.value})</span></h2><p className="mt-1 text-xs text-slate-500">{group.description}</p></div><button type="button" onClick={() => scrollToList('results-summary')} className="text-xs font-semibold text-blue-700 hover:underline">Back to summary ↑</button></div></div>
        {renderRows(group.rows, group.id === 'drafts')}
      </section>)}
    </div>
    <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><button onClick={() => setShowCorrections(v => !v)} className="flex w-full items-center justify-between px-5 py-4 text-left"><span><strong>Score correction history</strong><span className="mt-1 block text-xs font-normal text-slate-500">{corrections.length} correction records · latest 100</span></span><span className="text-sm font-semibold text-blue-700">{showCorrections ? 'Hide' : 'Show'}</span></button>{showCorrections && <div className="max-w-full overflow-x-auto border-t border-slate-100"><table className="w-full min-w-[1100px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Student','Class','Subject','Period','Old scores (CA1/CA2/CA3/Exam)','New scores (CA1/CA2/CA3/Exam)','Reason','Changed by','Date'].map(h => <th key={h} className="px-3 py-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{corrections.map(row => <tr key={row.id}><td className="px-3 py-3 font-semibold">{row.studentName}<p className="text-xs font-normal text-slate-500">{row.admissionNo}</p></td><td className="px-3 py-3">{row.className}</td><td className="px-3 py-3">{row.subjectName}</td><td className="px-3 py-3">{row.term} {row.year}</td><td className="px-3 py-3">{[row.oldCa1,row.oldCa2,row.oldCa3,row.oldExam].map(v => v ?? '-').join(' / ')}</td><td className="px-3 py-3">{[row.newCa1,row.newCa2,row.newCa3,row.newExam].map(v => v ?? '-').join(' / ')}</td><td className="max-w-56 px-3 py-3">{row.reason}</td><td className="px-3 py-3">{row.changedByName}</td><td className="px-3 py-3">{row.createdAt ? new Date(row.createdAt).toLocaleString() : '-'}</td></tr>)}</tbody></table>{!corrections.length && <p className="p-8 text-center text-sm text-slate-500">No corrections recorded for this term.</p>}</div>}</section>
  </div></main>;
}
