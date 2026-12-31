import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { parentApi } from '../../services/parentApi.js';
import { ParentAlert, ParentField, ParentPageHeading, ParentPrimaryButton, friendlyParentError } from '../../components/parent/ParentUi.jsx';
import PasswordField from '../../components/PasswordField.jsx';

export default function ParentSignup() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  async function submit(event) {
    event.preventDefault(); setError('');
    if (!form.fullName.trim() || !form.email.trim() || !form.phone.trim() || !form.password) return setError('Complete all four fields to create your parent account.');
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setError('Enter a valid email address.');
    if (form.password.length < 12) return setError('Use a password with at least 12 characters.');
    setBusy(true);
    try { await parentApi.createAccount(form); sessionStorage.setItem('nextech_parent_signup', JSON.stringify({ email: form.email, phone: form.phone })); navigate('/parent/verify', { state: { email: form.email, phone: form.phone } }); }
    catch (err) { setError(friendlyParentError(err, 'We could not create your account. Please try again.')); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto flex min-h-[calc(100vh-130px)] max-w-6xl items-center justify-center px-4 py-10 sm:px-6">
    <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-9">
      <ParentPageHeading eyebrow="Parent account" title="Create your account" description="One account keeps your children’s school updates and conversations together." />
      {error && <div className="mb-5"><ParentAlert>{error}</ParentAlert></div>}
      <form onSubmit={submit} noValidate className="space-y-4">
        <ParentField label="Full name" name="fullName" value={form.fullName} onChange={update} placeholder="Enter your full name" autoComplete="name" />
        <ParentField label="Email address" name="email" type="email" value={form.email} onChange={update} placeholder="you@example.com" autoComplete="email" />
        <ParentField label="Phone number" name="phone" type="tel" value={form.phone} onChange={update} placeholder="+234 800 000 0000" autoComplete="tel" />
        <PasswordField label="Password" name="password" value={form.password} onChange={update} placeholder="At least 12 characters" autoComplete="new-password" minLength={12} required showStrength />
        <ParentPrimaryButton type="submit" disabled={busy} className="w-full">{busy ? 'Creating account…' : 'Create Account'}</ParentPrimaryButton>
      </form>
      <p className="mt-4 text-center text-sm"><Link to="/parent/forgot-password" className="font-semibold text-blue-700 hover:underline">Forgot your password?</Link></p>
      <p className="mt-6 text-center text-sm text-slate-600">Already have an account? <Link to="/login" className="font-semibold text-blue-700 hover:underline">Sign in</Link></p>
      <p className="mt-5 text-center text-xs leading-5 text-slate-400">By continuing, you agree to use this portal for school-related communication.</p>
    </section>
  </main>;
}
