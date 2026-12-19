import { useEffect, useMemo, useState } from 'react';
import { get, put } from '../../../js/api.js';
import ReportDesignGallery, { createDesignSampleData } from './ReportDesignGallery.jsx';
import ReportCardPdfPreview from './ReportCardPdfPreview.jsx';
import { REPORT_DESIGNS } from '../report-designs/registry.js';
import { buildReportTemplate, defaultReportCardSettings, designAllowedForLevel, levelKey, REPORT_ACCENTS, REPORT_SHOW_GROUPS, toggleSupportHint } from '../utils/fixedReportCardSettings.js';

const control='min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm';
const contrastRatio=(hex)=>{
  const rgb=hex.replace('#','').match(/.{2}/g)?.map(v=>parseInt(v,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4)||[0,0,0];
  const lum=rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
  return 1.05/(lum+0.05);
};

export default function FixedReportCardSettings(){
  const [saved,setSaved]=useState(null);
  const [draft,setDraft]=useState(null);
  const [levels,setLevels]=useState([]);
  const [logo,setLogo]=useState(null);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [preview,setPreview]=useState(null);
  const [confirmReset,setConfirmReset]=useState(false);
  const [selectedLevel,setSelectedLevel]=useState('');
  const dirty=useMemo(()=>Boolean(saved&&draft&&JSON.stringify(saved)!==JSON.stringify(draft)),[saved,draft]);

  useEffect(()=>{
    let live=true;
    Promise.all([get('/report-settings'),get('/settings'),get('/public/branding').catch(()=>({}))]).then(([result,school,branding])=>{
      if(!live)return;
      const names=result.sections||[];
      const initial=result.reportCardSettings||defaultReportCardSettings(names);
      setLevels(names);setSaved(initial);setDraft(structuredClone(initial));setSelectedLevel(names[0]||'');
      setLogo(branding.logo||school.logo||school.schoolLogo||null);
    }).catch(e=>live&&setError(e.message||'Unable to load report-card settings.')).finally(()=>live&&setLoading(false));
    return()=>{live=false;};
  },[]);

  useEffect(()=>{
    if(!dirty)return;
    const warn=e=>{e.preventDefault();e.returnValue='';};
    window.addEventListener('beforeunload',warn);
    return()=>window.removeEventListener('beforeunload',warn);
  },[dirty]);

  function updateShow(key,value){setDraft(current=>({...current,show:{...current.show,[key]:value}}));setMessage('');}
  function previewDesign(design){
    const level=levels.find(item=>designAllowedForLevel(design,item))||levels[0]||'Primary';
    const template=buildReportTemplate({...draft,designByLevel:{...draft.designByLevel,[levelKey(level)]:design.id}},level);
    const sample=createDesignSampleData(design,logo);sample.student.level=level;setPreview({template,sample,level,design});
  }
  async function save(){
    setSaving(true);setError('');setMessage('');
    try{const result=await put('/report-settings',draft);setSaved(result);setDraft(structuredClone(result));setMessage('Saved');}
    catch(e){setError(e.message||'Could not save report-card settings.');}
    finally{setSaving(false);}
  }
  function reset(){
    const next=defaultReportCardSettings(levels);
    setDraft(next);setConfirmReset(false);setMessage('Defaults restored in this draft. Save to apply them.');
  }
  function chooseLevelDesign(level,designId){
    setDraft(current=>({...current,designByLevel:{...current.designByLevel,[levelKey(level)]:designId}}));
    setSelectedLevel(level);setMessage('');
  }

  if(loading)return <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">Loading report-card settings…</section>;
  if(!draft)return null;
  const currentDesignId=draft.designByLevel?.[levelKey(selectedLevel)]||'classic-green';
  const currentDesign=REPORT_DESIGNS.find(item=>item.id===currentDesignId)||REPORT_DESIGNS[0];
  const ratio=contrastRatio(draft.look.accent);
  const disabledSetup={photo:{label:'Set up student photos',href:'/students'},verificationQr:{label:'Set up report verification',href:'/settings#report-card-settings'},stamp:{label:'Set up school stamp',href:'/settings#report-card-settings'}};

  return <>
    <section id="report-cards" className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4"><h2 className="text-lg font-bold">Report cards</h2><p className="mt-1 text-sm text-slate-600">Choose a design for each school section and decide what appears on printed reports.</p></div>
      {error&&<p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message&&<p role="status" className="mb-3 text-sm text-emerald-700">{message}</p>}
      <div className="space-y-6">
        <section><h3 className="font-semibold">Designs</h3><p className="mt-1 text-xs text-slate-500">Tap Preview to see a sample report.</p>
          <ReportDesignGallery fixed selectedId={currentDesignId} availableLevels={levels} schoolLogo={logo} onPreview={previewDesign}/>
          <div className="mt-4 space-y-3">{levels.map(level=>{
            const key=levelKey(level);const selected=draft.designByLevel?.[key]||'classic-green';
            const allowed=REPORT_DESIGNS.filter(design=>designAllowedForLevel(design,level));
            return <label key={level} className="block rounded-xl border border-slate-200 p-3 text-sm"><span className="mb-1 block font-semibold">{level}</span><select className={control} value={selected} onChange={e=>chooseLevelDesign(level,e.target.value)}>{allowed.map(design=><option key={design.id} value={design.id}>{design.name}</option>)}</select><span className="mt-2 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">Selected · {allowed.find(item=>item.id===selected)?.name||'Classic Green'}</span></label>;
          })}</div>
        </section>
        <section><h3 className="font-semibold">Show on report card</h3><p className="mt-1 text-xs text-slate-500">Hidden automatically when there is no data.</p>
          <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">Always shown: school heading, student name, admission number, subjects, totals and grades.</p>
          <div className="mt-4 space-y-5">{REPORT_SHOW_GROUPS.map(group=><div key={group.title}><h4 className="mb-2 text-sm font-semibold text-slate-700">{group.title}</h4><div className="divide-y divide-slate-100 rounded-xl border border-slate-200">{group.items.map(([key,label])=>{
            const hint=toggleSupportHint(currentDesign,key);
            const setup=disabledSetup[key];
            const disabled=Boolean(hint)||Boolean(setup);
            const checked=!hint&&Boolean(draft.show[key]);
            return <div key={key} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2"><div className="min-w-0"><span className="text-sm">{label}</span>{hint&&<p className="text-xs text-amber-700">{hint}</p>}{setup&&<a href={setup.href} className="block text-xs text-blue-700 underline">{setup.label}</a>}</div><button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={()=>updateShow(key,!draft.show[key])} className={'relative flex h-11 w-12 shrink-0 items-center rounded-full transition '+(checked?'bg-emerald-700':'bg-slate-300')+(disabled?' cursor-not-allowed opacity-40':'')}><span className={'absolute top-3 h-5 w-5 rounded-full bg-white shadow transition '+(checked?'left-6':'left-1')}/></button></div>;
          })}</div></div>)}</div>
        </section>
        <section><h3 className="font-semibold">Look</h3><p className="mt-1 text-xs text-slate-500">Choose the accent colour and report text size.</p>
          <div className="mt-3 flex flex-wrap gap-3">{REPORT_ACCENTS.map(color=><button type="button" key={color} aria-label={'Accent '+color} aria-pressed={draft.look.accent===color} onClick={()=>setDraft(current=>({...current,look:{...current.look,accent:color}}))} className={'h-11 w-11 rounded-full border-2 '+(draft.look.accent===color?'border-slate-900 ring-2 ring-slate-300':'border-white shadow')} style={{backgroundColor:color}}/>)}</div>
          <label className="mt-4 block text-sm font-medium">Custom colour<input className={control+' mt-1'} value={draft.look.accent} maxLength={7} onChange={e=>setDraft(current=>({...current,look:{...current.look,accent:e.target.value}}))} placeholder="#2f7a5f"/></label>
          {/^#[0-9a-fA-F]{6}$/.test(draft.look.accent)&&ratio<4.5&&<p className="mt-2 text-sm text-amber-700">This colour may not provide enough contrast with white text (below 4.5:1).</p>}
          <div className="mt-4"><p className="mb-2 text-sm font-medium">Text size</p><div className="grid grid-cols-3 gap-2">{[['small','Small'],['normal','Normal'],['large','Large']].map(([value,label])=><button key={value} type="button" aria-pressed={draft.look.textSize===value} onClick={()=>setDraft(current=>({...current,look:{...current.look,textSize:value}}))} className={'min-h-11 rounded-lg border px-3 text-sm '+(draft.look.textSize===value?'border-emerald-700 bg-emerald-50 text-emerald-800':'border-slate-300')}>{label}</button>)}</div></div>
          <label className="mt-4 block text-sm font-medium">Footer text (optional)<input className={control+' mt-1'} maxLength={80} value={draft.footerText||''} onChange={e=>setDraft(current=>({...current,footerText:e.target.value}))}/></label>
        </section>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"><button type="button" onClick={()=>setConfirmReset(true)} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm">Reset to defaults</button></div>
      </div>
      {confirmReset&&<div role="dialog" aria-modal="true" className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-4"><div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"><h3 className="font-bold">Reset report-card settings?</h3><p className="mt-2 text-sm text-slate-600">This restores the default designs and switches. Your saved settings remain unchanged until you save.</p><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={()=>setConfirmReset(false)} className="min-h-11 rounded-lg border px-4 text-sm">Cancel</button><button type="button" onClick={reset} className="min-h-11 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white">Reset</button></div></div></div>}
    </section>
    {<div className="sticky bottom-2 z-40 mt-4 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur"><span className="text-xs text-slate-600">{dirty?'Unsaved changes':message||'Your settings are saved.'}</span><div className="flex gap-2"><button type="button" onClick={()=>setPreview(()=>{const level=selectedLevel||levels[0];const sample=createDesignSampleData(currentDesign,logo);if(level)sample.student.level=level;return {template:buildReportTemplate(draft,level),sample,level,design:currentDesign};})} data-testid="report-card-preview" className="min-h-11 rounded-lg border px-3 text-sm font-semibold">Preview</button><button type="button" disabled={saving||!dirty||!/^#[0-9a-fA-F]{6}$/.test(draft.look.accent)} onClick={save} className="min-h-11 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white disabled:opacity-40">{saving?'Saving…':'Save'}</button></div></div>}
    {preview&&<ReportCardPdfPreview classId="" studentId="" studentName="Sample student" className={preview.sample.student.className} year={preview.sample.session} term={preview.sample.term} draftTemplate={preview.template} sampleData={preview.sample} onClose={()=>setPreview(null)} onPreviewRealStudent={()=>{setPreview(null);window.location.assign('/reports');}} />}
  </>;
}
