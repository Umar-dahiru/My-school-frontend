import { useEffect, useState } from 'react';
import { get, put } from '../../../js/api.js';

const field = 'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-500';
const ORDER = ['A','B','C','D','E','F'];

export default function GradingSettingsPanel() {
  const [data,setData] = useState(null);
  const [level,setLevel] = useState('');
  const [config,setConfig] = useState(null);
  const [editing,setEditing] = useState(false);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');

  useEffect(() => {
    let live = true;
    get('/grading-config').then(result => {
      if (!live) return;
      setData(result);
      const first = Object.keys(result.levels || {})[0] || '';
      setLevel(first);
      setConfig(first ? structuredClone(result.levels[first]) : null);
    }).catch(e => { if (live) setError(e.message || 'Unable to load grading settings.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);

  function choose(next) {
    setLevel(next);
    setConfig(data?.levels?.[next] ? structuredClone(data.levels[next]) : null);
    setEditing(false); setError(''); setNotice('');
  }
  function updateGrade(index,key,value) {
    setConfig(current => ({ ...current, grades: current.grades.map((grade,i) => i === index ? { ...grade, [key]: key === 'min' ? Number(value) : value } : grade) }));
  }
  function cancel() {
    setConfig(data?.levels?.[level] ? structuredClone(data.levels[level]) : null);
    setEditing(false); setError('');
  }
  async function save() {
    if (!level || !config) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await put('/grading-config',{level,config});
      setData(current => ({...current,levels:{...current.levels,[level]:result.config}}));
      setConfig(result.config); setEditing(false);
      setNotice('Grading configuration saved for ' + level + '.');
    } catch(e) { setError(e.message || 'Unable to save grading settings.'); }
    finally { setSaving(false); }
  }
  const total = config ? Number(config.examMarks || 0) + config.caMarks.slice(0,config.caCount).reduce((sum,value)=>sum+Number(value||0),0) : 0;

  return <section id="grading-settings" className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-blue-700">Academic rules</p><h2 className="text-xl font-bold">Grading configuration</h2><p className="mt-1 text-sm text-slate-500">Set continuous-assessment marks and grade boundaries for each active school section.</p></div>{config && !editing && <button type="button" onClick={()=>setEditing(true)} className="rounded-xl border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700">Edit grading settings</button>}</div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {loading ? <div className="mt-5 h-36 animate-pulse rounded-xl bg-slate-100"/> : !data || !Object.keys(data.levels || {}).length ? <p className="mt-5 rounded-xl border border-dashed p-5 text-sm text-slate-500">No active school sections. Create a section in Classes before configuring grading.</p> : <>
      <label className="mt-5 block max-w-sm text-sm font-semibold">School section<select className={field} value={level} onChange={e=>choose(e.target.value)}>{Object.keys(data.levels).map(name=><option key={name}>{name}</option>)}</select></label>
      {config && <fieldset disabled={!editing} className="mt-5 space-y-5 disabled:opacity-90">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-semibold">Number of CA components<select className={field} value={config.caCount} onChange={e=>setConfig(c=>({...c,caCount:Number(e.target.value)}))}>{[0,1,2,3].map(n=><option key={n}>{n}</option>)}</select></label>
          <label className="text-sm font-semibold">Examination maximum<input type="number" min="1" max="100" className={field} value={config.examMarks} onChange={e=>setConfig(c=>({...c,examMarks:Number(e.target.value)}))}/></label>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-bold uppercase text-slate-500">Total maximum</p><p className={'mt-1 text-2xl font-extrabold '+(total===100?'text-emerald-700':'text-amber-700')}>{total}/100</p></div>
        </div>
        <div><h3 className="font-bold">Continuous assessment maximums</h3><div className="mt-3 grid gap-3 sm:grid-cols-3">{config.caMarks.map((mark,index)=><label key={index} className="text-sm font-semibold">CA {index+1} maximum<input type="number" min={config.caCount>index?1:0} max="100" disabled={!editing || index>=config.caCount} className={field} value={mark} onChange={e=>setConfig(c=>({...c,caMarks:c.caMarks.map((v,i)=>i===index?Number(e.target.value):v)}))}/></label>)}</div></div>
        <div><h3 className="font-bold">Grade boundaries</h3><p className="mt-1 text-xs text-slate-500">Grade order A to F. A starts at 80 and F starts at 0.</p><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[540px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-3">Grade</th><th className="px-3 py-3">Minimum mark</th><th className="px-3 py-3">Remark</th><th className="px-3 py-3">Band colour</th></tr></thead><tbody className="divide-y divide-slate-100">{config.grades.map((grade,index)=><tr key={grade.grade}><td className="px-3 py-3 font-bold">{ORDER[index]}</td><td className="px-3 py-3"><input type="number" min="0" max="100" className={field+' max-w-28'} value={grade.min} onChange={e=>updateGrade(index,'min',e.target.value)}/></td><td className="px-3 py-3"><input maxLength="40" className={field} value={grade.remark} onChange={e=>updateGrade(index,'remark',e.target.value)}/></td><td className="px-3 py-3"><input aria-label={ORDER[index]+' grade band colour'} type="color" className="h-10 w-16 cursor-pointer rounded-lg border border-slate-300 bg-white p-1" value={grade.color || ['#15803d','#65a30d','#ca8a04','#ea580c','#dc2626','#991b1b'][index]} onChange={e=>updateGrade(index,'color',e.target.value)}/></td></tr>)}</tbody></table></div></div>
      </fieldset>}
      {config && editing && <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={()=>{setConfig(structuredClone(data.defaults[level]));}} className="mr-auto rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold">Restore defaults</button><button type="button" onClick={cancel} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold">Cancel</button><button type="button" disabled={saving||total!==100} onClick={save} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving?'Saving…':'Save grading settings'}</button></div>}
    </>}
  </section>;
}
