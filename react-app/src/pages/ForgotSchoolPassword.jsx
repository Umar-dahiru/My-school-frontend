import { useState } from 'react';
import { Link } from 'react-router-dom';
import { requestSchoolPasswordReset } from '../services/schoolApi.js';

export default function ForgotSchoolPassword() {
  const [schoolCode, setSchoolCode] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [requestFailed, setRequestFailed] = useState('');

  function validate() {
    const next = {};
    if (!schoolCode.trim()) next.schoolCode = 'Enter the school code provided by your school.';
    if (!email.trim()) next.email = 'Enter the email address linked to your account.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Enter a valid email address.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(event) {
    event.preventDefault();
    setRequestFailed('');
    if (!validate()) return;
    setBusy(true);
    try {
      await requestSchoolPasswordReset(schoolCode, email);
      setDialogOpen(true);
    } catch (err) {
      setRequestFailed(err.message || 'We could not process your request. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-4 py-10 sm:px-6">
    <div className="pointer-events-none absolute -left-28 -top-28 h-80 w-80 rounded-full bg-blue-100/70 blur-3xl" />
    <div className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-indigo-100/60 blur-3xl" />
    <div className="relative w-full max-w-md">
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/70 sm:p-9">
        <Link to="/login" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-blue-700"><span aria-hidden="true">←</span> Back to sign in</Link>
        <div className="mt-8">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-2xl text-blue-700">✉</div>
          <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-blue-700">Account recovery</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Forgot your password?</h1>
          <p className="mt-3 text-sm leading-6 text-slate-500">No worries. Enter your school code and the email address registered to your account. We’ll send you a secure link to create a new password.</p>
        </div>
        <form onSubmit={submit} noValidate className="mt-8 space-y-5">
          <div>
            <label htmlFor="recovery-school-code" className="mb-2 block text-sm font-semibold text-slate-700">School code</label>
            <input id="recovery-school-code" value={schoolCode} onChange={e => { setSchoolCode(e.target.value); setErrors(v => ({...v,schoolCode:''})); }} autoComplete="organization" placeholder="Enter your school code" aria-invalid={Boolean(errors.schoolCode)} aria-describedby={errors.schoolCode ? 'school-code-error' : undefined} className={`w-full rounded-xl border bg-white px-4 py-3.5 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 ${errors.schoolCode ? 'border-red-300' : 'border-slate-200'}`} />
            {errors.schoolCode && <p id="school-code-error" className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600"><span>!</span>{errors.schoolCode}</p>}
          </div>
          <div>
            <label htmlFor="recovery-email" className="mb-2 block text-sm font-semibold text-slate-700">Registered email address</label>
            <input id="recovery-email" type="email" value={email} onChange={e => { setEmail(e.target.value); setErrors(v => ({...v,email:''})); }} autoComplete="email" placeholder="name@example.com" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'recovery-email-error' : undefined} className={`w-full rounded-xl border bg-white px-4 py-3.5 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 ${errors.email ? 'border-red-300' : 'border-slate-200'}`} />
            {errors.email && <p id="recovery-email-error" className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600"><span>!</span>{errors.email}</p>}
          </div>
          {requestFailed && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{requestFailed}</div>}
          <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3.5 font-semibold text-white shadow-lg shadow-blue-700/15 transition hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60">{busy ? 'Sending secure link…' : 'Send password reset link'}{!busy && <span aria-hidden="true">→</span>}</button>
        </form>
        <p className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-500">For your security, we’ll show a confirmation message after your request. If an account matches the details, an email will be sent.</p>
      </section>
      <p className="mt-5 text-center text-xs text-slate-400">Nextech SMS · Secure account recovery</p>
    </div>
    {dialogOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 px-4 py-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="recovery-success-title">
      <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-2xl sm:p-8">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-3xl text-emerald-600"><span aria-hidden="true">✓</span></div>
        <h2 id="recovery-success-title" className="mt-5 text-xl font-bold text-slate-900">Check your email</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">If the details match an active account, we’ve sent a password reset link to your registered email address. Check your inbox, and your spam or junk folder too.</p>
        <button onClick={() => setDialogOpen(false)} className="mt-6 w-full rounded-xl bg-blue-700 px-4 py-3 font-semibold text-white transition hover:bg-blue-800">Got it</button>
        <p className="mt-3 text-xs text-slate-400">The reset link expires after 30 minutes.</p>
      </div>
    </div>}
  </main>;
}
