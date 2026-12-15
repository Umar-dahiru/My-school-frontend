import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { resetSchoolPassword } from '../services/schoolApi.js';
import PasswordField, { getPasswordStrength } from '../components/PasswordField.jsx';

export default function SchoolPasswordReset() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [success, setSuccess] = useState(false);
  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMatch = confirm.length > 0 && password === confirm;

  async function submit(event) {
    event.preventDefault();
    const next = {};
    if (!token) next.token = 'This reset link is missing its security token. Request a new link.';
    if (strength.score < 3) next.password = 'Choose a stronger password using at least 12 characters, mixed case and a number.';
    if (password !== confirm) next.confirm = 'The passwords do not match yet.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await resetSchoolPassword(token, password);
      setSuccess(true);
      window.setTimeout(() => navigate('/login', { replace: true, state: { passwordUpdated: true, accountType: 'staff' } }), 1600);
    } catch (err) {
      setErrors({ form: err.message || 'This reset link is invalid or expired. Request a new one.' });
    } finally {
      setBusy(false);
    }
  }

  return <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-4 py-10">
    <div className="pointer-events-none absolute -left-24 top-0 h-80 w-80 rounded-full bg-blue-100/70 blur-3xl" />
    <div className="pointer-events-none absolute -bottom-28 -right-24 h-96 w-96 rounded-full bg-indigo-100/60 blur-3xl" />
    <section className="relative w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/70 sm:p-9">
      <Link to="/login" className="text-sm font-medium text-slate-500 transition hover:text-blue-700">← Back to sign in</Link>
      <div className="mt-7 grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-2xl text-blue-700">⌑</div>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-blue-700">Secure account recovery</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Create a new password</h1>
      <p className="mt-3 text-sm leading-6 text-slate-500">Choose a strong password you haven’t used before. Your new password must be at least 12 characters.</p>
      {!token ? <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700">This reset link is incomplete. Please request a new password reset link.</div> : <form onSubmit={submit} noValidate className="mt-7 space-y-5">
        <div>
          <PasswordField label="New password" id="new-school-password" value={password} onChange={e => {setPassword(e.target.value);setErrors(v=>({...v,password:'',form:''}));}} autoComplete="new-password" placeholder="Create a strong password" required minLength={12} showStrength />
          {errors.password && <p className="mt-2 text-xs font-medium text-red-600">{errors.password}</p>}
        </div>
        <div>
          <PasswordField label="Confirm new password" id="confirm-school-password" value={confirm} onChange={e => {setConfirm(e.target.value);setErrors(v=>({...v,confirm:'',form:''}));}} autoComplete="new-password" placeholder="Enter your password again" required minLength={12} />
          {confirm && <p className={`mt-2 text-xs font-medium ${passwordsMatch ? 'text-emerald-600' : 'text-slate-500'}`}>{passwordsMatch ? '✓ Passwords match' : 'Re-enter the same password to confirm'}</p>}
          {errors.confirm && <p className="mt-2 text-xs font-medium text-red-600">{errors.confirm}</p>}
        </div>
        {errors.form && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{errors.form}</div>}
        <button disabled={busy || !password || !confirm} className="w-full rounded-xl bg-blue-700 px-4 py-3.5 font-semibold text-white shadow-lg shadow-blue-700/15 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Updating password…' : 'Update password'}</button>
      </form>}
      <p className="mt-6 text-center text-xs text-slate-400">Your password is encrypted and protected by Nextech SMS.</p>
    </section>
    {success && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 px-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="password-success-title">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-3xl text-emerald-600">✓</div>
        <h2 id="password-success-title" className="mt-5 text-xl font-bold text-slate-900">Password changed successfully</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">Your new password is ready. Taking you to the school sign-in page…</p>
        <div className="mx-auto mt-5 h-1.5 w-32 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-full origin-left animate-pulse rounded-full bg-emerald-500" /></div>
      </div>
    </div>}
  </main>;
}
