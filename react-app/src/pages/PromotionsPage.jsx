import { isSchoolAdmin } from '../roles.js';
import { useConfirmDialog } from '../components/ConfirmDialog.jsx';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, post, savedUser, token } from '../../../js/api.js';

const panel = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const selectClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const advice = {
  promote: ['Promote', 'bg-emerald-50 text-emerald-700'],
  review: ['Review', 'bg-amber-50 text-amber-700'],
  repeat: ['Consider repeating', 'bg-red-50 text-red-700'],
  no_data: ['No results', 'bg-slate-100 text-slate-600'],
};

export default function PromotionsPage() {
  const { confirm: confirmAction } = useConfirmDialog();
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState('');
  const [info, setInfo] = useState(null);
  const [selected, setSelected] = useState({});
  const [destinations, setDestinations] = useState({});
  const [bulk, setBulk] = useState('__keep');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    if (!isSchoolAdmin(user)) { navigate('/dashboard', { replace: true }); return; }
    let live = true;
    get('/classes').then(result => {
      if (live) setClasses(result.data || []);
    }).catch(e => live && setError(e.message || 'Unable to load classes.'))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [navigate, user]);

  useEffect(() => {
    if (!classId) { setInfo(null); return; }
    let live = true;
    setLoading(true); setError(''); setNotice('');
    get(`/promotions/classes/${classId}`).then(result => {
      if (!live) return;
      setInfo(result);
      setSelected(Object.fromEntries(result.students.map(student => [student.id, student.recommendation === 'promote'])));
      const nextLevelClasses = classes.filter(item => item.level === result.exit.nextLevel && item.status === 'active');
      const defaultDestination = nextLevelClasses.some(item => item.id === result.suggestedClass?.id) ? result.suggestedClass.id : '';
      setDestinations(Object.fromEntries(result.students.map(student => [student.id, defaultDestination])));
      setBulk('__keep');
    }).catch(e => live && setError(e.message || 'Unable to load promotion details.'))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [classId]);

  const activeNextLevel = useMemo(() => {
    if (!info?.exit?.nextLevel) return [];
    return classes.filter(item => item.level === info.exit.nextLevel && item.status === 'active');
  }, [classes, info]);
  const activeSameLevel = useMemo(() => {
    if (!info) return [];
    return classes.filter(item => item.level === info.class.level && item.id !== info.class.id && item.status === 'active');
  }, [classes, info]);
  const selectedIds = info?.students.filter(student => selected[student.id]).map(student => student.id) || [];
  const selectedCount = selectedIds.length;

  function chooseAll(mode) {
    setSelected(Object.fromEntries((info?.students || []).map(student => [
      student.id, mode === 'all' || (mode === 'recommended' && student.recommendation === 'promote')
    ])));
  }

  async function submit() {
    if (!info || !selectedCount) {
      setError('Select at least one student to move or graduate. Students left unticked will be recorded as repeating.');
      return;
    }
    if (!info.exit.isExit && !activeSameLevel.length) {
      setError('No active destination class exists at this level. Create or activate the next class first.');
      return;
    }
    const repeating = info.students.length - selectedCount;
    const toClassId = !info.exit.isExit
      ? (info.suggestedClass?.id && activeSameLevel.some(item => item.id === info.suggestedClass.id) ? info.suggestedClass.id : activeSameLevel[0]?.id)
      : null;
    const targetName = activeSameLevel.find(item => item.id === toClassId)?.name;
    if (!info.exit.isExit && !toClassId) {
      setError('Choose an active destination class.');
      return;
    }
    const description = info.exit.isExit
      ? selectedIds.filter(id => destinations[id]).length + ' moving up, ' + selectedIds.filter(id => !destinations[id]).length + ' leaving school, ' + repeating + ' repeating'
      : selectedCount + ' promoted to ' + targetName + ', ' + repeating + ' repeating';
    const confirmed = await confirmAction({ title: info.exit.isExit ? 'Confirm student graduation?' : 'Confirm student promotion?', message: `${info.class.name}: ${description}. This updates student class/status and records academic history.`, confirmLabel: info.exit.isExit ? 'Graduate students' : 'Promote students', tone: 'success' });
    if (!confirmed) return;
    setBusy(true); setError(''); setNotice('');
    try {
      let result;
      if (info.exit.isExit) {
        result = await post('/promotions/graduate-level', {
          fromClassId: info.class.id,
          items: selectedIds.map(studentId => ({ studentId, toClassId: destinations[studentId] || null })),
        });
        setNotice(`${result.moved} student(s) moved to the next level, ${result.left} graduated and left the school, ${repeating} recorded as repeating.`);
      } else {
        result = await post('/promotions/promote', { fromClassId: info.class.id, toClassId, studentIds: selectedIds });
        setNotice(`${result.moved} student(s) promoted to ${targetName}; ${repeating} recorded as repeating.`);
      }
      const refreshed = await get(`/promotions/classes/${classId}`);
      setInfo(refreshed);
      setSelected(Object.fromEntries(refreshed.students.map(student => [student.id, student.recommendation === 'promote'])));
      const nextLevelClasses = classes.filter(item => item.level === refreshed.exit.nextLevel && item.status === 'active');
      const defaultDestination = nextLevelClasses.some(item => item.id === refreshed.suggestedClass?.id) ? refreshed.suggestedClass.id : '';
      setDestinations(Object.fromEntries(refreshed.students.map(student => [student.id, defaultDestination])));
    } catch (e) { setError(e.message || 'The promotion operation failed.'); }
    finally { setBusy(false); }
  }

  if (!token() || !user || !isSchoolAdmin(user)) return null;

  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold text-blue-700">Academic administration</p><h1 className="mt-1 text-3xl font-bold">Promotion and graduation</h1><p className="mt-2 text-sm text-slate-500">Move students to the next class or graduate them at the end of an education level.</p></div></header>
    <div className={panel + ' mb-5'}><p className="text-sm leading-6 text-slate-700"><strong>Before changing the academic session:</strong> complete promotions first. Students who remain unticked are recorded as repeating when at least one student is moved. Final classes graduate: students may move to the next level or leave the school. Existing academic records are retained.</p></div>
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <section className={panel}><label className="block max-w-xl text-sm font-semibold">Class to move students out of<select className={selectClass + ' mt-2'} value={classId} onChange={e => setClassId(e.target.value)}><option value="">Select a class</option>{classes.map(item => <option key={item.id} value={item.id}>{item.name} · {item.level} · {item.studentCount ?? 0} students</option>)}</select></label>
      {loading && <p className="mt-4 text-sm text-slate-500">Loading promotion details…</p>}
      {info && !loading && <div className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">{info.class.name} · {info.exit.isExit ? info.exit.label : 'Promotion'}</h2><p className="mt-1 text-xs text-slate-500">Advice for {info.rule.year} · Pass mark {info.rule.passMark}{info.rule.minAttendance > 0 ? ` · Minimum attendance ${info.rule.minAttendance}%` : ''}{info.rule.approvedOnly ? ' · Approved results only' : ''}</p></div><p className="text-sm font-semibold">{selectedCount} of {info.students.length} selected</p></div>
        {info.exit.isExit ? <div className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">{info.exit.nextLevel ? `Graduates may join an active ${info.exit.nextLevel} class or leave the school.` : 'This is the final level. Selected students can only graduate and leave the school.'}</div> : <div className="mt-4 max-w-md"><label className="text-sm font-medium">Promote selected students to<select className={selectClass + ' mt-1'} value={info.suggestedClass?.id && activeSameLevel.some(item => item.id === info.suggestedClass.id) ? info.suggestedClass.id : activeSameLevel[0]?.id || ''} onChange={e => setInfo(old => ({ ...old, suggestedClass: activeSameLevel.find(item => item.id === e.target.value) || null }))}>{activeSameLevel.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>}
        <div className="mt-4 flex flex-wrap items-center gap-2"><button type="button" onClick={() => chooseAll('recommended')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Select recommended</button><button type="button" onClick={() => chooseAll('all')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Select all</button><button type="button" onClick={() => chooseAll('none')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Clear selection</button></div>
        <div className="mt-4 overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Move</th><th className="p-3">Admission no.</th><th className="p-3">Student</th><th className="p-3">Gender</th><th className="p-3">Average</th><th className="p-3">Attendance</th><th className="p-3">Advice</th>{info.exit.isExit && <th className="p-3">Destination</th>}</tr></thead><tbody className="divide-y divide-slate-100">{info.students.map(student => <tr key={student.id}><td className="p-3"><input aria-label={`Select ${student.name}`} type="checkbox" checked={!!selected[student.id]} onChange={e => setSelected(old => ({ ...old, [student.id]: e.target.checked }))}/></td><td className="p-3">{student.admissionNo}</td><td className="p-3 font-medium">{student.name}</td><td className="p-3">{student.gender || '—'}</td><td className="p-3">{student.average ?? '—'}</td><td className="p-3">{student.attendanceRate == null ? '—' : `${student.attendanceRate}%`}</td><td className="p-3"><span title={(student.reasons || []).join('. ')} className={`rounded-full px-2 py-1 text-xs font-semibold ${advice[student.recommendation]?.[1] || advice.no_data[1]}`}>{advice[student.recommendation]?.[0] || 'No data'}</span></td>{info.exit.isExit && <td className="min-w-52 p-3"><select aria-label={`Destination for ${student.name}`} className={selectClass} value={destinations[student.id] || ''} onChange={e => setDestinations(old => ({ ...old, [student.id]: e.target.value }))}><option value="">Leave school (graduate)</option>{activeNextLevel.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></td>}</tr>)}</tbody></table></div>
        {!selectedCount && <p className="mt-3 text-sm text-amber-700">Select at least one student to process. Unticked students are recorded as repeating only when a promotion or graduation is submitted.</p>}
        <div className="mt-5 flex justify-end"><button type="button" disabled={busy || !selectedCount || (info.exit.isExit ? !info.exit.nextLevel && selectedIds.some(id => destinations[id]) : !activeSameLevel.length)} onClick={submit} className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Processing…' : info.exit.isExit ? 'Graduate selected students' : 'Promote selected students'}</button></div>
      </div>}
      {!loading && !info && <p className="mt-4 text-sm text-slate-500">Choose a class to review its students and promotion recommendations.</p>}
    </section>
    <p className="mt-6 text-center text-xs text-slate-400">Nextech SMS · Promotion decisions are validated and recorded by the backend.</p>
  </div></main>;
}
