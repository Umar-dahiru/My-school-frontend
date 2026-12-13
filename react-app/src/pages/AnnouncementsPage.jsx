import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clearSession, savedUser, token, get, post, del, apiUpload, apiBlob } from '../../../js/api.js';

const AUDIENCES = [
  ['staff', 'All staff'], ['teachers', 'Teachers only'], ['admins', 'Admins only'],
  ['parents_all', 'All parents'], ['parents_level', 'Parents by level'], ['parents_class', 'Parents by class'],
];
const LEVELS = ['Nursery', 'Primary', 'JSS', 'SSS'];
const TERMS = ['First Term', 'Second Term', 'Third Term'];
const input = 'mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100';
const button = 'rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50';
const primary = button + ' bg-blue-700 text-white hover:bg-blue-800';
const secondary = button + ' border border-slate-300 bg-white text-slate-700 hover:bg-slate-50';

function Panel({ children, className = '' }) {
  return <section className={'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ' + className}>{children}</section>;
}
function Status({ value }) {
  const tone = value === 'sent' ? 'bg-emerald-50 text-emerald-700' : value === 'failed' ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600';
  return <span className={'inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ' + tone}>{value || '—'}</span>;
}

export default function AnnouncementsPage() {
  const navigate = useNavigate();
  const user = useMemo(() => savedUser(), []);
  const isAdmin = user?.role === 'admin';
  const [rows, setRows] = useState([]);
  const [classes, setClasses] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [channels, setChannels] = useState(null);
  const [preview, setPreview] = useState(null);
  const [fallback, setFallback] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [delivery, setDelivery] = useState(null);
  const [form, setForm] = useState({ title: '', body: '', audience: 'staff', level: 'Primary', classId: '', pinned: false, expiresAt: '', email: false, sms: false, smsText: '' });


  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await get('/announcements', { page, limit: 10 });
      setRows(result.data || []); setTotal(result.total || 0);
    } catch (err) { setError(err.message || 'Unable to load announcements.'); }
    finally { setLoading(false); }
  }, [page]);

  useEffect(() => {
    if (!token() || !user) { navigate('/login', { replace: true }); return; }
    let active = true;
    Promise.all([get('/classes').catch(() => ({ data: [] })), isAdmin ? get('/announcements/channels').catch(() => null) : Promise.resolve(null)]).then(([classResult, channelResult]) => {
      if (!active) return;
      setClasses(classResult.data || classResult.classes || []);
      setChannels(channelResult);
    });
    return () => { active = false; };
  }, [navigate, user, isAdmin]);

  useEffect(() => { load(); }, [load]);

  async function signOut() {
    try { await post('/auth/logout'); } catch {}
    clearSession(); navigate('/login', { replace: true });
  }

  async function updatePreview(next = form) {
    setPreview(null);
    if (!isAdmin) return;
    try {
      const result = await get('/announcements/preview', { audience: next.audience, ...(next.audience === 'parents_level' ? { level: next.level } : {}), ...(next.audience === 'parents_class' ? { classId: next.classId } : {}) });
      setPreview(result);
    } catch (err) { setError(err.message); }
  }

  async function submit(event) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const result = await post('/announcements', {
        title: form.title.trim(), body: form.body.trim(), bodyFormat: 'text',
        audience: form.audience,
        level: form.audience === 'parents_level' ? form.level : null,
        classId: form.audience === 'parents_class' ? form.classId : null,
        pinned: form.pinned, expiresAt: form.expiresAt || null,
        channels: { email: form.email, sms: form.sms },
        smsText: form.sms ? form.smsText.trim() : '',
        deferSend: attachments.length > 0,
      });
      if (attachments.length) {
        for (const file of attachments) await apiUpload('/announcements/' + result.id + '/attachments', file, { name: file.name });
        if (form.email || form.sms) await post('/announcements/' + result.id + '/send', {});
      }
      const counts = result.recipients || {};
      setNotice('Announcement posted. ' + (counts.parents != null ? counts.parents + ' parent recipients.' : counts.staff + ' staff recipients.'));
      setForm({ title: '', body: '', audience: 'staff', level: 'Primary', classId: '', pinned: false, expiresAt: '', email: false, sms: false, smsText: '' });
      setAttachments([]); setPage(1);
      if (page !== 1) setPage(1); else await load();
    } catch (err) { setError(err.message || 'Could not post announcement.'); }
    finally { setSaving(false); }
  }

  const markRead = useCallback(async (items) => {
    const ids = items.filter((item) => item.unread).map((item) => item.id);
    if (ids.length) { try { await post('/announcements/read', { ids }); } catch {} }
  }, []);

  useEffect(() => { if (rows.length) markRead(rows); }, [rows, markRead]);

  async function openDelivery(id) {
    setError('');
    try { setDelivery(await get('/announcements/' + id + '/recipients')); }
    catch (err) { setError(err.message || 'Unable to load delivery status.'); }
  }

  async function retryChannel(id, channel) {
    try {
      const result = channel === 'sms' ? await post('/announcements/' + id + '/sms', {}) : await post('/announcements/' + id + '/email', {});
      setNotice((result.queued ?? 0) + ' ' + channel + ' messages queued. Refresh delivery status shortly.');
      await openDelivery(id);
    } catch (err) { setError(err.message); }
  }

  async function sendSelected(id) {
    try { const result = await post('/announcements/' + id + '/send', {}); setNotice('Delivery queued: ' + Object.entries(result).map(([key,value]) => key + ' ' + value).join(', ')); await openDelivery(id); }
    catch (err) { setError(err.message); }
  }

  async function loadSmsFallback(id) {
    try { const result = await get('/announcements/' + id + '/sms-fallback'); setFallback({ id, ...result }); }
    catch (err) { setError(err.message); }
  }

  async function sendSmsFallback() {
    if (!fallback) return;
    if (!window.confirm('Send SMS to ' + fallback.recipients + ' parent(s)? Estimated cost: ₦' + Number(fallback.estimate || 0).toLocaleString('en-NG') + '. This may charge the TextFlow wallet.')) return;
    try { const result = await post('/announcements/' + fallback.id + '/sms-fallback', { text: fallback.text }); setNotice((result.queued || 0) + ' fallback SMS message(s) queued.'); setFallback(null); await openDelivery(fallback.id); }
    catch (err) { setError(err.message); }
  }

  async function remove(id) {
    if (!window.confirm('Delete this announcement?')) return;
    try { await del('/announcements/' + id); setNotice('Announcement deleted.'); await load(); }
    catch (err) { setError(err.message); }
  }

  if (!token() || !user) return null;
  const maxPages = Math.max(1, Math.ceil(total / 10));
  const selectedParentAudience = form.audience.startsWith('parents_');

  return <main className="min-h-screen bg-slate-50 text-slate-900">
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
        <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Nextech SMS</p><h1 className="text-lg font-bold">Announcements</h1></div>
        <div className="flex items-center gap-3"><Link to="/dashboard" className="text-sm font-semibold text-slate-600 hover:text-blue-700">Dashboard</Link><span className="hidden text-sm text-slate-500 sm:inline">{user.name}</span><button onClick={signOut} className={secondary}>Sign out</button></div>
      </div>
    </header>
    <section className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.9fr)]">
      <div className="space-y-5">
        <div><p className="text-sm font-semibold text-blue-700">School communication</p><h2 className="mt-1 text-2xl font-bold">Announcements and updates</h2><p className="mt-2 text-sm text-slate-500">Messages are scoped to your school and shown according to each user's audience permissions.</p></div>
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
        {loading ? <Panel>Loading announcements…</Panel> : rows.length ? <div className="space-y-3">
          {rows.map((item) => <Panel key={item.id}>
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold">{item.title}</h3><p className="mt-1 text-xs text-slate-500">{item.audienceLabel}{item.className ? ' · ' + item.className : item.level ? ' · ' + item.level : ''} · {item.createdByName} · {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}</p></div><div className="flex gap-2">{item.pinned && <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">Pinned</span>}{item.unread && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">Unread</span>}</div></div>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.body}</p>{!!item.attachments?.length && <div className="mt-3 flex flex-wrap gap-2">{item.attachments.map(file=><button key={file.id} type="button" onClick={async()=>{try{const blob=await apiBlob('/announcements/'+item.id+'/attachments/'+file.id);const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=file.filename;a.click();URL.revokeObjectURL(url)}catch(err){setError(err.message)}}} className={secondary}>{file.filename} · Download</button>)}</div>}
            {item.expiresAt && <p className="mt-2 text-xs text-slate-400">Expires {new Date(item.expiresAt).toLocaleDateString()}</p>}
            {isAdmin && <div className="mt-4 flex flex-wrap gap-2"><button className={secondary} onClick={() => openDelivery(item.id)}>Delivery details</button><button className={secondary} onClick={() => remove(item.id)}>Delete</button></div>}
          </Panel>)}
          <div className="flex items-center justify-between text-sm"><span className="text-slate-500">{total} announcements · Page {page} of {maxPages}</span><div className="flex gap-2"><button className={secondary} disabled={page <= 1} onClick={() => setPage((v) => v - 1)}>Previous</button><button className={secondary} disabled={page >= maxPages} onClick={() => setPage((v) => v + 1)}>Next</button></div></div>
        </div> : <Panel><p className="text-sm text-slate-500">No announcements yet.</p></Panel>}
      </div>

      {isAdmin && <div className="space-y-5">
        <Panel>
          <h3 className="text-lg font-bold">Create announcement</h3>
          <p className="mt-1 text-sm text-slate-500">Select the audience and channels, then publish the message.</p>
          <form onSubmit={submit} className="mt-5 space-y-4">
            <label className="block text-sm font-medium">Title<input className={input} maxLength={150} required value={form.title} onChange={(e) => setForm((v) => ({ ...v, title: e.target.value }))} /></label>
            <label className="block text-sm font-medium">Audience<select className={input} value={form.audience} onChange={(e) => { const next = { ...form, audience: e.target.value, sms: e.target.value.startsWith('parents_') ? form.sms : false }; setForm(next); updatePreview(next); }} >{AUDIENCES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            {form.audience === 'parents_level' && <label className="block text-sm font-medium">Education level<select className={input} value={form.level} onChange={(e) => { const next = { ...form, level: e.target.value }; setForm(next); updatePreview(next); }}>{LEVELS.map((level) => <option key={level}>{level}</option>)}</select></label>}
            {form.audience === 'parents_class' && <label className="block text-sm font-medium">Class<select className={input} required value={form.classId} onChange={(e) => { const next = { ...form, classId: e.target.value }; setForm(next); updatePreview(next); }}><option value="">Choose class</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
            {preview && <p className="rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-800">Audience preview: {preview.people} people · {preview.withEmail} email addresses{preview.withPhone != null ? ' · ' + preview.withPhone + ' mobile numbers' : ''}</p>}
            <label className="block text-sm font-medium">Message<textarea className={input + ' min-h-36'} required maxLength={5000} value={form.body} onChange={(e) => setForm((v) => ({ ...v, body: e.target.value }))} /></label>
            <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-medium">Hide after (optional)<input type="date" className={input} value={form.expiresAt} onChange={(e) => setForm((v) => ({ ...v, expiresAt: e.target.value }))} /></label><label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" checked={form.pinned} onChange={(e) => setForm((v) => ({ ...v, pinned: e.target.checked }))} /> Pin announcement</label></div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-sm font-semibold">Additional delivery channels</p>
              <button type="button" className={secondary} onClick={async()=>{setError('');try{const result=await post('/announcements/email-test',{});setNotice('Test email sent to '+result.sentTo+'.')}catch(err){setError(err.message)}}}>Send test email to my account {channels?.email?.configured ? '(provider ready)' : '(not configured)'}</button>
              <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={form.email} onChange={(e) => setForm((v) => ({ ...v, email: e.target.checked }))} /> Send by email {channels?.email?.configured ? <span className="text-emerald-700">(provider ready)</span> : <span className="text-slate-400">(not configured)</span>}</label>
              {selectedParentAudience && <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={form.sms} onChange={(e) => setForm((v) => ({ ...v, sms: e.target.checked }))} /> Send by SMS {channels?.sms?.configured ? <span className="text-emerald-700">(TextFlow ready)</span> : <span className="text-slate-400">(not configured)</span>}</label>}
              {form.sms && <label className="mt-3 block text-sm font-medium">SMS text<textarea className={input} required maxLength={480} rows={3} value={form.smsText} onChange={(e) => setForm((v) => ({ ...v, smsText: e.target.value }))} /><span className="mt-1 block text-xs text-slate-500">{form.smsText.length}/480 characters. The backend checks your SMS subscription and provider wallet.</span></label>}
            </div>
            <label className="block text-sm font-medium">Attachments (up to 3 PDFs or images, 4 MB each)
              <input className={input} type="file" multiple accept="application/pdf,image/png,image/jpeg,image/gif,image/webp" onChange={e => { const files=Array.from(e.target.files||[]); if(files.length>3){setError('Choose no more than 3 files.');return;} const invalid=files.find(file=>file.size>4*1024*1024||!['application/pdf','image/png','image/jpeg','image/gif','image/webp'].includes(file.type)); if(invalid){setError('Each attachment must be a PDF or image no larger than 4 MB.');return;} setError('');setAttachments(files); }} />
            </label>
            {!!attachments.length && <p className="text-xs text-slate-500">{attachments.map(file=>file.name).join(' · ')}. Delivery starts after upload.</p>}
            <button className={primary} disabled={saving}>{saving ? 'Publishing…' : 'Publish announcement'}</button>
          </form>
        </Panel>
      </div>}
    </section>

    {fallback && <div className="fixed inset-0 z-40 overflow-y-auto bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-label="SMS fallback preview"><section className="mx-auto mt-10 max-w-xl space-y-3 rounded-2xl bg-white p-5 shadow-xl"><div className="flex items-center justify-between"><h2 className="font-bold">SMS fallback preview</h2><button className={secondary} onClick={()=>setFallback(null)}>Close</button></div><p className="text-sm text-slate-600">Recipients without an email address or whose email delivery failed: <strong>{fallback.recipients}</strong></p><div className="grid grid-cols-2 gap-2 text-xs text-slate-500"><span>No email: {fallback.noEmail}</span><span>Failed email: {fallback.failedEmail}</span><span>No phone: {fallback.noPhone}</span><span>Already texted: {fallback.alreadyTexted}</span></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">SMS text · {fallback.pages} page(s)</p><p className="mt-2 whitespace-pre-wrap text-sm">{fallback.text}</p></div><p className="text-sm">Estimated cost: <strong>₦{Number(fallback.estimate||0).toLocaleString('en-NG')}</strong></p>{fallback.walletShort===true&&<p className="text-sm text-red-700">The provider wallet appears to be below the estimated cost.</p>}{fallback.configured&&fallback.recipients>0&&<button className={primary} onClick={sendSmsFallback}>Send fallback SMS</button>}</section></div>}
    {delivery && <div className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-8" role="dialog" aria-modal="true" aria-label="Announcement delivery details">
      <div className="my-6 w-full max-w-4xl rounded-2xl bg-white p-5 shadow-xl sm:p-7">
        <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-bold">{delivery.announcement.title}</h2><p className="mt-1 text-sm text-slate-500">{delivery.summary.parents} recipients · {delivery.kind}</p></div><button className={secondary} onClick={() => setDelivery(null)}>Close</button></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3"><Panel><p className="text-xs text-slate-500">Email sent</p><p className="text-2xl font-bold">{delivery.summary.sent}</p><p className="text-xs text-slate-500">{delivery.summary.failed} failed · {delivery.summary.pending} waiting</p></Panel><Panel><p className="text-xs text-slate-500">SMS sent</p><p className="text-2xl font-bold">{delivery.summary.sms.sent}</p><p className="text-xs text-slate-500">{delivery.summary.sms.failed} failed · {delivery.summary.sms.pending} waiting</p></Panel><Panel><p className="text-xs text-slate-500">No contact details</p><p className="text-2xl font-bold">{delivery.summary.withoutEmail + delivery.summary.withoutPhone}</p><p className="text-xs text-slate-500">Missing email and/or phone</p></Panel></div>
        <div className="mt-4 flex flex-wrap gap-2"><button className={secondary} onClick={() => sendSelected(delivery.announcement.id)}>Start selected delivery</button>{delivery.emailConfigured && <button className={secondary} onClick={() => retryChannel(delivery.announcement.id, 'email')}>Retry email</button>}{delivery.smsConfigured && delivery.kind === 'parents' && <button className={secondary} onClick={() => retryChannel(delivery.announcement.id, 'sms')}>Retry SMS</button>}<button className={secondary} onClick={() => openDelivery(delivery.announcement.id)}>Refresh status</button>{delivery.kind === 'parents' && <button className={secondary} onClick={() => loadSmsFallback(delivery.announcement.id)}>Preview SMS fallback</button>}{delivery.kind === 'parents' && <button className={secondary} onClick={async()=>{try{const r=await get('/announcements/'+delivery.announcement.id+'/sms-status');setNotice(r.batches.map(x=>x.ref+': '+x.status).join(' · ')||'No provider batches available.')}catch(err){setError(err.message)}}}>Check SMS provider status</button>}</div>
        <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr className="border-b text-xs text-slate-500"><th className="p-2">Recipient</th><th className="p-2">Email</th><th className="p-2">SMS</th></tr></thead><tbody>{delivery.parents.map((person, index) => <tr key={person.email || person.sms || index} className="border-b border-slate-100"><td className="p-2"><p className="font-medium">{person.guardianName || person.name || 'Recipient'}</p><p className="text-xs text-slate-500">{(person.students || []).join(', ')}</p></td><td className="p-2"><Status value={person.emailStatus} /></td><td className="p-2"><div className="flex items-center gap-2"><Status value={person.smsStatus} />{delivery.kind === 'parents' && person.whatsapp && <a className="text-xs font-semibold text-emerald-700 underline" href={'https://wa.me/' + person.whatsapp + '?text=' + encodeURIComponent(delivery.announcement.title + '\n\n' + delivery.announcement.body)} target="_blank" rel="noreferrer">WhatsApp</a>}</div></td></tr>)}</tbody></table></div>
      </div>
    </div>}
  </main>;
}
