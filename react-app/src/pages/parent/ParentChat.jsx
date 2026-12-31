import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParentSchoolChatRealtime } from '../../hooks/useParentSchoolChatRealtime.js';
import { Link, useLocation } from 'react-router-dom';
import { MessageCircle, Plus, Send } from 'lucide-react';
import { parentApi } from '../../services/parentApi.js';

function chatErrorMessage(error, fallback) {
  if (/402|not included|plan|tier|subscription/i.test(String(error?.message || ''))) return 'Messaging is not included in this school’s current plan. Please contact the school office for help.';
  return error?.message || fallback;
}

function timeLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }).format(date);
}

export default function ParentChat() {
  const location = useLocation();
  const [schools, setSchools] = useState([]);
  const [schoolId, setSchoolId] = useState(() => location.state?.schoolId || sessionStorage.getItem('nextech_parent_chat_school') || '');
  const [children, setChildren] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState('');
  const [messages, setMessages] = useState([]);
  const [studentId, setStudentId] = useState('');
  const [recipientKind, setRecipientKind] = useState('teacher');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [quietHours, setQuietHours] = useState({ quietHoursEnabled: false, quietStart: '21:00', quietEnd: '07:00', timeZone: 'Africa/Lagos' });
  const [preferencesSaving, setPreferencesSaving] = useState(false);
  const [reportingMessageId, setReportingMessageId] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSaving, setReportSaving] = useState(false);
  const bottomRef = useRef(null);
  const school = useMemo(() => schools.find(item => item.schoolId === schoolId), [schools, schoolId]);
  const activeConversation = conversations.find(item => item.id === conversationId);
  const getRealtimeToken = useCallback(() => parentApi.getChatRealtimeToken(schoolId, conversationId), [schoolId, conversationId]);
  const fetchRealtimeMessages = useCallback(afterId => parentApi.getChatMessages(schoolId, conversationId, afterId), [schoolId, conversationId]);
  const markRealtimeRead = useCallback(() => parentApi.markChatRead(schoolId, conversationId), [schoolId, conversationId]);
  useParentSchoolChatRealtime({ schoolId, conversationId, getToken: getRealtimeToken, fetchMessages: fetchRealtimeMessages, markRead: markRealtimeRead, setMessages });
  const refreshConversations = useCallback(async () => {
    if (!schoolId || document.hidden) return;
    try { const result = await parentApi.getChatConversations(schoolId); setConversations(result.data || []); } catch (err) { setError(chatErrorMessage(err, 'We could not refresh your messages. Please try again.')); }
  }, [schoolId]);
  useEffect(() => {
    if (!schoolId) return undefined;
    const timer = setInterval(refreshConversations, 30000);
    const onVisibility = () => { if (!document.hidden) refreshConversations(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [schoolId, refreshConversations]);

  async function loadConversations(id, keepSelection = true) {
    const result = await parentApi.getChatConversations(id);
    const rows = result.data || [];
    setConversations(rows);
    if (!keepSelection || !rows.some(item => item.id === conversationId)) {
      setConversationId(rows[0]?.id || '');
      if (rows[0]) {
        setMessages((await parentApi.getChatMessages(id, rows[0].id)).data || []);
        await parentApi.markChatRead(id, rows[0].id);
      }
      else setMessages([]);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true); setError('');
      try {
        const result = await parentApi.getSchoolLinks();
        const approved = (result.data || []).filter(item => item.status === 'approved');
        if (!active) return;
        setSchools(approved);
        const selected = approved.some(item => item.schoolId === schoolId) ? schoolId : approved[0]?.schoolId || '';
        setSchoolId(selected);
        if (selected) {
          const childResult = await parentApi.getChildren(selected);
          if (!active) return;
          setChildren(childResult.data || []);
          const chats = await parentApi.getChatConversations(selected);
          if (!active) return;
          const rows = chats.data || [];
          setConversations(rows);
          const initial = rows[0]?.id || '';
          setConversationId(initial);
          if (initial) {
            setMessages((await parentApi.getChatMessages(selected, initial)).data || []);
            await parentApi.markChatRead(selected, initial);
          }
        }
      } catch (err) { if (active) setError(chatErrorMessage(err, 'We could not load your messages. Please try again.')); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages]);

  async function chooseSchool(nextId) {
    setSchoolId(nextId); sessionStorage.setItem('nextech_parent_chat_school', nextId); setStudentId(''); setConversationId(''); setMessages([]); setError(''); setLoading(true);
    try {
      const [childResult, chatResult] = await Promise.all([parentApi.getChildren(nextId), parentApi.getChatConversations(nextId)]);
      setChildren(childResult.data || []);
      const rows = chatResult.data || [];
      setConversations(rows);
      setConversationId(rows[0]?.id || '');
      if (rows[0]) {
        setMessages((await parentApi.getChatMessages(nextId, rows[0].id)).data || []);
        await parentApi.markChatRead(nextId, rows[0].id);
      }
    } catch (err) { setError(chatErrorMessage(err, 'We could not load messages for this school. Please try again.')); }
    finally { setLoading(false); }
  }

  async function openConversation(id) {
    setConversationId(id); setError('');
    try {
      setMessages((await parentApi.getChatMessages(schoolId, id)).data || []);
      await parentApi.markChatRead(schoolId, id);
      setConversations(rows => rows.map(item => item.id === id ? { ...item, unreadCount: 0 } : item));
    }
    catch (err) { setError(chatErrorMessage(err, 'We could not load this conversation. Please try again.')); }
  }

  async function startConversation(event) {
    event.preventDefault();
    if (!studentId || starting) return;
    setStarting(true); setError('');
    try {
      const created = await parentApi.startChatConversation(schoolId, studentId, recipientKind);
      await loadConversations(schoolId, false);
      setConversationId(created.id);
      setMessages((await parentApi.getChatMessages(schoolId, created.id)).data || []);
    } catch (err) { setError(chatErrorMessage(err, 'We could not start this conversation. Please try again.')); }
    finally { setStarting(false); }
  }

  async function toggleBlock() {
    if (!activeConversation) return;
    try {
      if (activeConversation.isBlockedByMe) await parentApi.unblockChatConversation(schoolId, conversationId);
      else await parentApi.blockChatConversation(schoolId, conversationId);
      await loadConversations(schoolId, true);
      setStatusMessage(activeConversation.isBlockedByMe ? 'Conversation unblocked.' : 'Conversation blocked.');
    } catch (err) { setError(chatErrorMessage(err, 'We could not update this conversation. Please try again.')); }
  }

  async function submitReport(messageId) {
    if (!reportReason.trim() || reportSaving) return;
    setReportSaving(true); setError('');
    try {
      await parentApi.reportChatMessage(schoolId, conversationId, messageId, reportReason, reportDetails);
      setReportingMessageId(''); setReportReason(''); setReportDetails('');
      setStatusMessage('Message reported to the school office for review.');
    } catch (err) { setError(chatErrorMessage(err, 'We could not report this message. Please try again.')); }
    finally { setReportSaving(false); }
  }

  async function saveQuietHours() {
    setPreferencesSaving(true); setError('');
    try {
      const result = await parentApi.saveChatPreferences(schoolId, quietHours);
      setQuietHours(result.data || quietHours);
      setStatusMessage('Quiet-hours preference saved. Messages remain available in the conversation.');
    } catch (err) { setError(err.message || 'Unable to save quiet-hours preference.'); }
    finally { setPreferencesSaving(false); }
  }

  useEffect(() => {
    if (!schoolId) return undefined;
    let live = true;
    parentApi.getChatPreferences(schoolId).then(result => { if (live) setQuietHours(result.data || quietHours); })
      .catch(err => { if (live) setError(err.message || 'Unable to load quiet-hours preference.'); });
    return () => { live = false; };
  }, [schoolId]);

  async function send(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !conversationId || sending || body.length > 2000 || activeConversation?.isBlocked) return;
    setSending(true); setError('');
    try {
      const created = await parentApi.sendChatMessage(schoolId, conversationId, body);
      setMessages(current => [...current, created]);
      setDraft('');
      await loadConversations(schoolId, true);
    } catch (err) { setError(err.message || 'Message could not be sent.'); }
    finally { setSending(false); }
  }

  return <main className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-sm font-semibold text-blue-700">Parent Portal</p><h1 className="mt-1 text-2xl font-bold text-slate-950">School messages</h1><p className="mt-1 text-sm text-slate-500">Private conversations with the class teacher or school office.</p></div>
      <Link to="/parent/dashboard" className="text-sm font-semibold text-blue-700 hover:text-blue-900">Back to dashboard</Link>
    </div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
    {statusMessage && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{statusMessage}</div>}
    <section className="grid min-h-[560px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="border-b border-slate-200 bg-slate-50 p-4 md:border-b-0 md:border-r">
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">School
          <select value={schoolId} onChange={event => chooseSchool(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
            {schools.map(item => <option key={item.schoolId} value={item.schoolId}>{item.schoolName}</option>)}
          </select>
        </label>
        <div className="mb-3 mt-5 flex items-center justify-between"><h2 className="text-sm font-bold text-slate-800">Conversations</h2><span className="text-xs text-slate-500">{conversations.length}</span></div>
        <div className="space-y-2">{conversations.map(item => <button key={item.id} type="button" onClick={() => openConversation(item.id)} className={'w-full rounded-xl border p-3 text-left ' + (conversationId === item.id ? 'border-blue-300 bg-blue-50' : 'border-slate-200 bg-white hover:bg-slate-100')}><p className="text-sm font-semibold text-slate-900">{item.studentName}</p><p className="mt-0.5 text-xs text-slate-500">{item.recipientKind === 'office' ? 'School office' : 'Class teacher'}</p><p className="mt-2 truncate text-xs text-slate-500">{item.lastMessage || 'No messages yet'}</p>{Number(item.unreadCount) > 0 && <span className="mt-2 inline-flex rounded-full bg-blue-700 px-2 py-0.5 text-[10px] font-bold text-white">{item.unreadCount} unread</span>}</button>)}</div>
        <form onSubmit={startConversation} className="mt-5 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800"><Plus size={16}/> New conversation</h3>
          <label className="block text-xs font-medium text-slate-600">Linked child
            <select required value={studentId} onChange={event => setStudentId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"><option value="">Select child</option>{children.map(child => <option key={child.id} value={child.id}>{child.name || child.fullName || child.studentName}</option>)}</select>
          </label>
          <label className="block text-xs font-medium text-slate-600">Contact
            <select value={recipientKind} onChange={event => setRecipientKind(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"><option value="teacher">Class teacher</option><option value="office">School office</option></select>
          </label>
          <button disabled={!studentId || starting || !schoolId} className="w-full rounded-lg bg-blue-700 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{starting ? 'Opening…' : 'Open conversation'}</button>
        </form>
        <details className="mt-4 rounded-xl border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-sm font-semibold text-slate-800">Quiet hours</summary><label className="mt-3 flex items-center gap-2 text-xs"><input type="checkbox" checked={quietHours.quietHoursEnabled} onChange={event => setQuietHours(value => ({ ...value, quietHoursEnabled: event.target.checked }))}/>Enable quiet-hours preference</label><div className="mt-2 grid grid-cols-2 gap-2"><label className="text-xs">From<input type="time" value={quietHours.quietStart} onChange={event => setQuietHours(value => ({ ...value, quietStart: event.target.value }))} className="mt-1 w-full rounded-lg border px-2 py-2"/></label><label className="text-xs">Until<input type="time" value={quietHours.quietEnd} onChange={event => setQuietHours(value => ({ ...value, quietEnd: event.target.value }))} className="mt-1 w-full rounded-lg border px-2 py-2"/></label></div><button type="button" disabled={preferencesSaving} onClick={saveQuietHours} className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">{preferencesSaving ? 'Saving…' : 'Save quiet hours'}</button><p className="mt-2 text-[10px] text-slate-500">Messages are still stored and visible; this preference is for notification quiet hours.</p></details>
      </aside>
      <div className="flex min-h-[560px] min-w-0 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4"><div><h2 className="text-sm font-bold text-slate-900">{activeConversation ? activeConversation.studentName + ' · ' + (activeConversation.recipientKind === 'office' ? 'School office' : 'Class teacher') : school?.schoolName || 'School conversation'}</h2><p className="mt-1 text-xs text-slate-500">Messages are retained for 90 days. Keep messages respectful and relevant to school matters.</p></div>{activeConversation && <button type="button" onClick={toggleBlock} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">{activeConversation.isBlockedByMe ? 'Unblock conversation' : 'Block conversation'}</button>}</header>
        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 px-3 py-4 sm:px-5">
          {loading ? <p className="text-sm text-slate-500">Loading conversations…</p> : messages.length ? messages.map(message => <div key={message.id} className={'flex flex-col ' + (message.senderKind === 'parent' ? 'items-end' : 'items-start')}><div className={'max-w-[88%] rounded-2xl px-4 py-3 text-sm shadow-sm ' + (message.senderKind === 'parent' ? 'rounded-br-md bg-blue-700 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800')}><p className="whitespace-pre-wrap leading-6">{message.body}</p><div className="mt-1 flex items-center justify-between gap-4"><p className={'text-[10px] ' + (message.senderKind === 'parent' ? 'text-blue-100' : 'text-slate-400')}>{timeLabel(message.createdAt)}</p><button type="button" onClick={() => setReportingMessageId(current => current === message.id ? '' : message.id)} className={'text-[10px] underline ' + (message.senderKind === 'parent' ? 'text-blue-100' : 'text-slate-500')}>Report</button></div>{reportingMessageId === message.id && <form onSubmit={event => { event.preventDefault(); submitReport(message.id); }} className="mt-3 space-y-2 rounded-lg bg-white p-2 text-slate-800"><input required minLength={3} maxLength={200} value={reportReason} onChange={event => setReportReason(event.target.value)} placeholder="Reason for report" className="w-full rounded border px-2 py-1.5 text-xs"/><textarea maxLength={1000} value={reportDetails} onChange={event => setReportDetails(event.target.value)} placeholder="Additional details (optional)" className="w-full rounded border px-2 py-1.5 text-xs"/><button type="submit" disabled={reportSaving || !reportReason.trim()} className="rounded bg-red-700 px-2 py-1.5 text-xs font-semibold text-white">{reportSaving ? 'Submitting…' : 'Submit report'}</button></form>}</div></div>) : <div className="grid h-full place-items-center text-center"><div><MessageCircle className="mx-auto text-slate-300" size={34}/><p className="mt-3 text-sm font-semibold text-slate-700">No conversation selected</p><p className="mt-1 text-xs text-slate-500">Open a conversation to contact the school.</p></div></div>}
          <div ref={bottomRef}/>
        </div>
        <form onSubmit={send} className="flex items-end gap-2 border-t border-slate-200 bg-white p-3 sm:p-4">{activeConversation?.isBlocked ? <p className="flex-1 text-xs text-red-700">{activeConversation.isBlockedByMe ? 'You blocked this conversation. Unblock it to send messages.' : 'Messaging is blocked in this conversation.'}</p> : <textarea value={draft} onChange={event => setDraft(event.target.value)} maxLength={2000} rows={2} aria-label="Write a message" placeholder="Write a message…" className="min-w-0 flex-1 resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"/>}<div className="text-right"><p className="mb-1 text-[10px] text-slate-400">{draft.length}/2000</p><button type="submit" disabled={!draft.trim() || !conversationId || sending || draft.trim().length > 2000 || activeConversation?.isBlocked} className="grid h-10 w-10 place-items-center rounded-xl bg-blue-700 text-white disabled:opacity-50" aria-label="Send message"><Send size={17}/></button></div></form>
      </div>
    </section>
  </main>;
}
