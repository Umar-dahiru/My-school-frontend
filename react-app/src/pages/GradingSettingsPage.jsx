import { isSchoolAdmin } from '../roles.js';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { get, put, savedUser, token } from '../../../js/api.js';
import { REPORT_DESIGNS } from '../report-designs/registry.js';
import { REPORT_ACCENTS, REPORT_SHOW_GROUPS, defaultReportCardSettings, buildReportTemplate, toggleSupportHint, levelKey } from '../utils/fixedReportCardSettings.js';
import ReportCardPdfPreview from '../components/ReportCardPdfPreview.jsx';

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
  const [cardSettings, setCardSettings] = useState(null);
  const [cardSaving, setCardSaving] = useState(false);
  const [cardNotice, setCardNotice] = useState('');
  const [cardError, setCardError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [cardLevel, setCardLevel] = useState('');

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

  async function saveReportCardSettings() {
    if (!cardSettings) return;
    setCardSaving(true); setCardError(''); setCardNotice('');
    try {
      const saved = await put('/report-settings', cardSettings);
      setCardSettings(saved);
      setCardNotice('Fixed report-card settings saved.');
    } catch (e) { setCardError(e.message || 'Unable to save report-card settings.'); }
    finally { setCardSaving(false); }
  }

  function updateCardShow(key, value) {
    setCardSettings(current => ({ ...current, show: { ...current.show, [key]: value } }));
  }

  const currentDesign = cardSettings ? REPORT_DESIGNS.find(item => item.id === cardSettings.designByLevel?.[levelKey(cardLevel)]) || REPORT_DESIGNS[0] : null;
  const draftTemplate = cardSettings && cardLevel ? buildReportTemplate(cardSettings, cardLevel) : null;
  const sampleReport = cardLevel ? {
    student:{id:'preview-student',name:'Amina Yusuf',admissionNo:'NEX/2026/014',gender:'Female',className:'Primary 4 Gold',level:cardLevel,photoUrl:null},
    classPosition:3,promotion:'Promoted',classSize:28,
    subjects:[
      {no:1,subject:'Mathematics',ca1:16,ca2:17,ca3:18,exam:42,total:93,grade:'A',remark:'Excellent'},
      {no:2,subject:'English Language',ca1:15,ca2:16,ca3:17,exam:40,total:88,grade:'A',remark:'Excellent'},
      {no:3,subject:'Basic Science',ca1:14,ca2:15,ca3:16,exam:38,total:83,grade:'A',remark:'Very Good'},
      {no:4,subject:'Social Studies',ca1:13,ca2:14,ca3:16,exam:37,total:80,grade:'A',remark:'Very Good'},
    ],
    learningAreas:cardLevel.toLowerCase().includes('nursery')?[{learningArea:'Language and Communication',grade:'A',remark:'Very Good'},{learningArea:'Creative Expression',grade:'B',remark:'Good'}]:[],
    summary:{subjectsOffered:4,subjectsWithResults:4,passed:4,failed:0,overallTotal:344,average:86,grade:'A',position:3},
    attendance:{opened:60,present:58,late:1,absent:1,percent:96.7,status:'Satisfactory'},
    gradeKey:[{range:'80–100',grade:'A',label:'Excellent'},{range:'70–79',grade:'B',label:'Very Good'},{range:'60–69',grade:'C',label:'Good'}],
    development:{ratings:{affective:{punctuality:5,cooperation:4},psychomotor:{handwriting:5}},settings:{affectiveTraits:[{id:'punctuality',label:'Punctuality'},{id:'cooperation',label:'Cooperation'}],psychomotorTraits:[{id:'handwriting',label:'Handwriting'}],ratingScale:[{score:5,label:'Excellent'},{score:4,label:'Very Good'}]}},
    teacherComment:'Amina is hardworking and participates actively in class.',
    headTeacherComment:'Keep up the excellent work.',
    principalComment:'A pleasure to teach.',
    signatures:{teacherName:'Class Teacher',principalName:'Principal'},
    term:'First Term',session:'2026/2027',dateIssued:'18/12/2026',
    school:{name:'Nextech Demonstration School',address:'Jos, Plateau State',motto:'Learning for a brighter future'},
    reportSettings:{header:{showLogo:false}},
  } : null;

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
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-sm font-bold uppercase tracking-wide text-emerald-700">Report card settings</p><h2 className="mt-1 text-xl font-extrabold">Fixed report-card design</h2><p className="mt-1 text-sm text-slate-600">Choose an approved design for each school level, then control which supported items appear. The PDF layout remains fixed.</p></div>
        <button type="button" onClick={()=>setPreviewOpen(true)} disabled={!draftTemplate} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-50">Preview PDF</button>
      </div>
      {cardError && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{cardError}</p>}
      {cardNotice && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{cardNotice}</p>}
      {cardSettings && <div className="mt-5 space-y-5">
        <label className="block text-sm font-semibold text-slate-700">Preview and edit level
          <select className={field} value={cardLevel} onChange={e=>setCardLevel(e.target.value)}>{(data ? Object.keys(data.levels||{}) : []).map(name=><option key={name} value={name}>{name}</option>)}</select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {REPORT_DESIGNS.filter(design=>cardLevel && design.levels.some(level=>levelKey(level)===levelKey(cardLevel))).map(design=><label key={design.id} className={'block cursor-pointer rounded-xl border p-3 '+(cardSettings.designByLevel?.[levelKey(cardLevel)]===design.id?'border-blue-600 bg-blue-50':'border-slate-200')}>
            <input type="radio" name="report-design" className="mr-2" checked={cardSettings.designByLevel?.[levelKey(cardLevel)]===design.id} onChange={()=>setCardSettings(current=>({...current,designByLevel:{...current.designByLevel,[levelKey(cardLevel)]:design.id}}))}/>
            <span className="font-bold">{design.name}</span><p className="mt-1 text-xs text-slate-500">{design.description}</p>
          </label>)}
        </div>
        {currentDesign && <div>
          <h3 className="font-bold">Show on report card</h3>
          <p className="mt-1 text-xs text-slate-500">Unsupported items are disabled for the selected design.</p>
          <div className="mt-3 space-y-4">{REPORT_SHOW_GROUPS.map(group=><fieldset key={group.title}><legend className="mb-2 text-sm font-bold text-slate-700">{group.title}</legend><div className="grid gap-2 sm:grid-cols-2">{group.items.map(([key,label])=>{const supported=(currentDesign.supports||[]).includes(key);return <label key={key} className={'flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm '+(supported?'border-slate-200':'border-slate-100 bg-slate-50 text-slate-400')}><input type="checkbox" checked={cardSettings.show?.[key]===true} disabled={!supported} onChange={e=>updateCardShow(key,e.target.checked)}/><span className="flex-1">{label}{!supported&&<span className="block text-xs">{toggleSupportHint(currentDesign,key)}</span>}</span></label>})}</div></fieldset>)}</div>
        </div>}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="font-bold">Appearance</h3>
          <p className="mt-1 text-sm text-slate-500">Accent colour and text size apply to all report-card levels.</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">{REPORT_ACCENTS.map(color=><button key={color} type="button" aria-label={'Use accent '+color} title={color} onClick={()=>setCardSettings(current=>({...current,look:{...current.look,accent:color}}))} className={'h-9 w-9 rounded-full border-2 '+(cardSettings.look?.accent===color?'border-slate-900 ring-2 ring-blue-200':'border-white')} style={{backgroundColor:color}}/>)}
            <label className="text-sm font-medium">Custom <input type="color" value={cardSettings.look?.accent||'#2f7a5f'} onChange={e=>setCardSettings(current=>({...current,look:{...current.look,accent:e.target.value}}))} className="ml-2 h-9 w-12 align-middle"/></label>
          </div>
          <div className="mt-3 max-w-xs"><label className="block text-sm font-medium">Text size<select className={field} value={cardSettings.look?.textSize||'normal'} onChange={e=>setCardSettings(current=>({...current,look:{...current.look,textSize:e.target.value}}))}><option value="small">Small</option><option value="normal">Normal</option><option value="large">Large</option></select></label></div>
          <label className="mt-3 block text-sm font-medium">Footer note (optional)<input className={field} maxLength="80" value={cardSettings.footerText||''} onChange={e=>setCardSettings(current=>({...current,footerText:e.target.value}))} placeholder="e.g. Keep learning and keep growing"/></label>
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={()=>setCardSettings(defaultReportCardSettings(Object.keys(data?.levels||{})))} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold">Reset defaults</button><button type="button" disabled={cardSaving} onClick={saveReportCardSettings} className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{cardSaving?'Saving…':'Save report-card settings'}</button></div>
      </div>}
    </section>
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
