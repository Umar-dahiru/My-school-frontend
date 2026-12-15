import { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { fetchSchoolBrand, signInToSchool } from '../services/schoolApi.js';
import NextechSymbol from '../nextech-symbol.svg';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ schoolCode: '', email: '', password: '' });
  const [brand, setBrand] = useState({ schoolName: 'Nextech SMS', shortName: 'Nextech SMS', logo: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [brandError, setBrandError] = useState('');
  const [passwordUpdated, setPasswordUpdated] = useState(Boolean(location.state?.passwordUpdated));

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
        .catch(() => { if (active) setBrandError('School branding could not be loaded. Check the code or try again.'); });
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [form.schoolCode]);

  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    if (error) setError('');
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!form.schoolCode.trim()) return setError('Enter your school code to continue.');
    const email = form.email.trim();
    if (!email || !form.password) return setError('Enter your email address and password.');
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return setError('Enter a valid email address.');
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
            {brand.logo ? <img src={brand.logo} alt="" className="mx-auto mb-4 h-16 w-16 rounded-xl object-contain" /> : <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-[#0B2D6B] p-3"><img src={NextechSymbol} alt="NEXTECH" className="h-full w-full object-contain" /></div>}
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-nextech-600">Nextech SMS</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{brand.schoolName || brand.shortName}</h1>
            <p className="mt-2 text-sm text-slate-500">Sign in to your school workspace</p>
          </div>
          <form onSubmit={submit} noValidate className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">School code</span>
              <input name="schoolCode" value={form.schoolCode} onChange={update} autoComplete="organization" maxLength={40} required placeholder="e.g. NXT-ABC123" className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-900 outline-none transition focus:border-nextech-500 focus:ring-4 focus:ring-blue-100" />
              {brandError && <span className="mt-1 block text-xs text-amber-700">{brandError}</span>}
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Email address</span>
              <input name="email" type="email" value={form.email} onChange={update} autoComplete="username" maxLength={254} required placeholder="you@school.com" className="w-full rounded-xl border border-slate-300 px-3.5 py-3 outline-none transition focus:border-nextech-500 focus:ring-4 focus:ring-blue-100" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Password</span>
              <span className="flex overflow-hidden rounded-xl border border-slate-300 focus-within:border-nextech-500 focus-within:ring-4 focus-within:ring-blue-100">
                <input name="password" type={showPassword ? 'text' : 'password'} value={form.password} onChange={update} autoComplete="current-password" required placeholder="Enter your password" className="min-w-0 flex-1 px-3.5 py-3 outline-none" />
                <button type="button" onClick={() => setShowPassword((value) => !value)} className="px-3 text-sm font-medium text-nextech-700 hover:bg-blue-50">{showPassword ? 'Hide' : 'Show'}</button>
              </span>
            </label>
            {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"><span aria-hidden="true">!</span><span>{error}</span></div>}
            <div className="flex justify-end">
              <Link to="/forgot-password" className="text-sm font-semibold text-blue-700 hover:text-blue-900 hover:underline">Forgot your password?</Link>
            </div>
            <button disabled={busy} className="w-full rounded-xl bg-nextech-600 px-4 py-3 font-semibold text-white shadow-sm transition hover:bg-nextech-700 disabled:cursor-wait disabled:opacity-60">{busy ? <span className="inline-flex items-center justify-center gap-3"><span className="nextech-logo-orbit h-7 w-7"><img src={NextechSymbol} alt="" className="nextech-logo-pulse h-5 w-5 object-contain" /></span>Signing in securely…</span> : 'Sign in securely'}</button>
          </form>
          <p className="mt-6 text-center text-xs leading-5 text-slate-500">Use the school code and account details supplied by your school administrator.</p>
          <p className="mt-3 text-center text-sm text-slate-600">New school? <Link to="/register-school" className="font-semibold text-blue-700 hover:underline">Apply for registration</Link></p>
          <div className="mt-5 border-t border-slate-100 pt-4 text-center"><p className="text-xs font-medium uppercase tracking-[.14em] text-slate-400">Are you a parent?</p><Link to="/parent/signup" className="mt-2 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-4 py-2 text-sm font-semibold text-[#0B2D6B] transition hover:border-blue-200 hover:bg-blue-100"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M20 8v6m3-3h-6"/></svg>Open Parent Portal</Link></div>
        </section>
        <p className="mt-5 text-center text-xs text-slate-400">Nextech SMS · School management platform</p>
      </div>
      {passwordUpdated && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4" role="dialog" aria-modal="true" aria-labelledby="password-updated-title">
        <div className="w-full max-w-sm rounded-2xl bg-white p-7 text-center shadow-2xl">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-2xl text-emerald-700">✓</div>
          <h2 id="password-updated-title" className="mt-4 text-xl font-bold text-slate-900">Password updated</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Your password has been changed successfully. You can now sign in with your new password.</p>
          <button onClick={() => setPasswordUpdated(false)} className="mt-5 w-full rounded-xl bg-blue-700 px-4 py-3 font-semibold text-white hover:bg-blue-800">Continue to sign in</button>
        </div>
      </div>}
    </main>
  );
}
