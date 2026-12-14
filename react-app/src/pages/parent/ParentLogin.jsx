import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { parentApi } from '../../services/parentApi.js';
import { ParentAlert, ParentField, ParentPageHeading, ParentPrimaryButton } from '../../components/parent/ParentUi.jsx';

export default function ParentLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: location.state?.email || '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!form.email.trim() || !form.password) return setError('Enter your email address and password.');
    setBusy(true);
    try {
      const result = await parentApi.login(form.email.trim(), form.password);
      sessionStorage.setItem('nextech_parent_session', JSON.stringify({ token: result.token, user: result.user }));
      navigate('/parent/link', { replace: true });
    } catch (err) {
      setError(err.message || 'We could not sign you in. Check your details and try again.');
    } finally {
      setBusy(false);
    }
  }
  return <main className="mx-auto flex min-h-[calc(100vh-130px)] max-w-6xl items-center justify-center px-4 py-10 sm:px-6">
    <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-9">
      <ParentPageHeading eyebrow="Parent Portal" title="Welcome back" description="Sign in to continue to your family's school updates." />
      {error && <div className="mb-5"><ParentAlert>{error}</ParentAlert></div>}
      <form onSubmit={submit} noValidate className="space-y-4">
        <ParentField label="Email address" name="email" type="email" value={form.email} onChange={update} placeholder="you@example.com" autoComplete="email" />
        <ParentField label="Password" name="password" type="password" value={form.password} onChange={update} placeholder="Enter your password" autoComplete="current-password" />
        <div className="text-right"><Link to="/parent/forgot-password" className="text-sm font-semibold text-blue-700 hover:underline">Forgot your password?</Link></div>
        <ParentPrimaryButton type="submit" disabled={busy} className="w-full">{busy ? 'Signing in…' : 'Sign in'}</ParentPrimaryButton>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">New to the Parent Portal? <Link to="/parent/signup" className="font-semibold text-blue-700 hover:underline">Create an account</Link></p>
    </section>
  </main>;
}
