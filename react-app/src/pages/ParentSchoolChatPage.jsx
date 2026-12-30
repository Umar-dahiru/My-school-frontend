import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParentSchoolChatRealtime } from '../hooks/useParentSchoolChatRealtime.js';
import { MessageCircle, Send } from 'lucide-react';
import { get, post, put, savedUser } from '../../../js/api.js';

function timeLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }).format(date);
}

export default function ParentSchoolChatPage() {
  const user = useMemo(() => savedUser(), []);
  const schoolId = user?.schoolId || user?.school_id || '';
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState('');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [quietHours, setQuietHours] = useState({ quietHoursEnabled: false, quietStart: '21:00', quietEnd: '07:00', timeZone: 'Africa/Lagos' });
  const [preferencesSaving, setPreferencesSaving] = useState(false);
  const [reportingMessageId, setReportingMessageId] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSaving, setReportSaving] = useState(false);
  const [reportQueueOpen, setReportQueueOpen] = useState(false);
  const [reportQueue, setReportQueue] = useState([]);
  const [reportQueueLoading, setReportQueueLoading] = useState(false);
  const [reviewedReport, setReviewedReport] = useState(null);
  const bottomRef = useRef(null);
  const active = conversations.find(item => item.id === conversationId);
  const getRealtimeToken = useCallback(() => post('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/realtime-token'), [schoolId, conversationId]);
  const fetchRealtimeMessages = useCallback(afterId => get('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/messages' + (afterId ? '?afterId=' + encodeURIComponent(afterId) : '')), [schoolId, conversationId]);
  const markRealtimeRead = useCallback(() => post('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/read'), [schoolId, conversationId]);
  useParentSchoolChatRealtime({ schoolId, conversationId, getToken: getRealtimeToken, fetchMessages: fetchRealtimeMessages, markRead: markRealtimeRead, setMessages });
  const refreshConversations = useCallback(async () => {
    if (!schoolId || document.hidden) return;
    try {
      const result = await get('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations');
      setConversations(result.data || []);
    } catch {}
  }, [schoolId]);
  useEffect(() => {
    if (!schoolId) return undefined;
    const timer = setInterval(refreshConversations, 30000);
    const onVisibility = () => { if (!document.hidden) refreshConversations(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [schoolId, refreshConversations]);

  async function loadConversations(selectFirst = false) {
    const result = await get('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations');
    const rows = result.data || [];
    setConversations(rows);
    const selected = selectFirst || !rows.some(item => item.id === conversationId) ? rows[0]?.id || '' : conversationId;
    setConversationId(selected);
    if (selected) {
      setMessages((await get('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(selected) + '/messages')).data || []);
      await post('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(selected) + '/read');
    } else setMessages([]);
  }

  useEffect(() => {
    let activeEffect = true;
    if (!schoolId) { setError('The active school could not be identified. Sign in again.'); setLoading(false); return undefined; }
    (async () => {
      try { await loadConversations(true); }
      catch (err) { if (activeEffect) setError(err.message || 'Unable to load parent-school conversations.'); }
      finally { if (activeEffect) setLoading(false); }
    })();
    return () => { activeEffect = false; };
  }, [schoolId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages]);

  async function openConversation(id) {
    setConversationId(id); setError('');
    try {
      setMessages((await get('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(id) + '/messages')).data || []);
      await post('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(id) + '/read');
      setConversations(rows => rows.map(item => item.id === id ? { ...item, unreadCount: 0 } : item));
    }
    catch (err) { setError(err.message || 'Unable to load this conversation.'); }
  }

  async function toggleBlock() {
    if (!active) return;
    const path = '/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId);
    try {
      await post(path + (active.isBlockedByMe ? '/unblock' : '/block'));
      await refreshConversations();
      setStatusMessage(active.isBlockedByMe ? 'Conversation unblocked.' : 'Conversation blocked.');
    } catch (err) { setError(err.message || 'Unable to update the conversation block.'); }
  }

  async function submitReport(messageId) {
    if (!reportReason.trim() || reportSaving) return;
    setReportSaving(true); setError('');
    try {
      await post('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/reports', { messageId, reason: reportReason, details: reportDetails });
      setReportingMessageId(''); setReportReason(''); setReportDetails('');
      setStatusMessage('Message reported to the school office for review.');
    } catch (err) { setError(err.message || 'Unable to report this message.'); }
    finally { setReportSaving(false); }
  }

  async function loadReportQueue() {
    setReportQueueLoading(true);
    try {
      const result = await get('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/reports');
      setReportQueue(result.data || []);
      setReportQueueOpen(true);
    } catch (err) { setError(err.message || 'Unable to load reported messages.'); }
    finally { setReportQueueLoading(false); }
  }

  async function reviewReport(reportId) {
    try {
      const result = await post('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/reports/' + encodeURIComponent(reportId) + '/review');
      setReviewedReport(result);
      setReportQueue(rows => rows.map(item => item.id === reportId ? { ...item, status: 'reviewed' } : item));
    } catch (err) { setError(err.message || 'Unable to review the reported message.'); }
  }

  async function saveQuietHours() {
    setPreferencesSaving(true); setError('');
    try {
      const result = await put('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/preferences', quietHours);
      setQuietHours(result.data || quietHours);
      setStatusMessage('Quiet-hours preference saved. Messages remain available in the conversation.');
    } catch (err) { setError(err.message || 'Unable to save quiet-hours preference.'); }
    finally { setPreferencesSaving(false); }
  }

  useEffect(() => {
    if (!schoolId) return undefined;
    let live = true;
    get('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/preferences')
      .then(result => { if (live) setQuietHours(result.data || quietHours); })
      .catch(err => { if (live) setError(err.message || 'Unable to load quiet-hours preference.'); });
    return () => { live = false; };
  }, [schoolId]);

  async function send(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || body.length > 2000 || !conversationId || sending || active?.isBlocked) return;
    setSending(true); setError('');
    try {
      const result = await post('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/messages', { body });
      setMessages(current => [...current, result]);
      setDraft('');
      await loadConversations(false);
    } catch (err) { setError(err.message || 'Message could not be sent.'); }
    finally { setSending(false); }
  }

  return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
    <div className="mb-5"><p className="text-sm font-semibold text-blue-700">Communication</p><h1 className="mt-1 text-2xl font-bold text-slate-950">Parent-school chat</h1><p className="mt-1 text-sm text-slate-500">Private conversations about linked students in this school.</p></div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
    {statusMessage && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{statusMessage}</div>}
    <section className="grid min-h-[570px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="border-b border-slate-200 bg-slate-50 p-4 md:border-b-0 md:border-r">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold text-slate-800">Conversations</h2><span className="text-xs text-slate-500">{conversations.length}</span></div>
        {loading ? <p className="text-sm text-slate-500">Loading…</p> : conversations.length ? <div className="space-y-2">{conversations.map(item => <button key={item.id} type="button" onClick={() => openConversation(item.id)} className={'w-full rounded-xl border p-3 text-left ' + (conversationId === item.id ? 'border-blue-300 bg-blue-50' : 'border-slate-200 bg-white hover:bg-slate-100')}><p className="text-sm font-semibold text-slate-900">{item.studentName}</p><p className="mt-0.5 text-xs text-slate-500">{item.parentName} · {item.recipientKind === 'office' ? 'School office' : 'Class teacher'}</p><p className="mt-2 truncate text-xs text-slate-500">{item.lastMessage || 'No messages yet'}</p>{Number(item.unreadCount) > 0 && <span className="mt-2 inline-flex rounded-full bg-blue-700 px-2 py-0.5 text-[10px] font-bold text-white">{item.unreadCount} unread</span>}</button>)}</div> : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">No parent conversations yet.</p>}
        <details className="mt-4 rounded-xl border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-sm font-semibold text-slate-800">Quiet hours</summary><label className="mt-3 flex items-center gap-2 text-xs"><input type="checkbox" checked={quietHours.quietHoursEnabled} onChange={event => setQuietHours(value => ({ ...value, quietHoursEnabled: event.target.checked }))}/>Enable quiet-hours preference</label><div className="mt-2 grid grid-cols-2 gap-2"><label className="text-xs">From<input type="time" value={quietHours.quietStart} onChange={event => setQuietHours(value => ({ ...value, quietStart: event.target.value }))} className="mt-1 w-full rounded-lg border px-2 py-2"/></label><label className="text-xs">Until<input type="time" value={quietHours.quietEnd} onChange={event => setQuietHours(value => ({ ...value, quietEnd: event.target.value }))} className="mt-1 w-full rounded-lg border px-2 py-2"/></label></div><button type="button" disabled={preferencesSaving} onClick={saveQuietHours} className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">{preferencesSaving ? 'Saving…' : 'Save quiet hours'}</button><p className="mt-2 text-[10px] text-slate-500">Messages are still stored and visible; this preference is for notification quiet hours.</p></details>
        {user?.role === 'admin' && <section className="mt-4 rounded-xl border border-amber-200 bg-white p-3"><button type="button" onClick={() => reportQueueOpen ? setReportQueueOpen(false) : loadReportQueue()} className="w-full text-left text-sm font-semibold text-amber-900">{reportQueueLoading ? 'Loading reports…' : reportQueueOpen ? 'Hide reported messages' : 'Review reported messages'}</button>{reportQueueOpen && <div className="mt-3 space-y-2">{reportQueue.length ? reportQueue.map(item => <div key={item.id} className="rounded-lg border border-slate-200 p-2 text-xs"><p className="font-semibold">{item.reason}</p><p className="mt-1 text-slate-500">{item.status} · {timeLabel(item.createdAt)}</p><button type="button" disabled={item.status === 'reviewed'} onClick={() => reviewReport(item.id)} className="mt-2 rounded border border-amber-300 px-2 py-1 font-semibold disabled:opacity-40">{item.status === 'reviewed' ? 'Reviewed' : 'Review message'}</button></div>) : <p className="text-xs text-slate-500">No reported messages.</p>}</div>}{reviewedReport && <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs"><p className="font-bold">Audited review</p><p className="mt-2 whitespace-pre-wrap">{reviewedReport.messageBody}</p><p className="mt-2 text-slate-600">{reviewedReport.reason}</p><button type="button" onClick={() => setReviewedReport(null)} className="mt-2 underline">Close review</button></div>}</section>}
      </aside>
      <div className="flex min-h-[570px] min-w-0 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4"><div><h2 className="text-sm font-bold text-slate-900">{active ? active.studentName + ' · ' + active.parentName : 'Select a conversation'}</h2><p className="mt-1 text-xs text-slate-500">Plain-text messages · 2,000 characters maximum · 90-day retention</p></div>{active && <button type="button" onClick={toggleBlock} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">{active.isBlockedByMe ? 'Unblock conversation' : 'Block conversation'}</button>}</header>
        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 px-3 py-4 sm:px-5">
          {messages.length ? messages.map(message => <div key={message.id} className={'flex flex-col ' + (message.senderKind === 'staff' ? 'items-end' : 'items-start')}><div className={'max-w-[88%] rounded-2xl px-4 py-3 text-sm shadow-sm ' + (message.senderKind === 'staff' ? 'rounded-br-md bg-blue-700 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800')}><p className="whitespace-pre-wrap leading-6">{message.body}</p><div className="mt-1 flex items-center justify-between gap-4"><p className={'text-[10px] ' + (message.senderKind === 'staff' ? 'text-blue-100' : 'text-slate-400')}>{timeLabel(message.createdAt)}</p><button type="button" onClick={() => setReportingMessageId(current => current === message.id ? '' : message.id)} className={'text-[10px] underline ' + (message.senderKind === 'staff' ? 'text-blue-100' : 'text-slate-500')}>Report</button></div>{reportingMessageId === message.id && <form onSubmit={event => { event.preventDefault(); submitReport(message.id); }} className="mt-3 space-y-2 rounded-lg bg-white p-2 text-slate-800"><input required minLength={3} maxLength={200} value={reportReason} onChange={event => setReportReason(event.target.value)} placeholder="Reason for report" className="w-full rounded border px-2 py-1.5 text-xs"/><textarea maxLength={1000} value={reportDetails} onChange={event => setReportDetails(event.target.value)} placeholder="Additional details (optional)" className="w-full rounded border px-2 py-1.5 text-xs"/><button type="submit" disabled={reportSaving || !reportReason.trim()} className="rounded bg-red-700 px-2 py-1.5 text-xs font-semibold text-white">{reportSaving ? 'Submitting…' : 'Submit report'}</button></form>}</div></div>) : <div className="grid h-full place-items-center text-center"><div><MessageCircle className="mx-auto text-slate-300" size={36}/><p className="mt-3 text-sm font-semibold text-slate-700">{loading ? 'Loading messages…' : 'No conversation selected'}</p><p className="mt-1 text-xs text-slate-500">Choose a parent conversation to read and reply.</p></div></div>}
          <div ref={bottomRef}/>
        </div>
        <form onSubmit={send} className="flex items-end gap-2 border-t border-slate-200 bg-white p-3 sm:p-4">{active?.isBlocked ? <p className="flex-1 text-xs text-red-700">{active.isBlockedByMe ? 'You blocked this conversation. Unblock it to send messages.' : 'Messaging is blocked in this conversation.'}</p> : <textarea value={draft} onChange={event => setDraft(event.target.value)} maxLength={2000} rows={2} aria-label="Write a reply" placeholder="Write a reply…" className="min-w-0 flex-1 resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"/>}<div className="text-right"><p className="mb-1 text-[10px] text-slate-400">{draft.length}/2000</p><button type="submit" disabled={!draft.trim() || !conversationId || sending || draft.trim().length > 2000 || active?.isBlocked} className="grid h-10 w-10 place-items-center rounded-xl bg-blue-700 text-white disabled:opacity-50" aria-label="Send reply"><Send size={17}/></button></div></form>
      </div>
    </section>
  </main>;
}
