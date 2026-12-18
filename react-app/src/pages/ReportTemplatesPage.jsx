import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { get, post, put, del, savedUser, token } from '../../../js/api.js';
import { isSchoolAdmin } from '../roles.js';
import { createClassicTemplate, REPORT_FIELD_IDS, REPORT_BLOCK_TYPES, validateReportTemplate } from '../utils/reportTemplateSchema.js';
import ReportCardPdfPreview from '../components/ReportCardPdfPreview.jsx';
import ReportDesignGallery, { createDesignSampleData } from '../components/ReportDesignGallery.jsx';
import { getReportDesign } from '../report-designs/registry.js';
import { hasAccessibleContrast } from '../utils/reportDesignUtils.js';

const control = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm';
const fieldLabel = Object.fromEntries(REPORT_FIELD_IDS.map(field => [field, field.replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase())]));
const initialTemplate = () => createClassicTemplate();

function SortableSection({ section, index, total, onChange, onMove, onRemove, onUngroup }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({id:section.id});
  const style = {transform:CSS.Transform.toString(transform),transition};
  const fields = section.fields || [];
  const columns = section.columns || [];
  const locked = Boolean(section.locked) || (section.type === 'row' && (section.children || []).some(child => child.locked));
  return <article ref={setNodeRef} style={style} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" aria-label="Drag section" {...attributes} {...listeners} className="min-h-11 min-w-11 rounded-lg border border-slate-200 text-lg touch-none">⠿</button>
      <div className="min-w-0 flex-1"><p className="font-semibold">{section.title || section.type}</p><p className="text-xs text-slate-500">{section.type}{locked?' · Locked':''}</p></div>
      {locked ? <span aria-label="Locked section" title="Required section" className="px-2">🔒</span> : <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={section.visible !== false} onChange={e=>onChange({...section,visible:e.target.checked})}/>Visible</label>}
      <button type="button" disabled={index===0} onClick={()=>onMove(index,-1)} className="min-h-11 rounded-lg border px-3 text-sm disabled:opacity-30">Up</button>
      <button type="button" disabled={index===total-1} onClick={()=>onMove(index,1)} className="min-h-11 rounded-lg border px-3 text-sm disabled:opacity-30">Down</button>
      {!locked && <button type="button" onClick={onRemove} className="min-h-11 rounded-lg border border-red-200 px-3 text-sm text-red-700">Remove</button>}
    </div>
    {section.type==='row' && <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 text-xs"><span className="font-semibold">Side-by-side:</span>{(section.children||[]).map(child=><span key={child.id} className="rounded bg-white px-2 py-1">{child.title||child.type}</span>)}<button type="button" onClick={onUngroup} className="ml-auto min-h-9 rounded border px-2">Ungroup</button></div>}
    {fields.length>0 && <fieldset className="mt-3"><legend className="text-xs font-semibold text-slate-600">Fields</legend><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{fields.map(field=><label key={field} className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked onChange={()=>{if(locked&&['name','admissionNo'].includes(field))return;onChange({...section,fields:fields.filter(item=>item!==field)});}} disabled={locked&&['name','admissionNo'].includes(field)}/>{fieldLabel[field]||field}</label>)}</div><div className="mt-2 flex flex-wrap gap-2">{REPORT_FIELD_IDS.filter(field=>!fields.includes(field)).slice(0,20).map(field=><button type="button" key={field} onClick={()=>onChange({...section,fields:[...fields,field]})} className="min-h-9 rounded-lg bg-slate-100 px-2 text-xs">+ {fieldLabel[field]||field}</button>)}</div></fieldset>}
    {columns.length>0 && <fieldset className="mt-3"><legend className="text-xs font-semibold text-slate-600">Table columns</legend><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{columns.map(column=><label key={column.id} className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked onChange={()=>{if(column.required)return;onChange({...section,columns:columns.filter(item=>item.id!==column.id)});}} disabled={column.required||(['subject','total','grade'].includes(column.id)&&locked)}/>{fieldLabel[column.id]||column.id}{column.required?' · Required':''}</label>)}</div><div className="mt-2 flex flex-wrap gap-2">{REPORT_FIELD_IDS.filter(field=>!columns.some(column=>column.id===field)).slice(0,18).map(field=><button type="button" key={field} onClick={()=>onChange({...section,columns:[...columns,{id:field}]})} className="min-h-9 rounded-lg bg-slate-100 px-2 text-xs">+ {fieldLabel[field]||field}</button>)}</div></fieldset>}
    {['header','keyValue','gradeKey','comments','footer','text'].includes(section.type) && <div className="mt-3 grid gap-2 sm:grid-cols-2"><label className="text-xs font-semibold">Section title<input className={control+' mt-1'} maxLength={120} value={section.title||''} onChange={e=>onChange({...section,title:e.target.value})}/></label>{section.type==='text'||section.type==='footer'?<label className="text-xs font-semibold">Custom text / footer<input className={control+' mt-1'} maxLength={500} value={section.options?.text||section.options?.footerText||''} onChange={e=>onChange({...section,options:{...section.options,[section.type==='footer'?'footerText':'text']:e.target.value}})}/></label>:null}</div>}
  </article>;
}

export default function ReportTemplatesPage() {
  const navigate=useNavigate();
  const user=useMemo(()=>savedUser(),[]);
  const [templates,setTemplates]=useState([]);
  const [selectedId,setSelectedId]=useState('');
  const [draft,setDraft]=useState(initialTemplate);
  const [classes,setClasses]=useState([]);
  const [schoolLogo,setSchoolLogo]=useState(null);
  const [year,setYear]=useState('');
  const [term,setTerm]=useState('First Term');
  const [classId,setClassId]=useState('');
  const [previewOpen,setPreviewOpen]=useState(false);
  const [previewDesign,setPreviewDesign]=useState(null);
  const [previewSample,setPreviewSample]=useState(null);
  const [previewTemplate,setPreviewTemplate]=useState(null);
  const [showAdd,setShowAdd]=useState(false);
  const [errors,setErrors]=useState([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [dirty,setDirty]=useState(false);
  const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}));

  useEffect(()=>{
    if(!token()||!user||!isSchoolAdmin(user)){navigate('/dashboard',{replace:true});return;}
    let live=true;
    Promise.all([get('/report-templates'),get('/classes'),get('/settings')]).then(([t,c,s])=>{
      if(!live)return;
      const items=t.data||[];setTemplates(items);setClasses(c.data||[]);
      setYear(s.academicYear||'');setTerm(s.currentTerm||'First Term');setSchoolLogo(s.logo||s.schoolLogo||null);
      const first=items[0];if(first){setSelectedId(first.id);setDraft(first.json||initialTemplate());}
    }).catch(e=>setMessage(e.message||'Unable to load templates.'));
    return()=>{live=false;};
  },[navigate,user]);

  useEffect(()=>{const warn=e=>{if(!dirty)return;e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty]);
  if(!token()||!user||!isSchoolAdmin(user))return null;

  function updateSection(id,next){setDraft(current=>({...current,sections:current.sections.map(section=>section.type==='row'?{...section,children:section.children.map(child=>child.id===id?next:child)}:section.id===id?next:section)}));setDirty(true);}
  function moveSection(index,delta){setDraft(current=>({...current,sections:arrayMove(current.sections,index,index+delta)}));setDirty(true);}
  function removeSection(id){setDraft(current=>({...current,sections:current.sections.filter(section=>section.id!==id)}));setDirty(true);}
  function pairFirstTwo(){const selected=draft.sections.map((section,index)=>({section,index})).filter(item=>item.section.type!=='row').slice(0,2);if(selected.length<2)return;const ids=new Set(selected.map(item=>item.section.id));const insertion=Math.min(...selected.map(item=>item.index));const rest=draft.sections.filter(section=>!ids.has(section.id));rest.splice(insertion,0,{id:'row-'+Date.now(),type:'row',visible:true,children:selected.map(item=>item.section)});setDraft(current=>({...current,sections:rest}));setDirty(true);}
  function ungroupSection(id){setDraft(current=>({...current,sections:current.sections.flatMap(section=>section.id===id?(section.children||[]):[section])}));setDirty(true);}
  function addBlock(type){
    const base={id:type+'-'+Date.now(),type,visible:true};
    const block=type==='infoGrid'?{...base,fields:['photo','nextTermBegins']}:type==='table'?{...base,columns:[{id:'subject'},{id:'total',required:true},{id:'grade',required:true}]}:type==='keyValue'?{...base,title:'Additional Details',fields:['opened','present']}:type==='comments'?{...base,fields:['teacherComment','principalComment']}:type==='footer'?{...base,fields:['nextTermBegins']}:type==='text'?{...base,options:{text:'Custom report note'}}:type==='spacer'?{...base,options:{height:12}}:base;
    setDraft(current=>({...current,sections:[...current.sections,block]}));setDirty(true);setShowAdd(false);
  }
  async function save(){
    const validation=validateReportTemplate(draft);setErrors(validation);if(validation.length)return;
    setBusy(true);setMessage('');
    try{
      const payload={...draft,version:(Number(draft.version)||0)+1,id:undefined};
      const saved=selectedId?await put('/report-templates/'+selectedId,payload):await post('/report-templates',payload);
      setDraft(saved.json);setSelectedId(saved.id);setTemplates(current=>[...current.filter(item=>item.id!==saved.id),saved]);setDirty(false);setMessage('Template saved.');
    }catch(e){setMessage(e.message||'Unable to save template.');}
    finally{setBusy(false);}
  }
  async function duplicate(){
    if(!selectedId)return;
    setBusy(true);try{const copy=await post('/report-templates/'+selectedId+'/duplicate',{name:draft.name+' copy'});setTemplates(current=>[...current,copy]);setSelectedId(copy.id);setDraft(copy.json);setDirty(false);setMessage('Template duplicated.');}catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  async function remove(){
    if(!selectedId||!window.confirm('Delete this template? It will be archived and cannot be selected for new reports.'))return;
    setBusy(true);try{await del('/report-templates/'+selectedId);const remaining=templates.filter(item=>item.id!==selectedId);setTemplates(remaining);if(remaining[0]){setSelectedId(remaining[0].id);setDraft(remaining[0].json);}else{setSelectedId('');setDraft(initialTemplate());}setDirty(false);setMessage('Template archived.');}catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  async function setDefault(){
    if(!selectedId)return;
    const level=draft.level||null;
    setBusy(true);try{const updated=await post('/report-templates/'+selectedId+'/default',{level});setTemplates(current=>current.map(item=>item.level===level?{...item,isDefault:item.id===selectedId}:item.id===selectedId?updated:item));setMessage('Default template updated.');}catch(e){setMessage(e.message);}finally{setBusy(false);}
  }

  function buildDesignTemplate(current,design) {
    const defaults={
      header:{id:'header',type:'header',visible:true,locked:true},
      'student-info':{id:'student-info',type:'infoGrid',visible:true,locked:true,fields:['name','admissionNo','gender','class','level','position','promotion','classSize']},
      results:{id:'results',type:'table',visible:true,locked:true,columns:['no','subject','ca1','ca2','ca3','exam','total','grade','remark'].map(id=>({id,required:['subject','total','grade'].includes(id)}))},
      attendance:{id:'attendance',type:'keyValue',visible:true,title:'Attendance',fields:['opened','present','late','absent','percent','status']},
      summary:{id:'summary',type:'keyValue',visible:true,title:'Result Summary',fields:['subjectsOffered','subjectsWithResults','passed','failed','total','average','grade','position']},
      'grade-key':{id:'grade-key',type:'gradeKey',visible:true},
      'school-summary':{id:'school-summary',type:'keyValue',visible:true,title:'School Summary',fields:['nextTermBegins']},
      'affective-assessment':{id:'affective-assessment',type:'keyValue',visible:true,fields:[]},
      'psychomotor-assessment':{id:'psychomotor-assessment',type:'keyValue',visible:true,fields:[]},
      comments:{id:'comments',type:'comments',visible:true,fields:['teacherComment','headTeacherComment','principalComment','teacherSignature','principalSignature']},
      footer:{id:'footer',type:'footer',visible:true,fields:['nextTermBegins','dateIssued']},
    };
    const existing=new Map(current.sections.filter(section=>section.type!=='row').map(section=>[section.id,section]));
    const sections=design.defaultSections.map(id=>existing.get(id)||defaults[id]).filter(Boolean);
    const tableIndex=sections.findIndex(section=>section.type==='table');
    if(tableIndex>=0 && design.id==='nigerian-dense')sections[tableIndex]={...sections[tableIndex],columns:['no','subject','ca1','ca2','exam','total','grade','subjectPosition','remark'].map(id=>({id,required:['subject','total','grade'].includes(id)}))};
    if(tableIndex>=0 && design.id==='nursery-ratings')sections[tableIndex]={...sections[tableIndex],columns:['subject','total','grade','remark'].map(id=>({id,required:['subject','total','grade'].includes(id)}))};
    return {...current,designId:design.id,theme:{...design.theme},page:{...current.page,fontFamily:design.fontFamily,margin:26},sections};
  }
  async function useDesign(design) {
    setBusy(true);setMessage('');setErrors([]);
    try {
      const next=buildDesignTemplate(draft,design);
      const validation=validateReportTemplate({...next,version:(Number(next.version)||0)+1});
      if(validation.length){setErrors(validation);throw new Error('Fix the template validation errors before applying this design.');}
      const payload={...next,version:(Number(next.version)||0)+1};
      const saved=selectedId
        ? await put('/report-templates/'+selectedId,{...payload,id:undefined})
        : await post('/report-templates',payload);
      setDraft(saved.json);setSelectedId(saved.id);
      setTemplates(current=>[...current.filter(item=>item.id!==saved.id),saved]);
      setDirty(false);setMessage(design.name+' saved to this report template.');
    } catch(error) { setMessage(error.message||'Unable to apply this design.'); }
    finally { setBusy(false); }
  }
  function previewDesignSample(design) {
    setPreviewDesign(design);setPreviewSample(createDesignSampleData(design,schoolLogo));setPreviewTemplate({...buildDesignTemplate(draft,design),id:'sample-'+design.id});
  }
  function customizeDesign(design) {
    setDraft(current=>buildDesignTemplate(current,design));setDirty(true);setErrors([]);setMessage(design.name+' loaded in the section editor. Save when ready.');
    window.setTimeout(()=>document.getElementById('sections-and-elements')?.scrollIntoView({behavior:'smooth',block:'start'}),0);
  }
  async function setDesignDefault(design,level) {
    setBusy(true);setMessage('');setErrors([]);
    try {
      const next=buildDesignTemplate({...draft,level},design);
      const validation=validateReportTemplate({...next,version:(Number(next.version)||0)+1});
      if(validation.length){setErrors(validation);throw new Error('Fix the template validation errors before setting a default.');}
      const payload={...next,version:(Number(next.version)||0)+1};
      const saved=selectedId
        ? await put('/report-templates/'+selectedId,{...payload,id:undefined})
        : await post('/report-templates',payload);
      await post('/report-templates/'+saved.id+'/default',{level});
      setSelectedId(saved.id);setDraft(saved.json);setTemplates(current=>[...current.filter(item=>item.id!==saved.id).map(item=>item.level===level?{...item,isDefault:false}:item),{...saved,isDefault:true}]);
      setDirty(false);setMessage(design.name+' is now the default for '+level+'.');
    } catch(error) { setMessage(error.message||'Unable to set the design default.'); }
    finally { setBusy(false); }
  }

  function selectTemplate(id){
    if(dirty&&!window.confirm('Discard unsaved changes and open another template?'))return;
    const item=templates.find(template=>template.id===id);if(item){setSelectedId(id);setDraft(item.json);setDirty(false);setErrors([]);}
  }
  function guardLeave(event) {
    const link = event.target.closest?.('a[href]');
    if (!dirty || !link) return;
    const href = link.getAttribute('href') || '';
    if (href.startsWith('/') && href !== window.location.pathname
        && !window.confirm('You have unsaved template changes. Leave without saving?')) {
      event.preventDefault();
    }
  }
  const unused=REPORT_BLOCK_TYPES.filter(type=>!draft.sections.some(section=>section.type===type));
  return <main onClick={guardLeave} className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-6"><div className="mx-auto max-w-5xl">
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><Link to="/settings" className="text-sm text-blue-700">← Settings</Link><h1 className="mt-2 text-2xl font-bold">Report Templates</h1><p className="mt-1 text-sm text-slate-500">Arrange report-card sections and control what appears on printed reports.</p></div><button type="button" onClick={()=>{if(dirty&&!window.confirm('Discard unsaved changes?'))return;setSelectedId('');setDraft(initialTemplate());setDirty(true);}} className="min-h-11 rounded-lg border bg-white px-4 text-sm font-semibold">New template</button></header>
    {message&&<p role="status" className="mb-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{message}</p>}
    <ReportDesignGallery selectedId={draft.designId||'classic-green'} availableLevels={[...new Set(classes.map(item=>item.level).filter(Boolean))]} schoolLogo={schoolLogo} onPreview={previewDesignSample} onUse={useDesign} onCustomize={customizeDesign} onSetDefault={setDesignDefault}/>
    <section className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]"><select className={control} value={selectedId} onChange={e=>selectTemplate(e.target.value)}><option value="">New template</option>{templates.map(item=><option key={item.id} value={item.id}>{item.name}{item.isDefault?' · Default':''}</option>)}</select><button type="button" disabled={!selectedId||busy} onClick={duplicate} className="min-h-11 rounded-lg border bg-white px-4 text-sm">Duplicate</button><button type="button" disabled={!selectedId||busy} onClick={remove} className="min-h-11 rounded-lg border border-red-200 bg-white px-4 text-sm text-red-700">Delete</button></section>
    <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Template details</h2><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-sm">Name<input className={control+' mt-1'} value={draft.name||''} maxLength={80} onChange={e=>{setDraft({...draft,name:e.target.value});setDirty(true);}}/></label><label className="text-sm">Class level (blank = all levels)<input className={control+' mt-1'} value={draft.level||''} maxLength={60} onChange={e=>{setDraft({...draft,level:e.target.value||null});setDirty(true);}}/></label></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3"><label className="text-sm">Accent colour<input type="color" className={control+' mt-1 p-1'} value={draft.theme?.accent||'#2f7a5f'} onChange={e=>{setDraft({...draft,theme:{...draft.theme,accent:e.target.value}});setDirty(true);}}/></label><label className="text-sm">Font size<select className={control+' mt-1'} value={draft.page?.baseFont||10} onChange={e=>{setDraft({...draft,page:{...draft.page,baseFont:Number(e.target.value)}});setDirty(true);}}>{[9,10,11].map(n=><option key={n}>{n}</option>)}</select></label><label className="text-sm">Page margin<input type="number" min="24" max="30" className={control+' mt-1'} value={draft.page?.margin||30} onChange={e=>{setDraft({...draft,page:{...draft.page,margin:Number(e.target.value)}});setDirty(true);}}/></label></div>
      {!hasAccessibleContrast('#FFFFFF',draft.theme?.accent||'#2f7a5f')&&<p role="alert" className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Warning: white text on this accent colour does not meet the 4.5:1 contrast target.</p>}
      <div className="mt-4 rounded-lg border border-slate-200 p-3"><h3 className="text-sm font-semibold">Design features</h3><div className="mt-2 grid grid-cols-2 gap-3 text-xs">
        { [['showPhoto','Student photo'],['showPhotoPlaceholder','Photo placeholder'],['showQR','Verification QR'],['showStamp','School stamp'],['showWatermark','Logo watermark'],['showPageBorder','Page border']].map(([key,label])=><label key={key} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={draft.features?.[key]===true} onChange={e=>{setDraft(current=>({...current,features:{...current.features,[key]:e.target.checked}}));setDirty(true);}}/>{label}</label>)}
      </div><button type="button" onClick={()=>{const design=getReportDesign(draft.designId);setDraft(current=>({...current,theme:{...design.theme},page:{...current.page,fontFamily:design.fontFamily,baseFont:10,margin:26}}));setDirty(true);}} className="mt-2 min-h-11 rounded-lg border px-3 text-xs font-semibold">Reset theme to design defaults</button></div>
      <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={!selectedId||busy} onClick={setDefault} className="min-h-11 rounded-lg border px-4 text-sm">Set as default for level</button><button type="button" onClick={()=>{if(!window.confirm('Restore the Classic template?'))return;setDraft(initialTemplate());setDirty(true);setErrors([]);}} className="min-h-11 rounded-lg border px-4 text-sm">Reset to Classic</button><button type="button" disabled={!classId||!year||!term} onClick={()=>setPreviewOpen(true)} className="min-h-11 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-40">Live preview</button></div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3"><label className="text-sm">Preview class<select className={control+' mt-1'} value={classId} onChange={e=>setClassId(e.target.value)}><option value="">Choose class</option>{classes.map(item=><option key={item.id} value={item.id}>{item.name} · {item.level}</option>)}</select></label><label className="text-sm">Academic year<input className={control+' mt-1'} value={year} onChange={e=>setYear(e.target.value)}/></label><label className="text-sm">Term<select className={control+' mt-1'} value={term} onChange={e=>setTerm(e.target.value)}>{['First Term','Second Term','Third Term'].map(item=><option key={item}>{item}</option>)}</select></label></div>
    </section>
    <section id="sections-and-elements" className="mt-4 rounded-xl border bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">Sections and elements</h2><p className="text-xs text-slate-500">Drag to reorder, or use Up and Down on a phone.</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={draft.sections.filter(section=>section.type!=='row').length<2} onClick={pairFirstTwo} className="min-h-11 rounded-lg border px-3 text-sm disabled:opacity-40">Pair first two as row</button><button type="button" onClick={()=>setShowAdd(true)} className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white">+ Add element</button></div></div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({active,over})=>{if(!over||active.id===over.id)return;const oldIndex=draft.sections.findIndex(item=>item.id===active.id);const newIndex=draft.sections.findIndex(item=>item.id===over.id);setDraft(current=>({...current,sections:arrayMove(current.sections,oldIndex,newIndex)}));setDirty(true);}}>
        <SortableContext items={draft.sections.map(item=>item.id)} strategy={verticalListSortingStrategy}><div className="mt-3 space-y-3">{draft.sections.map((section,index)=><SortableSection key={section.id} section={section} index={index} total={draft.sections.length} onChange={next=>updateSection(section.id,next)} onMove={moveSection} onRemove={()=>removeSection(section.id)} onUngroup={()=>ungroupSection(section.id)}/>)}</div></SortableContext>
      </DndContext>
      {errors.length>0&&<ul className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{errors.map((error,index)=><li key={index}>• {error}</li>)}</ul>}
      <div className="mt-4 flex flex-wrap justify-end gap-2"><button type="button" disabled={busy} onClick={()=>save()} className="min-h-11 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white disabled:opacity-50">{busy?'Saving…':'Save template'}</button></div>
    </section>
    {showAdd&&<div className="fixed inset-0 z-[10001] flex items-end justify-center bg-slate-950/50 p-3 sm:items-center"><div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-xl"><div className="flex items-center justify-between"><h2 className="font-bold">Add element</h2><button type="button" onClick={()=>setShowAdd(false)} className="min-h-11 min-w-11 rounded-lg border">×</button></div><div className="mt-3 grid grid-cols-2 gap-2">{unused.map(type=><button type="button" key={type} onClick={()=>addBlock(type)} className="min-h-12 rounded-lg border px-3 text-sm capitalize">{type}</button>)}{!unused.length&&<p className="col-span-2 text-sm text-slate-500">All available block types are already in this template.</p>}</div></div></div>}
    {previewDesign&&<ReportCardPdfPreview key={'sample-'+previewDesign.id} sampleData={previewSample} students={[{id:'sample-student',name:'Amina Bello'}]} className="Sample student" year="2026-2027" term="First Term" draftTemplate={previewTemplate} onClose={()=>{setPreviewDesign(null);setPreviewSample(null);setPreviewTemplate(null);}}/>}
    {previewOpen&&<ReportCardPdfPreview classId={classId} className={classes.find(item=>item.id===classId)?.name} year={year} term={term} template={selectedId||'draft'} draftTemplate={{...draft,id:selectedId||'draft'}} onClose={()=>setPreviewOpen(false)}/>}
  </div></main>;
}
