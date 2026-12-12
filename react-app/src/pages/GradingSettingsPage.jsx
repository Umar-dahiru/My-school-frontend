import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get, put, token, savedUser } from '../../../js/api.js';

const LEVELS = ['Nursery', 'Primary', 'JSS', 'SSS'];
const GRADES = ['A', 'B', 'C', 'D', 'E', 'F'];
const cls = 'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100';
const clone = value => JSON.parse(JSON.stringify(value));
function Field({ label, children }) { return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>; }

export default function GradingSettingsPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const [levels, setLevels] = useState({});
  const [defaults, setDefaults] = useState({});
  const [activeLevel, setActiveLevel] = useState('Nursery');
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    if (user.role !== 'admin') { navigate('/dashboard', { replace: true }); return; }
    get('/grading-config').then(result => {
      setLevels(result.levels || {});
      setDefaults(result.defaults || {});
      setConfig(clone((result.levels || {})[activeLevel] || (result.defaults || {})[activeLevel]));
    }).catch(e => setError(e.message || 'Unable to load grading configuration.'))
      .finally(() => setLoading(false));
  }, [navigate, user, activeLevel]);

  function switchLevel(level) {
    setActiveLevel(level);
    setConfig(clone(levels[level] || defaults[level]));
    setError(''); setNotice('');
  }

  function update(key, value) { setConfig(current => ({ ...current, [key]: value })); }
  function updateCa(index, value) {
    setConfig(current => ({ ...current, caMarks: current.caMarks.map((mark, i) => i === index ? Number(value) : mark) }));
  }
  function updateGrade(index, key, value) {
    setConfig(current => ({ ...current, grades: current.grades.map((grade, i) => i === index ? { ...grade, [key]: key === 'min' ? Number(value) : value } : grade) }));
  }

  const total = config ? Number(config.examMarks || 0) + config.caMarks.slice(0, config.caCount).reduce((sum, mark) => sum + Number(mark || 0), 0) : 0;
  const validation = (() => {
    if (!config) return '';
    if (!Number.isInteger(config.caCount) || config.caCount < 0 || config.caCount > 3) return 'Choose between zero and three CA components.';
    if (config.caMarks.length !== 3 || config.caMarks.some((mark, i) => !Number.isInteger(Number(mark)) || Number(mark) < 0 || (i < config.caCount && Number(mark) < 1))) return 'Enter valid whole-number maximum marks for each enabled CA.';
    if (!Number.isInteger(Number(config.examMarks)) || Number(config.examMarks) < 1 || Number(config.examMarks) > 100) return 'Exam maximum must be between 1 and 100.';
    if (total !== 100) return 'Enabled CA marks and exam marks must total exactly 100.';
    if (config.grades.length !== 6 || config.grades.some((g, i) => g.grade !== GRADES[i] || !Number.isInteger(Number(g.min)) || Number(g.min) < 0 || Number(g.min) > 100 || !g.remark.trim() || g.remark.length > 40)) return 'Enter all six grade bands with valid minimum marks and remarks (maximum 40 characters).';
    if (config.grades[0].min !== 80 || config.grades[5].min !== 0 || config.grades.some((g, i) => i > 0 && config.grades[i - 1].min <= g.min)) return 'Grade minimums must descend from A (80) to F (0).';
    return '';
  })();

  async function save() {
    if (validation) { setError(validation); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await put('/grading-config', { level: activeLevel, config });
      setLevels(current => ({ ...current, [activeLevel]: result.config }));
      setConfig(clone(result.config));
      setNotice(activeLevel + ' grading configuration saved.');
    } catch (e) { setError(e.message || 'Unable to save grading configuration.'); }
    finally { setBusy(false); }
  }

  function restoreDefault() {
    if (!defaults[activeLevel]) return;
    if (!window.confirm('Restore the server default grading configuration for ' + activeLevel + '? This affects new assessment sheets only.')) return;
    setConfig(clone(defaults[activeLevel]));
    setNotice('Default loaded in the form. Save to apply it to new assessment sheets.');
    setError('');
  }

  if (!token() || !user) return null;
  if (loading) return <main className="min-h-screen bg-slate-50 p-8 text-slate-500">Loading grading settings…</main>;

  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-5xl">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold text-blue-700">Academic configuration</p><h1 className="mt-1 text-3xl font-bold">Grading settings</h1><p className="mt-2 text-sm text-slate-500">Configure assessment components and grade boundaries for each education level.</p></div><Link to="/dashboard" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Dashboard</Link></header>
    {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}{error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><Field label="Education level"><select className={cls} value={activeLevel} onChange={e => switchLevel(e.target.value)}>{LEVELS.map(level => <option key={level}>{level}</option>)}</select></Field><p className="text-sm text-slate-500">Maximum total: <strong className={total === 100 ? 'text-emerald-700' : 'text-red-700'}>{total} / 100</strong></p></div>
      {config && <>
        <h2 className="text-lg font-bold">Assessment structure</h2>
        <p className="mt-1 text-sm text-slate-500">Choose the number of continuous assessment components. Enabled CA marks plus the examination maximum must equal 100.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Number of CA components"><select className={cls} value={config.caCount} onChange={e => update('caCount', Number(e.target.value))}>{[0,1,2,3].map(n => <option key={n} value={n}>{n} {n === 1 ? 'CA' : 'CAs'}</option>)}</select></Field>
          {config.caMarks.map((mark,index) => <Field key={index} label={'CA' + (index + 1) + ' maximum'}><input className={cls} type="number" min="0" max="100" disabled={index >= config.caCount} value={mark} onChange={e => updateCa(index,e.target.value)} /></Field>)}
          <Field label="Exam maximum"><input className={cls} type="number" min="1" max="100" value={config.examMarks} onChange={e => update('examMarks',Number(e.target.value))} /></Field>
        </div>
        <div className="mt-8"><h2 className="text-lg font-bold">Grade boundaries and remarks</h2><p className="mt-1 text-sm text-slate-500">Minimum scores must descend from A to F. A begins at 80 and F begins at 0.</p><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-3">Grade</th><th className="px-3 py-3">Minimum mark</th><th className="px-3 py-3">Remark</th></tr></thead><tbody className="divide-y divide-slate-100">{config.grades.map((grade,index) => <tr key={grade.grade}><td className="px-3 py-3 font-bold">{grade.grade}</td><td className="px-3 py-2"><input aria-label={grade.grade + ' minimum mark'} className="w-28 rounded-lg border border-slate-300 px-3 py-2" type="number" min="0" max="100" value={grade.min} disabled={index === 0 || index === 5} onChange={e => updateGrade(index,'min',Number(e.target.value))} /></td><td className="px-3 py-2"><input aria-label={grade.grade + ' remark'} className="w-full rounded-lg border border-slate-300 px-3 py-2" maxLength="40" value={grade.remark} onChange={e => updateGrade(index,'remark',e.target.value)} /></td></tr>)}</tbody></table></div></div>
        <div className="mt-7 flex flex-wrap gap-2 border-t border-slate-100 pt-5"><button disabled={busy || Boolean(validation)} onClick={save} className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save grading configuration'}</button><button disabled={busy} onClick={restoreDefault} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold">Restore server default</button></div>
        {validation && <p className="mt-3 text-sm text-red-700">{validation}</p>}
        <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">A grading configuration is snapshotted when a new assessment sheet is first saved. Changes made here apply to new sheets; existing sheets keep their saved grading rules and are not automatically regraded.</p>
      </>}
    </section>
  </div></main>;
}
