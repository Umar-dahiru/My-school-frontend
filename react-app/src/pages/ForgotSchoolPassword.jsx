import { useState } from 'react';
import { Link } from 'react-router-dom';
import { requestSchoolPasswordReset } from '../services/schoolApi.js';
import NextechSymbol from '../nextech-symbol.svg';

function StatusMark({ success }) {
  return <div className={`nextech-status-icon mx-auto grid h-[68px] w-[68px] place-items-center rounded-full ${success ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
    {success ? <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg> : <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 8v5m0 4h.01"/><circle cx="12" cy="12" r="9"/></svg>}
  </div>;
}

export default function ForgotSchoolPassword() {
  const [schoolCode, setSchoolCode] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null);

  function validate() {
    const next = {};
    if (!schoolCode.trim()) next.schoolCode = 'Enter the school code provided by your school.';
    if (!email.trim()) next.email = 'Enter the email address linked to your account.';
    else if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email.trim())) next.email = 'Enter a valid email address.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(event) {
    event.preventDefault();
    if (!validate()) return;
    setDialog(null);
    setBusy(true);
    try {
      const result = await requestSchoolPasswordReset(schoolCode, email);
      if (result?.deliveryAccepted !== true) {
        throw new Error('We could not confirm that the email provider accepted your reset email. Check your details and try again shortly.');
      }
      setDialog({ type: 'success', title: 'Email accepted', message: 'Brevo accepted your password reset email. Check your inbox, and also check your Spam or Junk folder. The secure link expires in 30 minutes.' });
    } catch (err) {
      setDialog({ type: 'error', title: 'Email not sent', message: err.message || 'We could not send your reset email. Please try again in a few minutes.' });
    } finally {
      setBusy(false);
    }
  }

  return <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F3F4F6] px-4 py-10 sm:px-6">
    <div className="pointer-events-none absolute -left-28 -top-28 h-80 w-80 rounded-full bg-blue-100/70 blur-3xl"/>
    <div className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-sky-100/60 blur-3xl"/>
    <div className="relative w-full max-w-md">
      <section className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-xl shadow-[#0B2D6B]/10 sm:p-9">
        <Link to="/login" className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B2D6B] transition hover:text-[#2563EB]">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6M9 12h11"/></svg>
          Back to sign in
        </Link>
        <div className="mt-7 flex items-center gap-3">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#0B2D6B] p-2.5">
            <img src={NextechSymbol} alt="NEXTECH" className="nextech-logo-pulse h-full w-full object-contain"/>
          </div>
          <div><p className="nextech-heading text-sm font-bold tracking-[.16em] text-[#0B2D6B]">NEXTECH</p><p className="text-xs text-slate-500">Innovation. Progress. Together.</p></div>
        </div>
        <div className="mt-7">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-[#2563EB]">Account recovery</p>
          <h1 className="nextech-heading mt-2 text-[28px] font-bold tracking-tight text-[#0B2D6B]">Reset your password</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">Enter your school code and registered email. We’ll request a secure password reset link for your account.</p>
        </div>
        <form onSubmit={submit} noValidate className="mt-7 space-y-5">
          <div>
            <label htmlFor="recovery-school-code" className="mb-2 block text-sm font-semibold text-slate-700">School code</label>
            <input id="recovery-school-code" value={schoolCode} onChange={e => {setSchoolCode(e.target.value);setErrors(v=>({...v,schoolCode:''}));}} autoComplete="organization" placeholder="Enter your school code" aria-invalid={Boolean(errors.schoolCode)} className={`w-full rounded-xl border bg-white px-4 py-3.5 text-slate-900 outline-none transition focus:border-[#2563EB] focus:ring-4 focus:ring-blue-100 ${errors.schoolCode?'border-red-300':'border-slate-200'}`}/>
            {errors.schoolCode && <p className="mt-2 text-xs font-medium text-red-600">{errors.schoolCode}</p>}
          </div>
          <div>
            <label htmlFor="recovery-email" className="mb-2 block text-sm font-semibold text-slate-700">Registered email address</label>
            <input id="recovery-email" type="email" value={email} onChange={e=>{setEmail(e.target.value);setErrors(v=>({...v,email:''}));}} autoComplete="email" placeholder="name@example.com" aria-invalid={Boolean(errors.email)} className={`w-full rounded-xl border bg-white px-4 py-3.5 text-slate-900 outline-none transition focus:border-[#2563EB] focus:ring-4 focus:ring-blue-100 ${errors.email?'border-red-300':'border-slate-200'}`}/>
            {errors.email && <p className="mt-2 text-xs font-medium text-red-600">{errors.email}</p>}
          </div>
          <button disabled={busy} className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-xl bg-[#2563EB] px-4 py-3.5 font-semibold text-white shadow-lg shadow-blue-700/15 transition hover:bg-[#0B2D6B] disabled:cursor-wait disabled:opacity-80">
            {busy ? <><span className="nextech-logo-orbit h-7 w-7"><img src={NextechSymbol} alt="" className="nextech-logo-pulse h-5 w-5 object-contain"/></span><span>Contacting email provider…</span></> : <>Send password reset link<svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></>}
          </button>
        </form>
        <div className="mt-6 flex gap-3 rounded-xl bg-[#F3F4F6] p-4">
          <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></svg>
          <p className="text-xs leading-5 text-slate-600">We only show a delivery-success message after the email provider confirms that it accepted the reset email. Check your inbox and Spam or Junk folder.</p>
        </div>
      </section>
      <p className="mt-5 text-center text-xs text-slate-500">NEXTECH SMS · Secure account recovery</p>
    </div>
    {dialog && <div className="nextech-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-[#071B3D]/65 px-4 py-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="recovery-dialog-title">
      <div className="nextech-modal-enter w-full max-w-sm rounded-[28px] border border-white/70 bg-white p-7 text-center shadow-2xl sm:p-8">
        <StatusMark success={dialog.type==='success'}/>
        <p className={`mt-5 text-xs font-bold uppercase tracking-[.18em] ${dialog.type==='success'?'text-emerald-600':'text-red-600'}`}>{dialog.type==='success'?'Delivery confirmed':'Delivery issue'}</p>
        <h2 id="recovery-dialog-title" className="nextech-heading mt-2 text-2xl font-bold text-[#0B2D6B]">{dialog.title}</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">{dialog.message}</p>
        <button onClick={()=>setDialog(null)} className={`mt-7 w-full rounded-xl px-4 py-3 font-semibold text-white transition ${dialog.type==='success'?'bg-[#2563EB] hover:bg-[#0B2D6B]':'bg-[#0B2D6B] hover:bg-[#2563EB]'}`}>{dialog.type==='success'?'Return to sign in':'Try again'}</button>
        {dialog.type==='success' && <p className="mt-3 text-xs text-slate-400">Your reset link is valid for 30 minutes.</p>}
      </div>
    </div>}
  </main>;
}
