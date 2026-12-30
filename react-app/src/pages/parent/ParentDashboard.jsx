import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { linkedSchools, notificationTone, parentNotifications, parentProfile } from '../../data/parentMockData.js';
import { ParentModal, ParentPageHeading, ParentPrimaryButton, ParentSecondaryButton } from '../../components/parent/ParentUi.jsx';
import { parentApi } from '../../services/parentApi.js';
import ProfilePhotoManager from '../../components/ProfilePhotoManager.jsx';
import { makePassportJpeg } from '../../components/StudentPhotoManager.jsx';

function formatDate(value) { return new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(value)); }

export default function ParentDashboard() {
  const navigate = useNavigate();
  const [selectedSchool, setSelectedSchool] = useState('all');
  const [showSchoolModal, setShowSchoolModal] = useState(false);
  const [showChildren, setShowChildren] = useState(false);
  const [parentSchools, setParentSchools] = useState([]);
  const [photoSchoolId, setPhotoSchoolId] = useState('');
  const [children, setChildren] = useState([]);
  const [childPhotoData, setChildPhotoData] = useState({});
  const [childPhotoBusy, setChildPhotoBusy] = useState('');
  const [childPhotoError, setChildPhotoError] = useState('');
  useEffect(() => {
    let active = true;
    parentApi.getSchoolLinks().then(async result => {
      if (!active) return;
      const approved = (result.data || []).filter(item => item.status === 'approved');
      setParentSchools(approved);
      if (approved[0]) setPhotoSchoolId(approved[0].schoolId);
      const linkedChildren = (await Promise.all(approved.map(async item => {
        const result = await parentApi.getChildren(item.schoolId).catch(() => ({ data: [] }));
        return (result.data || []).map(child => ({ ...child, schoolId: item.schoolId, schoolName: item.schoolName }));
      }))).flat();
      if (!active) return;
      setChildren(linkedChildren);
      const photos = await Promise.all(linkedChildren.filter(child => child.hasPhoto).map(async child => {
        try { const result = await parentApi.getStudentPhoto(child.schoolId, child.id); return [child.id, result.dataUrl]; }
        catch { return [child.id, '']; }
      }));
      if (active) setChildPhotoData(Object.fromEntries(photos));
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  const photoSchool = parentSchools.find(item => item.schoolId === photoSchoolId);
  const school = linkedSchools.find((item) => item.id === selectedSchool);
  const notifications = useMemo(() => parentNotifications.filter((item) => selectedSchool === 'all' || item.schoolId === selectedSchool).sort((a,b) => new Date(b.date) - new Date(a.date)), [selectedSchool]);
  const unreadCount = notifications.filter((item) => item.unread).length;
  function openChat() {
    if (parentSchools.length === 1) {
      navigate('/parent/chat', { state: { schoolId: parentSchools[0].schoolId } });
      return;
    }
    setShowSchoolModal(true);
  }
  function selectSchoolForChat(id) { setShowSchoolModal(false); navigate('/parent/chat', { state: { schoolId: id } }); }
  async function addChildPhoto(child, file) {
    if (!file) return;
    setChildPhotoBusy(child.id); setChildPhotoError('');
    try {
      const dataUrl = await makePassportJpeg(file);
      const result = await parentApi.uploadStudentPhoto(child.schoolId, child.id, dataUrl);
      setChildPhotoData(current => ({ ...current, [child.id]: result.dataUrl || dataUrl }));
      setChildren(current => current.map(item => item.id === child.id ? { ...item, hasPhoto: true } : item));
    } catch (error) {
      setChildPhotoError(error.message || 'Could not add this photo.');
    } finally { setChildPhotoBusy(''); }
  }
  return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><ParentPageHeading eyebrow="Your family, connected" title={'Welcome, ' + parentProfile.name.split(' ')[0]} description="Stay up to date with the schools your children attend." /><div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600 shadow-sm"><span className="font-bold text-slate-900">{unreadCount}</span> unread updates</div></div>
    <section className="mb-7 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-700 to-blue-600 p-5 text-white shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-medium text-blue-100">Your school view</p><h2 className="mt-1 text-xl font-bold">School switcher</h2><p className="mt-1 text-sm text-blue-100">Choose one school or see updates from all schools.</p></div><label className="w-full max-w-sm"><span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-blue-100">Viewing notifications from</span><select value={selectedSchool} onChange={(event) => setSelectedSchool(event.target.value)} className="w-full rounded-xl border border-white/30 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 outline-none focus:ring-4 focus:ring-blue-200"><option value="all">All Schools</option>{linkedSchools.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
    </section>
    <section className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4"><h2 className="font-bold text-slate-900">Your profile picture</h2><p className="mt-1 text-sm text-slate-500">Choose a linked school. Each school keeps its own private copy of your picture.</p></div>
      {parentSchools.length ? <>
        <label className="mb-4 block max-w-sm text-sm font-medium text-slate-700">School
          <select value={photoSchoolId} onChange={event => setPhotoSchoolId(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
            {parentSchools.map(item => <option key={item.schoolId} value={item.schoolId}>{item.schoolName}</option>)}
          </select>
        </label>
        <ProfilePhotoManager person={{ name: parentProfile.name }} parentSchoolId={photoSchoolId} parentUploadAllowed={Boolean(photoSchool?.allowParentProfilePhotos)} title="Your picture at this school" />
      </> : <p className="text-sm text-slate-500">An approved parent link is required before you can upload a school profile picture.</p>}
    </section>
    <section>
      <div className="mb-4 flex items-end justify-between gap-3"><div><h2 className="text-xl font-bold text-slate-950">Notifications</h2><p className="mt-1 text-sm text-slate-500">{selectedSchool === 'all' ? 'Updates from every linked school.' : 'Updates from ' + school?.name + '.'}</p></div><span className="text-xs font-medium text-slate-400">{notifications.length} updates</span></div>
      {notifications.length ? <div className="space-y-3">{notifications.map((item) => { const tone = notificationTone[item.type]; const itemSchool = linkedSchools.find((entry) => entry.id === item.schoolId); return <article key={item.id} className={'rounded-2xl border border-slate-200 border-l-4 bg-white p-4 shadow-sm transition hover:shadow-md sm:p-5 ' + tone.border}>
        <div className="flex items-start gap-3"><div className={'grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold ' + tone.icon}>{item.type === 'urgent' ? '!' : item.type === 'event' ? '★' : 'i'}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">{item.category}</span>{selectedSchool === 'all' && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">{itemSchool?.shortName}</span>}{item.unread && <span className="h-2 w-2 rounded-full bg-blue-600" title="Unread" />}</div><h3 className="mt-1 text-base font-bold text-slate-900">{item.title}</h3><p className="mt-1 text-sm leading-6 text-slate-600">{item.message}</p><p className="mt-3 text-xs text-slate-400">{formatDate(item.date)}</p></div></div>
      </article>; })}</div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-500">✓</div><h3 className="mt-3 font-bold text-slate-900">You’re all caught up</h3><p className="mt-1 text-sm text-slate-500">There are no notifications for this school yet.</p></div>}
    </section>
    <section className="mt-8 grid gap-3 sm:grid-cols-2">
      <ParentSecondaryButton type="button" onClick={() => setShowChildren(true)} className="min-h-14 justify-start px-5"><span className="grid h-9 w-9 place-items-center rounded-lg bg-blue-50 text-blue-700">♧</span><span className="text-left"><span className="block">My Children</span><span className="mt-0.5 block text-xs font-normal text-slate-500">View linked student profiles</span></span></ParentSecondaryButton>
      <ParentPrimaryButton type="button" onClick={openChat} className="min-h-14 justify-start px-5"><span className="grid h-9 w-9 place-items-center rounded-lg bg-white/15">✉</span><span className="text-left"><span className="block">Message your school</span><span className="mt-0.5 block text-xs font-normal text-blue-100">Contact the class teacher or school office</span></span></ParentPrimaryButton>
    </section>
    {showSchoolModal && <ParentModal title="Choose a school first" description="Choose an approved linked school to contact the class teacher or school office." onClose={() => setShowSchoolModal(false)}><div className="space-y-2">{parentSchools.map((item) => <button key={item.schoolId} onClick={() => selectSchoolForChat(item.schoolId)} className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left transition hover:border-blue-300 hover:bg-blue-50"><span><span className="block text-sm font-semibold text-slate-900">{item.schoolName}</span><span className="mt-0.5 block text-xs text-slate-500">Approved school link</span></span><span className="text-blue-700">→</span></button>)}</div></ParentModal>}
    {showChildren && <ParentModal title="My Children" description="Only children with an approved link to your account appear here." onClose={() => setShowChildren(false)}>
      <div className="space-y-3">{children.length ? children.map(child => <div key={child.schoolId + '-' + child.id} className="rounded-xl border border-slate-200 p-4">
        <div className="flex items-start gap-3">
          <div className="grid h-16 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 text-slate-400">{childPhotoData[child.id] ? <img src={childPhotoData[child.id]} alt={child.name + ' passport photo'} className="h-full w-full object-cover"/> : <span>Photo</span>}</div>
          <div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">{child.name}</p><p className="mt-1 text-sm text-slate-600">{child.className} · {child.admissionNumber}</p><p className="mt-1 text-xs text-slate-500">{child.schoolName}</p>
            {child.hasPhoto ? <p className="mt-2 text-sm text-slate-600">Contact the school to change this photo.</p> : child.canAddPhoto ? <label className="mt-2 inline-flex cursor-pointer items-center rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white">{childPhotoBusy === child.id ? 'Saving…' : 'Add photo'}<input type="file" accept="image/*" disabled={Boolean(childPhotoBusy)} className="hidden" onChange={event => { addChildPhoto(child, event.target.files?.[0]); event.target.value = ''; }}/></label> : <p className="mt-2 text-sm text-slate-600">Student photo uploads require an active Tier 3 subscription.</p>}
          </div>
        </div>
      </div>) : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No approved children are linked to this school account yet.</p>}</div>
      {childPhotoError && <p role="alert" className="mt-3 text-sm text-red-700">{childPhotoError}</p>}
      <ParentPrimaryButton className="mt-5 w-full" onClick={() => { setShowChildren(false); navigate('/parent/link'); }}>Link another school</ParentPrimaryButton>
    </ParentModal>}
  </main>;
}
