import { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { chooseSchool, fetchSchoolBrand, signInToSchool } from '../services/schoolApi.js';
import { setSession, token } from '../../../js/api.js';
import { parentApi } from '../services/parentApi.js';
import PasswordField from '../components/PasswordField.jsx';
const NextechSymbol = '/brand/symbol-color.svg';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [accountType, setAccountType] = useState(location.state?.accountType === 'staff' ? 'staff' : 'parent');
  const [form, setForm] = useState({ identifier: location.state?.email || '', email: location.state?.email || '', password: '' });
  const [schoolSelection, setSchoolSelection] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(location.state?.sessionExpired ? 'Your Parent Portal session has expired. Sign in again to continue.' : '');
  const [notice, setNotice] = useState(location.state?.message || '');
  const [passwordUpdated, setPasswordUpdated] = useState(Boolean(location.state?.passwordUpdated));

  useEffect(() => {
    if (token()) navigate('/dashboard', { replace: true });
  }, [navigate]);

  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    if (error) setError('');
  }

  function chooseType(type) {
    setAccountType(type);
    setError('');
    setSchoolSelection(null);
    setForm((current) => ({ ...current, password: '' }));
  }

  async function finishSchoolLogin(user) {
    try {
      const brand = await fetchSchoolBrand(user.schoolCode);
      setSession(token(), {
        ...user,
        schoolLogo: brand.logo || '',
        schoolShortName: brand.shortName || brand.schoolName || user.schoolName,
      });
    } catch {
      // Authentication is already complete; branding lookup must not block entry.
    }
    const destination = location.state?.from;
    const returnPath = destination?.pathname
      ? destination.pathname + (destination.search || '') + (destination.hash || '')
      : '/dashboard';
    navigate(returnPath, { replace: true, state: undefined });
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    const isParentAccount = accountType === 'parent';
    const identifier = isParentAccount ? form.email.trim() : form.identifier.trim();
    if (!identifier || !form.password) {
      return setError(isParentAccount ? 'Enter your email address and password.' : 'Enter your email or phone number and password.');
    }
    if (isParentAccount && !/^\S+@\S+\.\S+$/.test(identifier)) {
      return setError('Enter a valid email address.');
    }
    setBusy(true);
    try {
      if (isParentAccount) {
        const result = await parentApi.login(identifier, form.password);
        sessionStorage.setItem('nextech_parent_session', JSON.stringify({ token: result.token, user: result.user }));
        const destination = location.state?.from;
        const returnPath = destination?.pathname
          ? destination.pathname + (destination.search || '') + (destination.hash || '')
          : '/parent/dashboard';
        navigate(returnPath, { replace: true, state: undefined });
      } else {
        const result = await signInToSchool({ identifier, password: form.password });
        if (result.requiresSchoolSelection) setSchoolSelection(result);
        else if (result.token && result.user) await finishSchoolLogin(result.user);
        else setError('Invalid email or password.');
      }
    } catch (err) {
      setError(isParentAccount ? (err.message || 'Unable to sign in. Please try again.') : 'Invalid email or password.');
    } finally {
      setBusy(false);
    }
  }

  async function selectSchool(membershipId) {
    if (!schoolSelection?.challengeToken) return;
    setBusy(true);
    setError('');
    try {
      const user = await chooseSchool(schoolSelection.challengeToken, membershipId);
      await finishSchoolLogin(user);
    } catch {
      setSchoolSelection(null);
      setError('Invalid email or password.');
    } finally {
      setBusy(false);
    }
  }

  if (token()) return null;

  const isParent = accountType === 'parent';

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] w-full max-w-md flex-col justify-center">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8">
          <div className="mb-7 text-center">
            <img src="/brand/logo-no-tagline-color.svg" alt="NEXTECH" className="mx-auto mb-4 h-auto w-56 max-w-full object-contain" />
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-nextech-600">SCHOOL MANAGEMENT SYSTEM</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{isParent ? 'Parent Portal' : 'Sign in to NEXTECH SMS'}</h1>
            <p className="mt-2 text-sm text-slate-500">{isParent ? 'Sign in to stay connected with your children’s school.' : 'Sign in to your school workspace'}</p>
          </div>

          <div className="mb-7 grid grid-cols-2 rounded-xl bg-slate-100 p-1" role="group" aria-label="Choose account type">
            <button type="button" onClick={() => chooseType('staff')} aria-pressed={!isParent} className={'rounded-lg px-3 py-2.5 text-sm font-semibold transition ' + (!isParent ? 'bg-white text-[#0B2D6B] shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800')}>Staff</button>
            <button type="button" onClick={() => chooseType('parent')} aria-pressed={isParent} className={'rounded-lg px-3 py-2.5 text-sm font-semibold transition ' + (isParent ? 'bg-white text-[#0B2D6B] shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800')}>Parents</button>
          </div>

          {schoolSelection ? (
            <div className="space-y-3" aria-label="Choose your school">
              <h2 className="text-base font-semibold text-slate-900">Choose your school</h2>
              <p className="text-sm text-slate-500">Your password was verified. Select the school workspace you want to enter.</p>
              {schoolSelection.schools.map((school) => (
                <button key={school.membershipId} type="button" disabled={busy} onClick={() => selectSchool(school.membershipId)} className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left font-semibold text-slate-800 transition hover:border-blue-400 hover:bg-blue-50 disabled:opacity-60">
                  <span>{school.schoolName}</span><span aria-hidden="true">→</span>
                </button>
              ))}
              <button type="button" onClick={() => { setSchoolSelection(null); setForm((current) => ({ ...current, password: '' })); }} className="w-full rounded-xl px-4 py-2 text-sm font-semibold text-slate-500 hover:bg-slate-100">Use a different account</button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">{isParent ? 'Email address' : 'Email address or phone number'}</span>
                <input name={isParent ? 'email' : 'identifier'} type={isParent ? 'email' : 'text'} value={isParent ? form.email : form.identifier} onChange={update} autoComplete="username" maxLength={254} required placeholder={isParent ? 'you@example.com' : 'you@example.com or 0803...'} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 outline-none transition focus:border-nextech-500 focus:ring-4 focus:ring-blue-100" />
              </label>
            <PasswordField label="Password" name="password" value={form.password} onChange={update} autoComplete="current-password" placeholder="Enter your password" required />
            {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"><span aria-hidden="true">!</span><span>{error}</span></div>}
            <div className="flex justify-end">
              <Link to={isParent ? '/parent/forgot-password' : '/forgot-password'} className="text-sm font-semibold text-blue-700 hover:text-blue-900 hover:underline">Forgot your password?</Link>
            </div>
            <button disabled={busy} className="w-full rounded-xl bg-nextech-600 px-4 py-3 font-semibold text-white shadow-sm transition hover:bg-nextech-700 disabled:cursor-wait disabled:opacity-60">{busy ? <span className="inline-flex items-center justify-center gap-3"><span className="nextech-logo-orbit h-7 w-7"><img src={NextechSymbol} alt="" className="nextech-logo-pulse h-5 w-5 object-contain" /></span>Signing in securely…</span> : 'Sign in securely'}</button>
            </form>
          )}
          {!schoolSelection && (isParent ? (
            <p className="mt-6 text-center text-sm text-slate-600">New to the Parent Portal? <Link to="/parent/signup" className="font-semibold text-blue-700 hover:underline">Create an account</Link></p>
          ) : (
            <>
              <p className="mt-6 text-center text-xs leading-5 text-slate-500">Use the email address or Nigerian mobile number registered with your school.</p>
              <p className="mt-3 text-center text-sm text-slate-600">New school? <Link to="/register-school" className="font-semibold text-blue-700 hover:underline">Apply for registration</Link></p>
            </>
          ))}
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
