import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParentSchoolChatRealtime } from '../hooks/useParentSchoolChatRealtime.js';
import { MessageCircle, Send } from 'lucide-react';
import { get, post, savedUser } from '../../../js/api.js';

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
  const bottomRef = useRef(null);
  const active = conversations.find(item => item.id === conversationId);
  const getRealtimeToken = useCallback(() => post('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/realtime-token'), [schoolId, conversationId]);
  const fetchRealtimeMessages = useCallback(() => get('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(conversationId) + '/messages'), [schoolId, conversationId]);
  useParentSchoolChatRealtime({ schoolId, conversationId, getToken: getRealtimeToken, fetchMessages: fetchRealtimeMessages, setMessages });

  async function loadConversations(selectFirst = false) {
    const result = await get('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations');
    const rows = result.data || [];
    setConversations(rows);
    const selected = selectFirst || !rows.some(item => item.id === conversationId) ? rows[0]?.id || '' : conversationId;
    setConversationId(selected);
    if (selected) setMessages((await get('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(selected) + '/messages')).data || []);
    else setMessages([]);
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
    try { setMessages((await get('/parent-school-chat/schools/' + encodeURIComponent(schoolId) + '/conversations/' + encodeURIComponent(id) + '/messages')).data || []); }
    catch (err) { setError(err.message || 'Unable to load this conversation.'); }
  }

  async function send(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || body.length > 2000 || !conversationId || sending) return;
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
    <section className="grid min-h-[570px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="border-b border-slate-200 bg-slate-50 p-4 md:border-b-0 md:border-r">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold text-slate-800">Conversations</h2><span className="text-xs text-slate-500">{conversations.length}</span></div>
        {loading ? <p className="text-sm text-slate-500">Loading…</p> : conversations.length ? <div className="space-y-2">{conversations.map(item => <button key={item.id} type="button" onClick={() => openConversation(item.id)} className={'w-full rounded-xl border p-3 text-left ' + (conversationId === item.id ? 'border-blue-300 bg-blue-50' : 'border-slate-200 bg-white hover:bg-slate-100')}><p className="text-sm font-semibold text-slate-900">{item.studentName}</p><p className="mt-0.5 text-xs text-slate-500">{item.parentName} · {item.recipientKind === 'office' ? 'School office' : 'Class teacher'}</p><p className="mt-2 truncate text-xs text-slate-500">{item.lastMessage || 'No messages yet'}</p></button>)}</div> : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">No parent conversations yet.</p>}
      </aside>
      <div className="flex min-h-[570px] min-w-0 flex-col">
        <header className="border-b border-slate-200 px-4 py-4"><h2 className="text-sm font-bold text-slate-900">{active ? active.studentName + ' · ' + active.parentName : 'Select a conversation'}</h2><p className="mt-1 text-xs text-slate-500">Plain-text messages · 2,000 characters maximum · 90-day retention</p></header>
        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 px-3 py-4 sm:px-5">
          {messages.length ? messages.map(message => <div key={message.id} className={'flex ' + (message.senderKind === 'staff' ? 'justify-end' : 'justify-start')}><div className={'max-w-[88%] rounded-2xl px-4 py-3 text-sm shadow-sm ' + (message.senderKind === 'staff' ? 'rounded-br-md bg-blue-700 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800')}><p className="whitespace-pre-wrap leading-6">{message.body}</p><p className={'mt-1 text-right text-[10px] ' + (message.senderKind === 'staff' ? 'text-blue-100' : 'text-slate-400')}>{timeLabel(message.createdAt)}</p></div></div>) : <div className="grid h-full place-items-center text-center"><div><MessageCircle className="mx-auto text-slate-300" size={36}/><p className="mt-3 text-sm font-semibold text-slate-700">{loading ? 'Loading messages…' : 'No conversation selected'}</p><p className="mt-1 text-xs text-slate-500">Choose a parent conversation to read and reply.</p></div></div>}
          <div ref={bottomRef}/>
        </div>
        <form onSubmit={send} className="flex items-end gap-2 border-t border-slate-200 bg-white p-3 sm:p-4"><textarea value={draft} onChange={event => setDraft(event.target.value)} maxLength={2000} rows={2} aria-label="Write a reply" placeholder="Write a reply…" className="min-w-0 flex-1 resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"/><div className="text-right"><p className="mb-1 text-[10px] text-slate-400">{draft.length}/2000</p><button type="submit" disabled={!draft.trim() || !conversationId || sending || draft.trim().length > 2000} className="grid h-10 w-10 place-items-center rounded-xl bg-blue-700 text-white disabled:opacity-50" aria-label="Send reply"><Send size={17}/></button></div></form>
      </div>
    </section>
  </main>;
}
