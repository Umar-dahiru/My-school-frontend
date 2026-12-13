import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchSchoolBrand, signInToSchool, requestSchoolPasswordReset } from '../services/schoolApi.js';

export default function Login() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ schoolCode: '', email: '', password: '' });
  const [brand, setBrand] = useState({ schoolName: 'Nextech SMS', shortName: 'Nextech SMS', logo: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [brandError, setBrandError] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetNotice, setResetNotice] = useState('');

  useEffect(() => {
    const code = form.schoolCode.trim();
    if (!code) {
      setBrand({ schoolName: 'Nextech SMS', shortName: 'Nextech SMS', logo: '' });
      setBrandError('');
      return undefined;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      fetchSchoolBrand(code)
        .then((data) => { if (active) { setBrand(data); setBrandError(''); } })
        .catch((err) => { if (active) { setBrandError(err.message); } });
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [form.schoolCode]);

  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function requestReset() {
    setError('');
    setResetNotice('');
    if (!form.schoolCode.trim() || !form.email.trim()) {
      setError('Enter your school code and registered email address first.');
      return;
    }
    setResetBusy(true);
    try {
      const result = await requestSchoolPasswordReset(form.schoolCode, form.email);
      setResetNotice(result.message || 'If an active school account matches those details, a reset link will be sent shortly.');
    } catch (err) {
      setError(err.message || 'Unable to request a password reset link.');
    } finally {
      setResetBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!form.schoolCode.trim()) return setError('Enter your school code.');
    if (!form.email.trim() || !form.password) return setError('Enter your email address and password.');
    setBusy(true);
    try {
      await signInToSchool(form);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] w-full max-w-md flex-col justify-center">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8">
          <div className="mb-8 text-center">
            {brand.logo ? (
              <img src={brand.logo} alt="" className="mx-auto mb-4 h-16 w-16 rounded-xl object-contain" />
            ) : (
              <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-nextech-600 text-2xl font-bold text-white">N</div>
            )}
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-nextech-600">Nextech SMS</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{brand.schoolName || brand.shortName}</h1>
            <p className="mt-2 text-sm text-slate-500">Sign in to your school workspace</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">School code</span>
              <input name="schoolCode" value={form.schoolCode} onChange={update} autoComplete="organization" placeholder="e.g. NXT-ABC123" className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-900 outline-none transition focus:border-nextech-500 focus:ring-4 focus:ring-blue-100" required />
              {brandError && <span className="mt-1 block text-xs text-amber-700">School branding will load after a valid code is entered.</span>}
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Email address</span>
              <input name="email" type="email" value={form.email} onChange={update} autoComplete="username" placeholder="you@school.com" className="w-full rounded-xl border border-slate-300 px-3.5 py-3 outline-none transition focus:border-nextech-500 focus:ring-4 focus:ring-blue-100" required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Password</span>
              <span className="flex overflow-hidden rounded-xl border border-slate-300 focus-within:border-nextech-500 focus-within:ring-4 focus-within:ring-blue-100">
                <input name="password" type={showPassword ? 'text' : 'password'} value={form.password} onChange={update} autoComplete="current-password" placeholder="Enter your password" className="min-w-0 flex-1 px-3.5 py-3 outline-none" required />
                <button type="button" onClick={() => setShowPassword((value) => !value)} className="px-3 text-sm font-medium text-nextech-700 hover:bg-blue-50">{showPassword ? 'Hide' : 'Show'}</button>
              </span>
            </label>
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p>}
            <div className="flex justify-end">
              <button type="button" onClick={requestReset} disabled={resetBusy} className="text-sm font-semibold text-blue-700 hover:underline disabled:opacity-60">
                {resetBusy ? 'Requesting reset link…' : 'Forgot your password?'}
              </button>
            </div>
            {resetNotice && <p role="status" className="rounded-lg bg-blue-50 px-3 py-2.5 text-sm text-blue-800">{resetNotice}</p>}
            <button disabled={busy} className="w-full rounded-xl bg-nextech-600 px-4 py-3 font-semibold text-white shadow-sm transition hover:bg-nextech-700 disabled:cursor-wait disabled:opacity-60">
              {busy ? 'Signing in…' : 'Sign in securely'}
            </button>
          </form>
          <p className="mt-6 text-center text-xs leading-5 text-slate-500">Use the school code and account details supplied by your school administrator.</p><p className="mt-3 text-center text-sm text-slate-600">New school? <Link to="/register-school" className="font-semibold text-blue-700 hover:underline">Apply for registration</Link></p>
        </section>
        <p className="mt-5 text-center text-xs text-slate-400">Nextech SMS · School management platform</p>
      </div>
    </main>
  );
}
