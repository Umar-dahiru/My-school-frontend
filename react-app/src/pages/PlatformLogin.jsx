import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { platformSignIn, requestPlatformPasswordReset } from '../services/platformApi.js';

export default function PlatformLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function requestReset() {
    if (!email.trim()) {
      setError('Enter your platform administrator email address first.');
      setNotice('');
      return;
    }
    setResetBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await requestPlatformPasswordReset(email);
      setNotice(result.message || 'If an active platform administrator account matches that email, a reset link will be sent shortly.');
    } catch (err) {
      setError(err.message || 'Unable to request a reset link.');
    } finally {
      setResetBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await platformSignIn(email, password);
      navigate('/platform', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10">
    <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-white p-7 shadow-2xl">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-700">Nextech SMS</p>
      <h1 className="mt-3 text-2xl font-bold text-slate-900">Platform administration</h1>
      <p className="mt-2 text-sm text-slate-500">Sign in with an authorised platform administrator account.</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <label className="block text-sm font-medium text-slate-700">Email address
          <input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Password
          <input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">{notice}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-blue-700 px-4 py-3 font-semibold text-white hover:bg-blue-800 disabled:opacity-60">{busy ? 'Signing in…' : 'Sign in securely'}</button>
      </form>
      <div className="mt-4 text-center">
        <button type="button" onClick={requestReset} disabled={resetBusy} className="text-sm font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-60">
          {resetBusy ? 'Requesting reset link…' : 'Forgot your password?'}
        </button>
      </div>
      <p className="mt-6 text-center text-xs text-slate-400">Restricted access · Nextech platform operations</p>
    </section>
  </main>;
}
