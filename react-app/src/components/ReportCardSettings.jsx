import { useEffect, useState } from 'react';
import { get, put } from '../../../js/api.js';
import ToggleSwitch from './ToggleSwitch.jsx';

const SECTIONS = [
  ['header', 'School header'], ['studentInfo', 'Student information'],
  ['subjectResults', 'Subject results'], ['subjectSummary', 'Subject summary'],
  ['attendanceSummary', 'Attendance summary'], ['gradeKey', 'Key to grades'],
  ['affectiveAssessment', 'Affective assessment'], ['psychomotorAssessment', 'Psychomotor assessment'],
  ['developmentComment', 'Development comment'], ['schoolSummary', 'School summary (resumption, fees and notice)'],
  ['classTeacherComment', 'Class teacher comment'], ['headTeacherComment', 'Head Teacher comment and signature'],
  ['principalComment', 'Principal comment'], ['principalSignature', 'Principal signature'],
];
const TEMPLATES = [
  ['classic', 'Classic', 'Traditional school report with green section headings.'],
  ['modern', 'Modern', 'Bold blue headings with a clean contemporary layout.'],
  ['minimal', 'Minimal', 'Simple monochrome design with reduced decoration.'],
  ['compact', 'Compact', 'Tighter spacing for schools with more report sections.'],
  ['ledger', 'Ledger', 'Printer-friendly ruled tables with minimal colour.'],
  ['nursery', 'Nursery', 'Child-friendly development and skills-focused report.'],
];
const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const blankHeader = { title: 'Student Report Card', motto: '', phone: '', email: '', showLogo: true };
const blankPeriod = { termBegins: '', schoolCloses: '', nextTermBegins: '', notice: '' };

function linesToText(items, format) {
  return (items || []).map(format).join('\n');
}
function parseTraitLines(value) {
  return value.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const [rawId, ...rest] = line.split('|');
    const label = rest.join('|').trim() || rawId.trim();
    const id = rawId.trim().toLowerCase().normalize('NFKD').replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
    return { id, label };
  }).filter(item => item.id && item.label);
}
function parseRatingLines(value) {
  return value.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const [score, ...label] = line.split('|');
    return { score: Number(score.trim()), label: label.join('|').trim() };
  });
}
function resizePng(file) {
  return new Promise((resolve, reject) => {
    if (file.type !== 'image/png') return reject(new Error('The signature must be a PNG image.'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 400 / img.width, 150 / img.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that PNG file.')); };
    img.src = url;
  });
}

export default function ReportCardSettings({ year, term }) {
  const [data, setData] = useState(null);
  const [header, setHeader] = useState(blankHeader);
  const [period, setPeriod] = useState(blankPeriod);
  const [development, setDevelopment] = useState({});
  const [levelForms, setLevelForms] = useState({});
  const [sectionNames, setSectionNames] = useState([]);
  const [pendingSignatures, setPendingSignatures] = useState({});
  const [editingGeneral, setEditingGeneral] = useState(false);
  const [editingLevels, setEditingLevels] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let live = true;
    async function load() {
      setLoading(true); setError('');
      try {
        const base = await get('/report-settings', { year, term });
        const names = Array.isArray(base.sections) ? base.sections : Object.keys(base.fees || {});
        const devRows = await Promise.all(names.map(level => get(`/report-settings/development/${encodeURIComponent(level)}`)));
        if (!live) return;
        setData(base);
        setSectionNames(names);
        setHeader(base.header || blankHeader);
        setPeriod({
          termBegins: base.period?.termBegins || '',
          schoolCloses: base.period?.schoolCloses || '',
          nextTermBegins: base.period?.nextTermBegins || '',
          notice: base.period?.notice || '',
        });
        const devMap = Object.fromEntries(devRows.map(row => [row.level, row]));
        setDevelopment(devMap);
        setLevelForms(Object.fromEntries(names.map(level => {
          const layout = base.layouts?.[level] || {};
          const fee = base.fees?.[level] || {};
          const signature = base.levels?.[level] || {};
          const dev = devMap[level]?.settings || {};
          return [level, {
            amount: fee.amount ?? '', feeNote: fee.note || '',
            principalName: signature.principalName || '',
            template: layout.template || 'classic',
            density: layout.density || 'standard',
            columnLayout: layout.columnLayout || 'auto',
            sections: Object.fromEntries(SECTIONS.map(([key]) => [key, layout[key] !== false])),
            staffTitle: layout.staffTitle || 'Class Teacher',
            customFields: linesToText(layout.customFields, item => `${item.label} | ${item.value || ''}`),
            ratingScale: linesToText(dev.ratingScale, item => `${item.score} | ${item.label}`),
            affectiveTraits: linesToText(dev.affectiveTraits, item => `${item.id} | ${item.label}`),
            psychomotorTraits: linesToText(dev.psychomotorTraits, item => `${item.id} | ${item.label}`),
          }];
        })));
        setPendingSignatures({});
      } catch (e) { if (live) setError(e.message || 'Unable to load report-card settings.'); }
      finally { if (live) setLoading(false); }
    }
    if (year && term) load();
    return () => { live = false; };
  }, [year, term]);

  function updateLevel(level, key, value) {
    setLevelForms(old => ({ ...old, [level]: { ...old[level], [key]: value } }));
  }

  async function saveGeneral() {
    setSaving('general'); setError(''); setNotice('');
    try {
      await put('/report-settings/header', header);
      await put('/report-settings/period', { year, term, ...period });
      const refreshed = await get('/report-settings', { year, term });
      setData(refreshed);
      setHeader(refreshed.header || blankHeader);
      setPeriod({ termBegins: refreshed.period?.termBegins || '', schoolCloses: refreshed.period?.schoolCloses || '', nextTermBegins: refreshed.period?.nextTermBegins || '', notice: refreshed.period?.notice || '' });
      setEditingGeneral(false);
      setNotice(`General report-card settings saved for ${term} ${year}.`);
    } catch (e) { setError(e.message || 'Unable to save general settings.'); }
    finally { setSaving(''); }
  }

  async function saveLevel(level) {
    const form = levelForms[level];
    if (!form) return;
    setSaving(level); setError(''); setNotice('');
    let completed = 'fees';
    try {
      const amount = form.amount === '' ? null : Number(form.amount);
      if (amount !== null && (!Number.isFinite(amount) || amount < 0)) throw new Error('Enter a valid non-negative fee.');
      await put('/report-settings/period', {
        year, term, ...period,
        fees: { [level]: { amount, note: form.feeNote || '' } },
      });
      completed = 'principal signature';
      const signatureBody = { principalName: form.principalName };
      if (Object.prototype.hasOwnProperty.call(pendingSignatures, level)) signatureBody.signature = pendingSignatures[level];
      await put(`/report-settings/signature/${level}`, signatureBody);
      completed = 'report-card layout';
      const customFields = form.customFields.split(/\r?\n/).map((line, index) => {
        const [label, ...value] = line.split('|');
        return { id: `${level.toLowerCase()}-${index + 1}`, label: label.trim(), value: value.join('|').trim(), visible: true };
      }).filter(item => item.label);
      if (customFields.length > 8) throw new Error('A maximum of eight additional fields is allowed.');
      await put(`/report-settings/layout/${level}`, { ...form.sections, template: form.template || 'classic', density: form.density || 'standard', columnLayout: form.columnLayout || 'auto', staffTitle: form.staffTitle, customFields });
      completed = 'development assessment configuration';
      const settings = {
        ratingScale: parseRatingLines(form.ratingScale),
        affectiveTraits: parseTraitLines(form.affectiveTraits),
        psychomotorTraits: parseTraitLines(form.psychomotorTraits),
      };
      if (settings.ratingScale.length < 2) throw new Error('Add at least two rating-scale rows.');
      if (settings.ratingScale.some(row => !Number.isInteger(row.score) || row.score < 1 || row.score > 10 || !row.label)) throw new Error('Rating scores must be whole numbers from 1 to 10, each with a label.');
      if (new Set(settings.ratingScale.map(row => row.score)).size !== settings.ratingScale.length) throw new Error('Rating scores must be unique.');
      await put(`/report-settings/development/${level}`, settings);
      setPendingSignatures(old => { const next = { ...old }; delete next[level]; return next; });
      const [refreshed, devRefreshed] = await Promise.all([get('/report-settings', { year, term }), get(`/report-settings/development/${encodeURIComponent(level)}`)]);
      setData(refreshed);
      setDevelopment(old => ({ ...old, [level]: devRefreshed }));
      setEditingLevels(old => ({ ...old, [level]: false }));
      setNotice(`${level} report-card settings saved.`);
    } catch (e) {
      setError(`${level}: fees may already have been saved; ${completed} could not be completed. ${e.message || 'Please retry.'}`);
    } finally { setSaving(''); }
  }

  function cancelGeneral() {
    setHeader(data?.header || blankHeader);
    setPeriod({ termBegins: data?.period?.termBegins || '', schoolCloses: data?.period?.schoolCloses || '', nextTermBegins: data?.period?.nextTermBegins || '', notice: data?.period?.notice || '' });
    setEditingGeneral(false);
  }

  function cancelLevel(level) {
    const layout = data?.layouts?.[level] || {};
    const fee = data?.fees?.[level] || {};
    const signature = data?.levels?.[level] || {};
    const dev = development?.[level]?.settings || {};
    setLevelForms(old => ({ ...old, [level]: {
      amount: fee.amount ?? '', feeNote: fee.note || '', principalName: signature.principalName || '',
      template: layout.template || 'classic',
      density: layout.density || 'standard',
      columnLayout: layout.columnLayout || 'auto',
      sections: Object.fromEntries(SECTIONS.map(([key]) => [key, layout[key] !== false])),
      staffTitle: layout.staffTitle || 'Class Teacher',
      customFields: linesToText(layout.customFields, item => `${item.label} | ${item.value || ''}`),
      ratingScale: linesToText(dev.ratingScale, item => `${item.score} | ${item.label}`),
      affectiveTraits: linesToText(dev.affectiveTraits, item => `${item.id} | ${item.label}`),
      psychomotorTraits: linesToText(dev.psychomotorTraits, item => `${item.id} | ${item.label}`),
    } }));
    setPendingSignatures(old => { const next = { ...old }; delete next[level]; return next; });
    setEditingLevels(old => ({ ...old, [level]: false }));
  }

  if (loading) return <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">Loading full report-card settings…</section>;
  if (!data) return <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-red-700">{error || 'Report-card settings are unavailable.'}</section>;

  return <section id="report-card-settings" className="scroll-mt-20 mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <details open>
      <summary className="cursor-pointer font-bold">Report-card settings <span className="ml-2 text-xs font-normal text-slate-500">Header, term details, fees, signatures, layouts and development traits</span></summary>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <div className="mt-5 border-b border-slate-200 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Report-card header and term details</h3>{!editingGeneral && <button type="button" onClick={() => setEditingGeneral(true)} className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700">Edit category</button>}</div>
        <fieldset disabled={!editingGeneral} className="mt-3 space-y-4 disabled:opacity-90">
        <p className="mt-1 text-xs text-slate-500">The school name, address and logo are managed in School Settings.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ['title','Report title'],['motto','School motto'],['phone','Phone'],['email','Email'],
          ].map(([key,label]) => <label key={key} className="text-sm">{label}<input className={inputClass} value={header[key] || ''} onChange={e => setHeader(old => ({ ...old, [key]: e.target.value }))} /></label>)}
          <ToggleSwitch checked={!!header.showLogo} onChange={value => setHeader(old => ({ ...old, showLogo: value }))} label="Show school logo" />
        </div>
      </fieldset>
      <fieldset disabled={!editingGeneral} className="space-y-3 disabled:opacity-90">
      <div className="border-b border-slate-200 py-5">
        <h3 className="font-semibold">Term dates and parent notice · {term} {year}</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            ['termBegins','First day of term'],['schoolCloses','Closing date'],['nextTermBegins','Next term begins'],
          ].map(([key,label]) => <label key={key} className="text-sm">{label}<input type="date" className={inputClass} value={period[key] || ''} onChange={e => setPeriod(old => ({ ...old, [key]: e.target.value }))}/></label>)}
        </div>
        <label className="mt-3 block text-sm">Notice to parents<textarea className={inputClass} rows="3" maxLength="600" value={period.notice || ''} onChange={e => setPeriod(old => ({ ...old, notice: e.target.value }))}/></label>
      </div>
      </fieldset>
      {editingGeneral && <div className="mt-3 flex justify-end gap-2"><button type="button" onClick={cancelGeneral} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">Cancel</button><button type="button" disabled={!!saving} onClick={saveGeneral} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving === 'general' ? 'Saving…' : 'Save category'}</button></div>}
      </div>
      <div className="pt-5">
        <h3 className="font-semibold">Settings by school section</h3>
        <p className="mt-1 text-xs text-slate-500">Each configured section has its own fees, principal signature, report layout and development assessment criteria.</p>
        <div className="mt-4 space-y-3">
          {sectionNames.map(level => {
            const form = levelForms[level] || {};
            const signature = pendingSignatures[level] !== undefined ? pendingSignatures[level] : data.levels?.[level]?.signature;
            return <details key={level} className="rounded-xl border border-slate-200 p-4">
              <summary className="cursor-pointer font-semibold">{level}</summary>
              <div className="mt-3 flex justify-end">{!editingLevels[level] && <button type="button" onClick={() => setEditingLevels(old => ({ ...old, [level]: true }))} className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700">Edit {level} settings</button>}</div>
              <fieldset disabled={!editingLevels[level]} className="mt-4 space-y-3 disabled:opacity-90">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm">Next Term School Fees (NGN)<input type="number" min="0" step="0.01" className={inputClass} value={form.amount ?? ''} onChange={e => updateLevel(level,'amount',e.target.value)}/></label>
                <label className="text-sm">Fee note<input className={inputClass} value={form.feeNote || ''} onChange={e => updateLevel(level,'feeNote',e.target.value)}/></label>
                <p className="text-xs text-slate-500 sm:col-span-2">Saved separately for this school section and report term. It appears on the printed card when the School Summary section is enabled.</p>
                <label className="text-sm">Principal name<input className={inputClass} value={form.principalName || ''} onChange={e => updateLevel(level,'principalName',e.target.value)}/></label>
                <div className="text-sm"><span>Principal signature (PNG)</span><div className="mt-1 flex flex-wrap items-center gap-3">{signature ? <img src={signature} alt={`${level} principal signature`} className="max-h-16 max-w-40 border border-slate-200 object-contain p-1"/> : <span className="text-xs text-slate-500">No signature saved</span>}<label className="cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Choose PNG<input className="hidden" type="file" accept="image/png" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; try { const signatureData = await resizePng(file); setPendingSignatures(old => ({ ...old, [level]: signatureData })); } catch (err) { setError(err.message); } e.target.value = ''; }}/></label>{signature && <button type="button" className="text-xs font-semibold text-red-700" onClick={() => setPendingSignatures(old => ({ ...old, [level]: '' }))}>Remove</button>}</div></div>
              </div>
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <h4 className="text-sm font-semibold">Report sheet template</h4>
                <p className="mt-1 text-xs text-slate-500">Choose the appearance that best fits this school section. The selection applies to every report card in this section.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {TEMPLATES.map(([value, title, description]) => <label key={value} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${(form.template || 'classic') === value ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-white'}`}>
                    <input type="radio" name={`report-template-${level}`} value={value} checked={(form.template || 'classic') === value} onChange={() => updateLevel(level, 'template', value)} className="mt-1"/>
                    <span><strong className="block text-sm">{title}</strong><span className="mt-1 block text-xs text-slate-500">{description}</span></span>
                  </label>)}
                </div>
              </div>
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <h4 className="text-sm font-semibold">Print layout controls</h4>
                <p className="mt-1 text-xs text-slate-500">Choose how report sections use the A4 page. Fit one page scales the complete card down only when necessary; it does not remove information.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {[["standard","Standard","Normal text and spacing."],["compact","Compact","Reduced spacing for fuller report cards."],["fit-one-page","Fit one page","Automatically scale content to one A4 page."]].map(([value,title,description]) => <label key={value} className={`flex cursor-pointer gap-2 rounded-lg border p-3 ${(form.density || 'standard') === value ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-white'}`}>
                    <input type="radio" name={`report-density-${level}`} checked={(form.density || 'standard') === value} onChange={() => updateLevel(level,'density',value)} className="mt-1"/>
                    <span><strong className="block text-xs">{title}</strong><span className="mt-1 block text-xs text-slate-500">{description}</span></span>
                  </label>)}
                </div>
                <label className="mt-3 block text-sm">Section columns<select className={inputClass} value={form.columnLayout || 'auto'} onChange={e => updateLevel(level,'columnLayout',e.target.value)}>
                  <option value="auto">Automatic columns</option><option value="single">Single column</option><option value="two-column">Two columns where possible</option>
                </select></label>
              </div>
              <h4 className="mt-5 text-sm font-semibold">Report-card section visibility</h4>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">{SECTIONS.map(([key,label]) => <ToggleSwitch key={key} checked={form.sections?.[key] !== false} onChange={value => updateLevel(level,'sections',{ ...form.sections, [key]: value })} label={label} />)}</div>
              <label className="mt-4 block text-sm">Staff designation<select className={inputClass} value={form.staffTitle || 'Class Teacher'} onChange={e => updateLevel(level,'staffTitle',e.target.value)}>{['Class Teacher','Form Master','Form Mistress','Head Teacher'].map(value => <option key={value}>{value}</option>)}</select></label>
              <label className="mt-3 block text-sm">Additional report-card fields <span className="text-xs text-slate-500">(one per line: Label | Value; maximum 8)</span><textarea className={inputClass} rows="4" value={form.customFields || ''} onChange={e => updateLevel(level,'customFields',e.target.value)} placeholder={'Tuition | ₦20,000\nPTA levy | ₦2,000'}/></label>
              <h4 className="mt-5 text-sm font-semibold">Development assessment configuration</h4>
              <p className="mt-1 text-xs text-slate-500">Use one entry per line. Rating format: score | label. Trait format: id | label.</p>
              <label className="mt-3 block text-sm">Rating scale<textarea className={inputClass} rows="4" value={form.ratingScale || ''} onChange={e => updateLevel(level,'ratingScale',e.target.value)} placeholder={'5 | Excellent\n4 | Very Good\n3 | Good\n2 | Fair\n1 | Needs Improvement'}/></label>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-sm">Affective / behavioural traits<textarea className={inputClass} rows="5" value={form.affectiveTraits || ''} onChange={e => updateLevel(level,'affectiveTraits',e.target.value)} placeholder={'punctuality | Punctuality\ncooperation | Cooperation'}/></label>
                <label className="text-sm">Psychomotor / practical traits<textarea className={inputClass} rows="5" value={form.psychomotorTraits || ''} onChange={e => updateLevel(level,'psychomotorTraits',e.target.value)} placeholder={'handwriting | Handwriting\ncraft | Craft skills'}/></label>
              </div>
              </fieldset>
              {editingLevels[level] && <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => cancelLevel(level)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">Cancel</button><button type="button" disabled={!!saving} onClick={() => saveLevel(level)} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving === level ? 'Saving…' : `Save ${level} settings`}</button></div>}
            </details>;
          })}
        </div>
      </div>
      <div className="mt-5 border-t border-slate-200 pt-5">
        <h3 className="font-semibold">Grading keys · read-only</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">{sectionNames.map(level => <div key={level} className="rounded-lg border border-slate-200 p-3"><h4 className="text-sm font-semibold">{level}</h4><div className="mt-2 space-y-1">{(data.gradeKeys?.[level] || []).map((row,index) => <p key={index} className="text-xs text-slate-600">{row.range} · {row.grade} · {row.remark}</p>)}</div></div>)}</div>
      </div>
    </details>
  </section>;
}
