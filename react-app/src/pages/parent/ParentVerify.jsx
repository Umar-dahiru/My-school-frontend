import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { parentApi } from '../../services/parentApi.js';
import { ParentAlert, ParentPrimaryButton, friendlyParentError } from '../../components/parent/ParentUi.jsx';

export default function ParentVerify() {
  const navigate = useNavigate(); const location = useLocation();
  const signup = (() => { try { return JSON.parse(sessionStorage.getItem('nextech_parent_signup') || '{}'); } catch { return {}; } })();
  const email = location.state?.email || signup.email || 'your email address';
  const phone = location.state?.phone || signup.phone || 'your phone number';
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false); const [resendBusy, setResendBusy] = useState(false);
  const refs = useRef([]);
  function change(index, value) {
    const digit = value.replace(/\D/g, '').slice(-1);
    setDigits((current) => { const next = [...current]; next[index] = digit; return next; });
    if (digit && index < 5) refs.current[index + 1]?.focus();
  }
  function keyDown(index, event) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) refs.current[index - 1]?.focus();
    if (event.key === 'ArrowLeft' && index > 0) refs.current[index - 1]?.focus();
    if (event.key === 'ArrowRight' && index < 5) refs.current[index + 1]?.focus();
  }
  function paste(event) {
    const value = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!value) return; event.preventDefault();
    setDigits(Array.from({ length: 6 }, (_, index) => value[index] || ''));
    refs.current[Math.min(value.length, 5)]?.focus();
  }
  async function resend() {
    setError(''); setNotice('');
    if (!String(email).includes('@')) return setError('Return to registration and enter your email address first.');
    setResendBusy(true);
    try { const result = await parentApi.resendVerification(email); setNotice(result.message || 'If the account is waiting for verification, a new code has been sent.'); }
    catch { setError('We could not send a new code. Please wait a moment and try again.'); }
    finally { setResendBusy(false); }
  }
  async function submit(event) {
    event.preventDefault(); setError('');
    const code = digits.join('');
    if (code.length !== 6) return setError('Enter all six digits from your verification message.');
    setBusy(true);
    try { const result = await parentApi.verifyAccount(email, code); if (!result.ok) throw new Error('That code is not valid. Check the code and try again.'); sessionStorage.removeItem('nextech_parent_signup'); navigate('/parent/login', { replace: true, state: { email } }); }
    catch (err) { setError(friendlyParentError(err, 'Verification failed. Please try again.')); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto flex min-h-[calc(100vh-130px)] max-w-6xl items-center justify-center px-4 py-10 sm:px-6">
    <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xl shadow-slate-200/60 sm:p-9">
      <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-blue-50 text-blue-700"><svg viewBox="0 0 24 24" fill="none" className="h-8 w-8" stroke="currentColor" strokeWidth="1.7"><path d="M12 3 19 6v5c0 4.5-2.8 8-7 10-4.2-2-7-5.5-7-10V6l7-3Z"/><path d="m9 12 2 2 4-4"/></svg></div>
      <p className="text-sm font-semibold text-blue-700">Account security</p><h1 className="mt-1 text-2xl font-bold text-slate-950">Verify your account</h1>
      <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-500">We sent a 6-digit verification code to your email address.<span className="mt-2 block font-medium text-slate-700">{email} · {phone}</span></p>
      {error && <div className="mt-5 text-left"><ParentAlert>{error}</ParentAlert></div>}
      {notice && <p className="mt-4 text-left text-base text-emerald-700" role="status">{notice}</p>}
      <form onSubmit={submit} noValidate className="mt-7">
        <div className="flex justify-center gap-2 sm:gap-3" onPaste={paste}>
          {digits.map((digit, index) => <input key={index} ref={(node) => { refs.current[index] = node; }} aria-label={'Verification digit ' + (index + 1)} inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'} maxLength={1} value={digit} onChange={(event) => change(index, event.target.value)} onKeyDown={(event) => keyDown(index, event)} className="h-12 w-10 rounded-xl border border-slate-300 bg-slate-50 text-center text-xl font-bold text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 sm:h-14 sm:w-12" />)}
        </div>
        <ParentPrimaryButton type="submit" disabled={busy} className="mt-7 w-full">{busy ? 'Verifying…' : 'Verify'}</ParentPrimaryButton>
      </form>
      <p className="mt-5 text-sm text-slate-500">Wrong details? <Link to="/parent/signup" className="font-semibold text-blue-700 hover:underline">Go back</Link></p>
      <p className="mt-3 text-base text-slate-600">The code expires after 10 minutes. You can request a new code below.</p>
      <button type="button" onClick={resend} disabled={resendBusy} className="mt-3 min-h-11 rounded-lg px-4 font-semibold text-blue-700 disabled:opacity-60">{resendBusy ? 'Sending…' : 'Resend verification code'}</button>
    </section>
  </main>;
}
