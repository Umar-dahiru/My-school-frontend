import { isSchoolAdmin } from '../roles.js';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { savedUser, token, get, put } from '../../../js/api.js';
import ToggleSwitch from '../components/ToggleSwitch.jsx';
import FixedReportCardSettings from '../components/FixedReportCardSettings.jsx';
import ReportCardSettings from '../components/ReportCardSettings.jsx';
import GradingSettingsPanel from '../components/GradingSettingsPanel.jsx';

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
  currentTerm: 'First Term',
  requireApproval: true, attendanceEditDays: 3, promotionPassMark: 40,
  promotionMinAttendance: 0, allowParentProfilePhotos: false,
};

export default function SchoolSettingsPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const [settings, setSettings] = useState(initial);
  const [originalSettings, setOriginalSettings] = useState(initial);
  const [editingCategory, setEditingCategory] = useState('');
  const [originalLogoPreview, setOriginalLogoPreview] = useState('');
  const [logo, setLogo] = useState(undefined);
  const [logoPreview, setLogoPreview] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    if (!isSchoolAdmin(user)) { navigate('/dashboard', { replace: true }); return; }
    let active = true;
    Promise.all([get('/settings'), get('/public/branding', { schoolCode: user.schoolCode }).catch(() => ({}))])
      .then(([data, brand]) => {
        if (!active) return;
        const loaded = { ...initial, ...data };
        setSettings(loaded);
        setOriginalSettings(loaded);
        setLogoPreview(brand.logo || '');
        setOriginalLogoPreview(brand.logo || '');
      })
      .catch((err) => { if (active) setError(err.message || 'Unable to load school settings.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [navigate, user]);

  function update(key, value) { setSettings((current) => ({ ...current, [key]: value })); }
  async function chooseLogo(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) { setError('Choose a PNG or JPEG logo.'); return; }
    if (file.size > 5 * 1024 * 1024) { setError('Choose an image smaller than 5 MB.'); return; }
    try { const data = await resizeImage(file); setLogo(data); setLogoPreview(data); setError(''); }
    catch (err) { setError(err.message); }
  }
  function cancelCategory() {
    setSettings(originalSettings);
    setLogo(undefined);
    setLogoPreview(originalLogoPreview);
    setEditingCategory('');
    setError('');
  }
  async function save(category) {
    setSaving(true); setError(''); setNotice('');
    try {
      const payload = {
        schoolName: settings.schoolName.trim(),
        shortName: settings.shortName.trim(),
        address: settings.address.trim(),
        principal: settings.principal.trim(),
        academicYear: settings.academicYear.trim(),
        currentTerm: settings.currentTerm,
        requireApproval: Boolean(settings.requireApproval),
        attendanceEditDays: Number(settings.attendanceEditDays),
        promotionPassMark: Number(settings.promotionPassMark),
        promotionMinAttendance: Number(settings.promotionMinAttendance),
        allowParentProfilePhotos: Boolean(settings.allowParentProfilePhotos),
      };
      if (logo !== undefined) payload.logo = logo;
      await put('/settings', payload);
      setOriginalSettings({ ...settings });
      if (logo !== undefined) setOriginalLogoPreview(logo || '');
      setNotice('School settings saved successfully.');
      setLogo(undefined);
      setEditingCategory('');
    } catch (err) { setError(err.message || 'Could not save school settings.'); }
    finally { setSaving(false); }
  }
  if (!token() || !user || !isSchoolAdmin(user)) return null;
  return <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
    <section className="space-y-5">
      <div><p className="text-sm font-bold uppercase tracking-wide text-blue-700">Workspace configuration</p><h1 className="mt-1 text-3xl font-extrabold">School / Grading Settings</h1><p className="mt-2 text-sm text-slate-500">School profile, academic policies, report-card layout and grading rules. Edit each category before changing its values.</p></div>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
      {loading ? <div className="rounded-2xl border bg-white p-8 text-sm text-slate-500">Loading settings…</div> : <div className="space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-bold">School profile and branding</h3>
          <fieldset disabled={editingCategory !== 'profile'}>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 text-xs text-slate-400">{logoPreview ? <img src={logoPreview} alt="School logo preview" className="h-full w-full object-contain" /> : 'No logo'}</div>
            <div><label className="block text-sm font-medium">School logo<input type="file" accept="image/png,image/jpeg" onChange={chooseLogo} className="mt-2 block max-w-full text-sm" /></label><button type="button" className="mt-2 text-sm font-semibold text-red-700" onClick={() => { setLogo(''); setLogoPreview(''); }}>Remove logo</button><p className="mt-1 text-xs text-slate-500">PNG or JPEG; resized to a maximum of 256 pixels.</p></div>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Full school name<input required maxLength={150} className={field} value={settings.schoolName} onChange={(e) => update('schoolName', e.target.value)} /><span className="mt-1 block text-xs text-slate-500">Defaults to the official school name saved during registration.</span></label>
            <label className="text-sm font-medium">Short name<input required maxLength={40} className={field} value={settings.shortName} onChange={(e) => update('shortName', e.target.value)} /></label>
            <label className="text-sm font-medium">Principal<input className={field} value={settings.principal} onChange={(e) => update('principal', e.target.value)} /></label>
            <label className="text-sm font-medium sm:col-span-2">School address<textarea rows={2} className={field} value={settings.address} onChange={(e) => update('address', e.target.value)} /></label>
          </div>
          </fieldset>
          <div className="mt-4 flex justify-end gap-2">{editingCategory === 'profile' ? <><button type="button" onClick={cancelCategory} className={secondary}>Cancel</button><button type="button" disabled={saving} onClick={() => save('profile')} className={primary}>{saving ? 'Saving…' : 'Save school profile'}</button></> : <button type="button" onClick={() => setEditingCategory('profile')} className={secondary}>Edit school profile</button>}</div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-bold">Academic session</h3>
          <fieldset disabled={editingCategory !== 'academic'}>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Academic year<input required pattern="\d{4}/\d{4}" placeholder="2026/2027" className={field} value={settings.academicYear} onChange={(e) => update('academicYear', e.target.value)} /></label>
            <label className="text-sm font-medium">Current term<select className={field} value={settings.currentTerm} onChange={(e) => update('currentTerm', e.target.value)}>{TERMS.map((term) => <option key={term}>{term}</option>)}</select></label>
          </div>
          </fieldset>
          <div className="mt-4 flex justify-end gap-2">{editingCategory === 'academic' ? <><button type="button" onClick={cancelCategory} className={secondary}>Cancel</button><button type="button" disabled={saving} onClick={() => save('academic')} className={primary}>{saving ? 'Saving…' : 'Save academic session'}</button></> : <button type="button" onClick={() => setEditingCategory('academic')} className={secondary}>Edit academic session</button>}</div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-bold">Results, attendance and promotion policies</h3>
          <fieldset disabled={editingCategory !== 'policies'}>
          <div className="mt-4 space-y-4">
            <ToggleSwitch checked={Boolean(settings.requireApproval)} onChange={value => update('requireApproval', value)} label="Require result approval" description="Submitted scores must be reviewed before appearing on report cards." />
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="text-sm font-medium">Attendance edit window (days)<input type="number" min="0" max="60" className={field} value={settings.attendanceEditDays} onChange={(e) => update('attendanceEditDays', e.target.value)} /></label>
              <label className="text-sm font-medium">Promotion pass mark<input type="number" min="0" max="100" className={field} value={settings.promotionPassMark} onChange={(e) => update('promotionPassMark', e.target.value)} /></label>
              <label className="text-sm font-medium">Minimum attendance (%)<input type="number" min="0" max="100" className={field} value={settings.promotionMinAttendance} onChange={(e) => update('promotionMinAttendance', e.target.value)} /></label>
            </div>
          </div>
          </fieldset>
          <div className="mt-4 flex justify-end gap-2">{editingCategory === 'policies' ? <><button type="button" onClick={cancelCategory} className={secondary}>Cancel</button><button type="button" disabled={saving} onClick={() => save('policies')} className={primary}>{saving ? 'Saving…' : 'Save policies'}</button></> : <button type="button" onClick={() => setEditingCategory('policies')} className={secondary}>Edit policies</button>}</div>
        </section>
        <FixedReportCardSettings />
        <ReportCardSettings year={originalSettings.academicYear} term={originalSettings.currentTerm}/>
        <GradingSettingsPanel/>
        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div><h3 className="font-bold text-slate-900">Parent profile pictures</h3><p className="mt-1 text-sm text-slate-500">Allow parents with an approved school link to upload and manage their own profile picture.</p></div>
            <ToggleSwitch checked={Boolean(settings.allowParentProfilePhotos)} onChange={value => update('allowParentProfilePhotos', value)} label="Allow parents to upload profile pictures" description="When off, parents cannot upload new pictures. Existing pictures remain visible to school staff." disabled={saving}/>
          </div>
          <div className="mt-4 flex justify-end"><button type="button" onClick={() => save('parents')} disabled={saving || settings.allowParentProfilePhotos === originalSettings.allowParentProfilePhotos} className={primary}>{saving ? 'Saving…' : 'Save parent photo setting'}</button></div>
        </section>
        <section className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
          <h3 className="font-bold text-blue-900">Manage education sections</h3>
          <p className="mt-1 text-sm text-blue-800">Create and configure your school's own education sections, elective policies and section order from Class management.</p>
          <Link to="/classes" className="mt-3 inline-flex rounded-lg bg-blue-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-900">Open classes & sections</Link>
        </section>
      </div>}
    </section>
  </main>;
}
