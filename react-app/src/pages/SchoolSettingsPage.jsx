import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clearSession, savedUser, token, get, post, put } from '../../../js/api.js';

const LEVELS = ['Nursery', 'Primary', 'JSS', 'SSS'];
const TERMS = ['First Term', 'Second Term', 'Third Term'];
const field = 'mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100';
const btn = 'rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50';
const primary = btn + ' bg-blue-700 text-white hover:bg-blue-800';
const secondary = btn + ' border border-slate-300 bg-white text-slate-700 hover:bg-slate-50';

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, 256 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('The selected file is not a readable image.')); };
    image.src = url;
  });
}

const initial = {
  schoolName: '', shortName: '', address: '', principal: '', academicYear: '',
  currentTerm: 'First Term', admissionSectionPrefixes: {},
  requireApproval: true, attendanceEditDays: 3, promotionPassMark: 40,
  promotionMinAttendance: 0, educationSections: {},
};

export default function SchoolSettingsPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const [settings, setSettings] = useState(initial);
  const [logo, setLogo] = useState(undefined);
  const [logoPreview, setLogoPreview] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    if (user.role !== 'admin') { navigate('/dashboard', { replace: true }); return; }
    let active = true;
    Promise.all([get('/settings'), get('/public/branding', { schoolCode: user.schoolCode }).catch(() => ({}))])
      .then(([data, brand]) => {
        if (!active) return;
        setSettings({ ...initial, ...data });
        setLogoPreview(brand.logo || '');
      })
      .catch((err) => { if (active) setError(err.message || 'Unable to load school settings.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [navigate, user]);

  function update(key, value) { setSettings((current) => ({ ...current, [key]: value })); }
  function updateLevel(key, level, value) {
    setSettings((current) => ({ ...current, [key]: { ...(current[key] || {}), [level]: value } }));
  }
  async function chooseLogo(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) { setError('Choose a PNG or JPEG logo.'); return; }
    if (file.size > 5 * 1024 * 1024) { setError('Choose an image smaller than 5 MB.'); return; }
    try { const data = await resizeImage(file); setLogo(data); setLogoPreview(data); setError(''); }
    catch (err) { setError(err.message); }
  }
  async function save(event) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const payload = {
        schoolName: settings.schoolName.trim(),
        shortName: settings.shortName.trim(),
        address: settings.address.trim(),
        principal: settings.principal.trim(),
        academicYear: settings.academicYear.trim(),
        currentTerm: settings.currentTerm,
        admissionPrefix: settings.admissionPrefix || '',
        admissionSectionPrefixes: Object.fromEntries(LEVELS.map((level) => [level, settings.admissionSectionPrefixes?.[level] ?? settings.admissionPrefix ?? ''])),
        requireApproval: Boolean(settings.requireApproval),
        attendanceEditDays: Number(settings.attendanceEditDays),
        promotionPassMark: Number(settings.promotionPassMark),
        promotionMinAttendance: Number(settings.promotionMinAttendance),
        educationSections: Object.fromEntries(LEVELS.map((level) => [level, { electivesEnabled: Boolean(settings.educationSections?.[level]?.electivesEnabled) }])),
      };
      if (logo !== undefined) payload.logo = logo;
      await put('/settings', payload);
      setNotice('School settings saved successfully.');
      setLogo(undefined);
    } catch (err) { setError(err.message || 'Could not save school settings.'); }
    finally { setSaving(false); }
  }
  async function signOut() {
    try { await post('/auth/logout'); } catch {}
    clearSession(); navigate('/login', { replace: true });
  }

  if (!token() || !user || user.role !== 'admin') return null;
  return <main className="min-h-screen bg-slate-50 text-slate-900">
    <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
      <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Nextech SMS</p><h1 className="text-lg font-bold">School settings</h1></div>
      <div className="flex items-center gap-3"><Link to="/dashboard" className="text-sm font-semibold text-slate-600 hover:text-blue-700">Dashboard</Link><button onClick={signOut} className={secondary}>Sign out</button></div>
    </div></header>
    <section className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6">
      <div><h2 className="text-2xl font-bold">Configure your school</h2><p className="mt-1 text-sm text-slate-500">These settings are saved to your school's existing backend record.</p></div>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
      {loading ? <div className="rounded-2xl border bg-white p-8 text-sm text-slate-500">Loading settings…</div> : <form onSubmit={save} className="space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-bold">School profile and branding</h3>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 text-xs text-slate-400">{logoPreview ? <img src={logoPreview} alt="School logo preview" className="h-full w-full object-contain" /> : 'No logo'}</div>
            <div><label className="block text-sm font-medium">School logo<input type="file" accept="image/png,image/jpeg" onChange={chooseLogo} className="mt-2 block max-w-full text-sm" /></label><button type="button" className="mt-2 text-sm font-semibold text-red-700" onClick={() => { setLogo(''); setLogoPreview(''); }}>Remove logo</button><p className="mt-1 text-xs text-slate-500">PNG or JPEG; resized to a maximum of 256 pixels.</p></div>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Full school name<input required maxLength={150} className={field} value={settings.schoolName} onChange={(e) => update('schoolName', e.target.value)} /></label>
            <label className="text-sm font-medium">Short name<input required maxLength={40} className={field} value={settings.shortName} onChange={(e) => update('shortName', e.target.value)} /></label>
            <label className="text-sm font-medium">Principal<input className={field} value={settings.principal} onChange={(e) => update('principal', e.target.value)} /></label>
            <label className="text-sm font-medium sm:col-span-2">School address<textarea rows={2} className={field} value={settings.address} onChange={(e) => update('address', e.target.value)} /></label>
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-bold">Academic session and admission numbers</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Academic year<input required pattern="\\d{4}/\\d{4}" placeholder="2026/2027" className={field} value={settings.academicYear} onChange={(e) => update('academicYear', e.target.value)} /></label>
            <label className="text-sm font-medium">Current term<select className={field} value={settings.currentTerm} onChange={(e) => update('currentTerm', e.target.value)}>{TERMS.map((term) => <option key={term}>{term}</option>)}</select></label>
            {LEVELS.map((level) => <label key={level} className="text-sm font-medium">{level} admission prefix<input maxLength={30} className={field} value={settings.admissionSectionPrefixes?.[level] ?? settings.admissionPrefix ?? ''} onChange={(e) => updateLevel('admissionSectionPrefixes', level, e.target.value)} /><span className="mt-1 block text-xs text-slate-500">Example: {settings.admissionSectionPrefixes?.[level] ?? settings.admissionPrefix ?? ''}0001</span></label>)}
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-bold">Results, attendance and promotion policies</h3>
          <div className="mt-4 space-y-4">
            <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={Boolean(settings.requireApproval)} onChange={(e) => update('requireApproval', e.target.checked)} className="mt-1" /><span><b>Require result approval</b><span className="block text-slate-500">Submitted scores must be reviewed before appearing on report cards.</span></span></label>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="text-sm font-medium">Attendance edit window (days)<input type="number" min="0" max="60" className={field} value={settings.attendanceEditDays} onChange={(e) => update('attendanceEditDays', e.target.value)} /></label>
              <label className="text-sm font-medium">Promotion pass mark<input type="number" min="0" max="100" className={field} value={settings.promotionPassMark} onChange={(e) => update('promotionPassMark', e.target.value)} /></label>
              <label className="text-sm font-medium">Minimum attendance (%)<input type="number" min="0" max="100" className={field} value={settings.promotionMinAttendance} onChange={(e) => update('promotionMinAttendance', e.target.value)} /></label>
            </div>
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-bold">Education section policies</h3><p className="mt-1 text-sm text-slate-500">Disable electives only after removing elective subject assignments from that level.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">{LEVELS.map((level) => <label key={level} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm"><input type="checkbox" checked={Boolean(settings.educationSections?.[level]?.electivesEnabled)} onChange={(e) => updateLevel('educationSections', level, { electivesEnabled: e.target.checked })} /><span><b>{level}</b><span className="block text-slate-500">Elective courses enabled</span></span></label>)}</div>
        </section>
        <div className="flex justify-end"><button disabled={saving} className={primary}>{saving ? 'Saving settings…' : 'Save all settings'}</button></div>
      </form>}
    </section>
  </main>;
}
