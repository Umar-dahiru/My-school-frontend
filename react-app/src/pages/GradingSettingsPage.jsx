import { isSchoolAdmin } from '../roles.js';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { get, put, savedUser, token } from '../../../js/api.js';

const field = 'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100';
const GRADE_ORDER = ['A', 'B', 'C', 'D', 'E', 'F'];

export default function GradingSettingsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const user = useMemo(() => savedUser(), []);
  const [data, setData] = useState(null);
  const [level, setLevel] = useState('');
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    if (!isSchoolAdmin(user)) { navigate('/dashboard', { replace: true }); return; }
    let live = true;
    get('/grading-config').then(result => {
      if (!live) return;
      setData(result);
      const requested = searchParams.get('section');
      const first = requested && result.levels?.[requested] ? requested : Object.keys(result.levels || {})[0] || '';
      setLevel(first);
      setConfig(first ? result.levels[first] : null);
    }).catch(e => { if (live) setError(e.message || 'Unable to load section grading settings.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [navigate, user, searchParams]);

  function chooseSection(next) {
    setLevel(next);
    setConfig(data?.levels?.[next] ? structuredClone(data.levels[next]) : null);
    setError('');
    setNotice('');
  }

  function updateGrade(index, key, value) {
    setConfig(current => ({
      ...current,
      grades: current.grades.map((grade, i) => i === index ? { ...grade, [key]: key === 'min' ? Number(value) : value } : grade),
    }));
  }

  async function save() {
    if (!level || !config) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await put('/grading-config', { level, config });
      setData(current => ({ ...current, levels: { ...current.levels, [level]: result.config } }));
      setConfig(result.config);
      setNotice('Grading configuration saved for ' + level + '.');
    } catch (e) { setError(e.message || 'Unable to save grading settings.'); }
    finally { setSaving(false); }
  }

  if (!token() || !user || !isSchoolAdmin(user)) return null;
  const total = config ? Number(config.examMarks || 0) + config.caMarks.slice(0, config.caCount).reduce((sum, value) => sum + Number(value || 0), 0) : 0;

  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
    <header><p className="text-sm font-bold uppercase tracking-wide text-blue-700">Section settings</p><h1 className="mt-1 text-3xl font-extrabold">Grading configuration</h1><p className="mt-2 text-base text-slate-600">Each school section can use its own continuous assessment and grade boundaries.</p></header>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
    {loading ? <div className="skeleton-shimmer h-72 rounded-2xl border border-slate-200 bg-white"/> : !data || !Object.keys(data.levels || {}).length ? <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"><h2 className="text-lg font-bold">No active sections</h2><p className="mt-2 text-sm text-slate-500">Create a section in Classes & sections before configuring its grading scale.</p><button onClick={() => navigate('/classes')} className="mt-4 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white">Open Classes & sections</button></section> : <>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="block text-sm font-bold text-slate-700">School section<select className={field} value={level} onChange={e => chooseSection(e.target.value)}>{Object.keys(data.levels).map(name => <option key={name} value={name}>{name}</option>)}</select></label>
        {config && <div className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-sm font-semibold text-slate-700">Number of CA components<select className={field} value={config.caCount} onChange={e => setConfig(c => ({ ...c, caCount: Number(e.target.value) }))}>{[0,1,2,3].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
            <label className="text-sm font-semibold text-slate-700">Examination maximum<input className={field} type="number" min="1" max="100" value={config.examMarks} onChange={e => setConfig(c => ({ ...c, examMarks: Number(e.target.value) }))}/></label>
            <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-bold uppercase text-slate-500">Total maximum</p><p className={'mt-1 text-2xl font-extrabold ' + (total === 100 ? 'text-emerald-700' : 'text-amber-700')}>{total}/100</p><p className="text-xs text-slate-500">Enabled CA marks plus examination.</p></div>
          </div>
          <div><h2 className="text-lg font-bold">Continuous assessment maximums</h2><p className="mt-1 text-sm text-slate-500">Only the enabled CA components count toward the 100-mark total.</p><div className="mt-3 grid gap-3 sm:grid-cols-3">{config.caMarks.map((mark,index) => <label key={index} className="text-sm font-semibold text-slate-700">CA {index + 1} maximum<input className={field} type="number" min={config.caCount > index ? 1 : 0} max="100" disabled={index >= config.caCount} value={mark} onChange={e => setConfig(c => ({ ...c, caMarks: c.caMarks.map((v,i) => i === index ? Number(e.target.value) : v) }))}/></label>)}</div></div>
          <div><h2 className="text-lg font-bold">Grade boundaries</h2><p className="mt-1 text-sm text-slate-500">Keep grade order A to F. A starts at 80 and F starts at 0.</p><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[540px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-3">Grade</th><th className="px-3 py-3">Minimum mark</th><th className="px-3 py-3">Remark</th></tr></thead><tbody className="divide-y divide-slate-100">{config.grades.map((grade,index) => <tr key={grade.grade}><td className="px-3 py-3 font-bold">{GRADE_ORDER[index]}</td><td className="px-3 py-3"><input className={field + ' max-w-28'} type="number" min="0" max="100" value={grade.min} onChange={e => updateGrade(index,'min',e.target.value)}/></td><td className="px-3 py-3"><input className={field} maxLength="40" value={grade.remark} onChange={e => updateGrade(index,'remark',e.target.value)}/></td></tr>)}</tbody></table></div></div>
          <div className="flex flex-wrap justify-between gap-3 border-t border-slate-100 pt-5"><button type="button" onClick={() => setConfig(JSON.parse(JSON.stringify(data.defaults[level])))} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-700">Restore default scale</button><button type="button" disabled={saving || total !== 100} onClick={save} className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save section grading'}</button></div>
        </div>}
      </section>
    </>}
  </main>;
}
