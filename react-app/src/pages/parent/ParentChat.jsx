import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { initialChatMessages, linkedSchools } from '../../data/parentMockData.js';
import { parentApi } from '../../services/parentApi.js';
import { ParentAlert, ParentModal, ParentPrimaryButton } from '../../components/parent/ParentUi.jsx';

function timeLabel(value) { return new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit' }).format(new Date(value)); }

export default function ParentChat() {
  const location = useLocation(); const navigate = useNavigate();
  const requestedSchoolId = location.state?.schoolId;
  const [schoolId, setSchoolId] = useState(requestedSchoolId || linkedSchools[0].id);
  const [messages, setMessages] = useState(initialChatMessages);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [showSchoolPicker, setShowSchoolPicker] = useState(!requestedSchoolId);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const school = useMemo(() => linkedSchools.find((item) => item.id === schoolId) || linkedSchools[0], [schoolId]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages]);
  async function send(event) {
    event.preventDefault(); const text = draft.trim(); if (!text || sending) return;
    setError(''); setSending(true);
    const message = { id: 'local_' + Date.now(), sender: 'parent', text, createdAt: new Date().toISOString() };
    try { await parentApi.sendMessage({ schoolId, text }); setMessages((current) => [...current, message]); setDraft(''); }
    catch (err) { setError(err.message || 'Message could not be sent.'); }
    finally { setSending(false); }
  }
  return <main className="mx-auto max-w-4xl px-3 py-5 sm:px-6 sm:py-8">
    <section className="flex h-[calc(100vh-180px)] min-h-[520px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5"><Link to="/parent/dashboard" aria-label="Back to parent dashboard" className="grid h-9 w-9 place-items-center rounded-lg text-lg text-slate-500 hover:bg-slate-100">←</Link><div className="grid h-10 w-10 place-items-center rounded-full bg-blue-100 font-bold text-blue-800">{school.adminName.split(' ').slice(-1)[0][0]}</div><div className="min-w-0 flex-1"><h1 className="truncate text-sm font-bold text-slate-900">{school.adminName}</h1><p className="truncate text-xs text-slate-500">{school.name} · School Admin</p></div><button onClick={() => setShowSchoolPicker(true)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Change school</button></header>
      <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/80 px-3 py-5 sm:px-5">
        <div className="mx-auto w-fit rounded-full bg-white px-3 py-1.5 text-[11px] font-medium text-slate-500 shadow-sm">Conversation with {school.name}</div>
        {messages.map((message) => <div key={message.id} className={'flex ' + (message.sender === 'parent' ? 'justify-end' : 'justify-start')}><div className={'max-w-[85%] rounded-2xl px-4 py-3 shadow-sm sm:max-w-[75%] ' + (message.sender === 'parent' ? 'rounded-br-md bg-blue-700 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800')}><p className="whitespace-pre-wrap text-sm leading-6">{message.text}</p><p className={'mt-1.5 text-right text-[10px] ' + (message.sender === 'parent' ? 'text-blue-100' : 'text-slate-400')}>{timeLabel(message.createdAt)}</p></div></div>)}
        <div ref={bottomRef} />
      </div>
      {error && <div className="px-4 pt-3"><ParentAlert>{error}</ParentAlert></div>}
      <form onSubmit={send} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 sm:p-4"><input value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Write a message" placeholder="Write a message…" className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100" /><ParentPrimaryButton type="submit" disabled={!draft.trim() || sending} className="px-4 py-3">{sending ? 'Sending…' : 'Send'}</ParentPrimaryButton></form>
    </section>
    <p className="mt-3 text-center text-xs text-slate-400">Demo conversation · Messages are not yet delivered to the school.</p>
    {showSchoolPicker && <ParentModal title="Select a school" description="Choose which school administrator you want to contact." onClose={() => { setShowSchoolPicker(false); if (!requestedSchoolId) navigate('/parent/dashboard', { replace: true }); }}><div className="space-y-2">{linkedSchools.map((item) => <button key={item.id} onClick={() => { setSchoolId(item.id); setShowSchoolPicker(false); }} className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left hover:border-blue-300 hover:bg-blue-50"><span><span className="block text-sm font-semibold text-slate-900">{item.name}</span><span className="mt-0.5 block text-xs text-slate-500">{item.adminName}</span></span><span className="text-blue-700">→</span></button>)}</div></ParentModal>}
  </main>;
}
