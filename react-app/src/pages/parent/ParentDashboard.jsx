import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ParentModal, ParentPageHeading, ParentPrimaryButton, ParentSecondaryButton, friendlyParentError } from '../../components/parent/ParentUi.jsx';
import { parentApi } from '../../services/parentApi.js';
import ProfilePhotoManager from '../../components/ProfilePhotoManager.jsx';
import { makePassportJpeg } from '../../components/StudentPhotoManager.jsx';

function firstName(value) {
  return String(value || 'Parent').trim().split(/\s+/)[0] || 'Parent';
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' }).format(date);
}

export default function ParentDashboard() {
  const navigate = useNavigate();
  const [schools, setSchools] = useState([]);
  const [children, setChildren] = useState([]);
  const [selectedSchool, setSelectedSchool] = useState('all');
  const [photoSchoolId, setPhotoSchoolId] = useState('');
  const [childPhotoData, setChildPhotoData] = useState({});
  const [unreadMessages, setUnreadMessages] = useState({});
  const [childUpdates, setChildUpdates] = useState({});
  const [showSchoolModal, setShowSchoolModal] = useState(false);
  const [chatNotice, setChatNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [photoBusy, setPhotoBusy] = useState('');
  const [photoError, setPhotoError] = useState('');

  let parentName = 'Parent';
  try {
    const session = JSON.parse(sessionStorage.getItem('nextech_parent_session') || 'null');
    parentName = session?.user?.name || 'Parent';
  } catch { parentName = 'Parent'; }

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const linkResult = await parentApi.getSchoolLinks();
      const linkRows = linkResult.data || [];
      setSchools(linkRows);
      const approved = linkRows.filter(item => item.status === 'approved');
      if (approved.length) setPhotoSchoolId(current => current || approved[0].schoolId);

      const childResults = await Promise.all(approved.map(async school => {
        try {
          const result = await parentApi.getChildren(school.schoolId);
          return { school, children: (result.data || []).map(child => ({ ...child, schoolId: school.schoolId, schoolName: school.schoolName })) };
        } catch {
          throw new Error('We could not load the children linked to ' + school.schoolName + '. Please retry.');
        }
      }));
      const linkedChildren = childResults.flatMap(item => item.children);
      setChildren(linkedChildren);

      const photoResults = await Promise.all(linkedChildren.filter(child => child.hasPhoto).map(async child => {
        try {
          const result = await parentApi.getStudentPhoto(child.schoolId, child.id);
          return [child.schoolId + ':' + child.id, result.dataUrl || ''];
        } catch {
          return [child.schoolId + ':' + child.id, ''];
        }
      }));
      setChildPhotoData(Object.fromEntries(photoResults));

      const updateResults = await Promise.all(linkedChildren.map(async child => {
        const [results, notices] = await Promise.allSettled([
          parentApi.getStudentResultPeriods(child.schoolId, child.id),
          parentApi.getStudentNotices(child.schoolId, child.id),
        ]);
        return [child.schoolId + ':' + child.id, {
          results: results.status === 'fulfilled' ? (results.value.data || []).length : null,
          notices: notices.status === 'fulfilled' ? (notices.value.data || []).length : null,
        }];
      }));
      setChildUpdates(Object.fromEntries(updateResults));

      const messageResults = await Promise.all(approved.map(async school => {
        try {
          const result = await parentApi.getChatConversations(school.schoolId);
          const count = (result.data || []).reduce((sum, item) => sum + Number(item.unreadCount || 0), 0);
          return [school.schoolId, { count, available: true }];
        } catch (chatError) {
          if (/402|not available|tier|subscription|plan|not included/i.test(chatError.message || '')) {
            return [school.schoolId, { count: 0, available: false }];
          }
          return [school.schoolId, { count: 0, available: true }];
        }
      }));
      setUnreadMessages(Object.fromEntries(messageResults));
    } catch (loadError) {
      setError(friendlyParentError(loadError, 'We could not load your school information. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const approvedSchools = useMemo(() => schools.filter(item => item.status === 'approved'), [schools]);
  const visibleChildren = useMemo(() => selectedSchool === 'all'
    ? children
    : children.filter(child => child.schoolId === selectedSchool), [children, selectedSchool]);
  const visibleSchools = useMemo(() => selectedSchool === 'all'
    ? approvedSchools
    : approvedSchools.filter(item => item.schoolId === selectedSchool), [approvedSchools, selectedSchool]);
  const unreadCount = visibleSchools.reduce((sum, school) => sum + (unreadMessages[school.schoolId]?.count || 0), 0);
  const availableResults = visibleChildren.reduce((sum, child) => sum + (childUpdates[child.schoolId + ':' + child.id]?.results || 0), 0);
  const recentNotices = visibleChildren.reduce((sum, child) => sum + (childUpdates[child.schoolId + ':' + child.id]?.notices || 0), 0);

  function openChat(schoolId) {
    if (!approvedSchools.length) {
      setChatNotice('An approved school link is needed before you can message a school.');
      return;
    }
    const target = schoolId || (approvedSchools.length === 1 ? approvedSchools[0].schoolId : '');
    if (target && unreadMessages[target]?.available === false) {
      setChatNotice('Messaging is not included in this school’s current plan. Please contact the school office for help.');
      return;
    }
    setChatNotice('');
    if (target) {
      sessionStorage.setItem('nextech_parent_chat_school', target);
      navigate('/parent/chat');
      return;
    }
    setShowSchoolModal(true);
  }

  function openChild(child) {
    sessionStorage.setItem('nextech_parent_selected_child', JSON.stringify({ schoolId: child.schoolId, studentId: child.id }));
    navigate('/parent/children');
  }

  async function addChildPhoto(child, file) {
    if (!file) return;
    setPhotoBusy(child.schoolId + ':' + child.id);
    setPhotoError('');
    try {
      const dataUrl = await makePassportJpeg(file);
      const result = await parentApi.uploadStudentPhoto(child.schoolId, child.id, dataUrl);
      const key = child.schoolId + ':' + child.id;
      setChildPhotoData(current => ({ ...current, [key]: result.dataUrl || dataUrl }));
      setChildren(current => current.map(item => item.schoolId === child.schoolId && item.id === child.id ? { ...item, hasPhoto: true } : item));
    } catch (uploadError) {
      setPhotoError(friendlyParentError(uploadError, 'We could not add this photo. Please try again.'));
    } finally {
      setPhotoBusy('');
    }
  }

  return <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <ParentPageHeading eyebrow="Parent Portal" title={'Welcome, ' + firstName(parentName)} description="See your children’s school updates in one place." />
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-700">
        <strong className="text-slate-950">{unreadCount}</strong> unread messages
      </div>
    </div>

    {loading ? <section className="rounded-2xl border border-slate-200 bg-white p-6" aria-live="polite"><p className="text-base text-slate-700">Loading your school information…</p></section>
      : error ? <section className="rounded-2xl border border-red-200 bg-white p-6" role="alert"><h2 className="font-bold text-slate-900">We could not load your information</h2><p className="mt-2 text-base text-slate-600">{error}</p><button type="button" onClick={load} className="mt-4 min-h-11 rounded-xl bg-blue-700 px-5 font-semibold text-white">Try again</button></section>
      : <>
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <label className="block text-base font-semibold text-slate-800">Choose a school
            <select value={selectedSchool} onChange={event => setSelectedSchool(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-200">
              <option value="all">All linked schools</option>
              {approvedSchools.map(item => <option key={item.schoolId} value={item.schoolId}>{item.schoolName}</option>)}
            </select>
          </label>
        </section>

        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="text-lg font-bold text-slate-900">Needs attention</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button type="button" onClick={() => openChat()} className="min-h-20 rounded-xl bg-slate-50 p-3 text-left"><strong className="block text-xl text-slate-900">{unreadCount}</strong><span className="text-base text-slate-700">Unread messages</span></button>
            <div className="min-h-20 rounded-xl bg-slate-50 p-3"><strong className="block text-xl text-slate-900">{availableResults}</strong><span className="text-base text-slate-700">Available results</span></div>
            <div className="min-h-20 rounded-xl bg-slate-50 p-3"><strong className="block text-xl text-slate-900">{recentNotices}</strong><span className="text-base text-slate-700">Class notices</span></div>
          </div>
          <p className="mt-3 text-sm text-slate-500">Result and notice counts show items available for linked children; they are not read/unread markers.</p>
        </section>

        {schools.some(item => item.status !== 'approved') && <section className="mb-6 space-y-3">
          {schools.filter(item => item.status !== 'approved').map(item => <article key={item.schoolId} className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h2 className="font-semibold text-slate-900">{item.schoolName}</h2>
            {item.status === 'pending' ? <p className="mt-1 text-base text-slate-700">Waiting for the school to approve your child link.</p>
              : <p className="mt-1 text-base text-slate-700">This link was not approved. {item.reviewNote ? 'School note: ' + item.reviewNote : 'Contact the school if you need help.'}</p>}
            <p className="mt-1 text-sm text-slate-600">Status: {item.status}</p>
          </article>)}
        </section>}

        <section className="mb-7">
          <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-xl font-bold text-slate-950">Your children</h2><span className="text-base text-slate-600">{visibleChildren.length}</span></div>
          {visibleChildren.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleChildren.map(child => {
              const key = child.schoolId + ':' + child.id;
              return <article key={key} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="grid h-16 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-100 text-slate-500">
                    {childPhotoData[key] ? <img src={childPhotoData[key]} alt={child.name + ' photo'} className="h-full w-full object-cover" /> : <span className="text-xl font-semibold">{firstName(child.name).slice(0, 1)}</span>}
                  </div>
                  <div className="min-w-0 flex-1"><h3 className="text-lg font-bold text-slate-900">{firstName(child.name)}</h3><p className="mt-1 text-base text-slate-700">{child.className}</p><p className="mt-1 text-sm text-slate-600">{child.schoolName}</p></div>
                </div>
                <button type="button" onClick={() => openChild(child)} className="mt-4 min-h-11 w-full rounded-xl border border-blue-700 px-4 font-semibold text-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200">Open child profile</button>
                {child.hasPhoto ? <p className="mt-2 text-sm text-slate-600">Contact the school to change this photo.</p>
                  : child.canAddPhoto ? <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-blue-700 px-3 text-base font-semibold text-white">{photoBusy === key ? 'Saving photo…' : 'Add child photo'}<input type="file" accept="image/*" disabled={Boolean(photoBusy)} className="sr-only" onChange={event => { addChildPhoto(child, event.target.files?.[0]); event.target.value = ''; }} /></label>
                  : <p className="mt-2 text-sm text-slate-600">The school’s plan does not include parent photo uploads.</p>}
              </article>;
            })}
          </div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center"><h3 className="font-semibold text-slate-900">No approved children yet</h3><p className="mt-2 text-base text-slate-600">Link a child using the school code and admission number. The school will review the request.</p><ParentPrimaryButton className="mt-4" onClick={() => navigate('/parent/link')}>Link a child</ParentPrimaryButton></div>}
        </section>

        {photoError && <p className="mb-4 text-base text-red-700" role="alert">{photoError}</p>}

        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="text-lg font-bold text-slate-900">Your profile picture</h2>
          <p className="mt-1 text-base text-slate-600">Choose a linked school. Your picture is private to that school.</p>
          {approvedSchools.length ? <>
            <label className="mt-4 block text-base font-medium text-slate-700">School
              <select value={photoSchoolId} onChange={event => setPhotoSchoolId(event.target.value)} className="mt-2 min-h-11 w-full max-w-md rounded-xl border border-slate-300 bg-white px-3 text-base">
                {approvedSchools.map(item => <option key={item.schoolId} value={item.schoolId}>{item.schoolName}</option>)}
              </select>
            </label>
            <ProfilePhotoManager person={{ name: parentName }} parentSchoolId={photoSchoolId} parentUploadAllowed={Boolean(approvedSchools.find(item => item.schoolId === photoSchoolId)?.allowParentProfilePhotos)} title="Your picture at this school" />
          </> : <p className="mt-3 text-base text-slate-600">An approved school link is needed before you can add a school profile picture.</p>}
        </section>

        {chatNotice && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-base text-slate-800" role="status">{chatNotice}</p>}
        <section className="grid gap-3 sm:grid-cols-2">
          <ParentSecondaryButton type="button" onClick={() => navigate('/parent/link')} className="min-h-14 justify-center">Link another child or school</ParentSecondaryButton>
          <ParentPrimaryButton type="button" onClick={() => openChat()} className="min-h-14 justify-center">Message your school</ParentPrimaryButton>
        </section>
      </>}

    {showSchoolModal && <ParentModal title="Choose a school" description="Select an approved linked school to message." onClose={() => setShowSchoolModal(false)}>
      <div className="space-y-2">{approvedSchools.map(item => <button key={item.schoolId} type="button" onClick={() => { setShowSchoolModal(false); openChat(item.schoolId); }} className="flex min-h-12 w-full items-center justify-between rounded-xl border border-slate-200 px-4 text-left text-base">{item.schoolName}<span aria-hidden="true">→</span></button>)}</div>
    </ParentModal>}
  </main>;
}
