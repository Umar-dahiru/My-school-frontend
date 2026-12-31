import { useState } from 'react';
import { Link } from 'react-router-dom';
import { parentApi } from '../../services/parentApi.js';
import { ParentAlert, ParentField, ParentPageHeading, ParentPrimaryButton, friendlyParentError } from '../../components/parent/ParentUi.jsx';

export default function ParentForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError(''); setMessage('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      const result = await parentApi.requestPasswordReset(email);
      setMessage(result.message || 'If an active, verified parent account matches that email, a reset link will be sent shortly.');
    } catch (err) {
      setError(friendlyParentError(err, 'We could not process your request. Please try again later.'));
    } finally { setBusy(false); }
  }

  return <main className="mx-auto flex min-h-[calc(100vh-130px)] max-w-6xl items-center justify-center px-4 py-10 sm:px-6">
    <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-9">
      <Link to="/login" className="text-sm font-semibold text-blue-700 hover:underline">← Back to Parent Portal sign in</Link>
      <div className="mt-6"><ParentPageHeading eyebrow="Parent account security" title="Forgot your password?" description="Enter the verified email address on your Parent Portal account. We’ll send a secure reset link if an eligible account matches." /></div>
      {error && <div className="mt-5"><ParentAlert>{error}</ParentAlert></div>}
      {message && <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-800">{message}</p>}
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <ParentField label="Registered email address" name="email" type="email" value={email} onChange={event=>setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" />
        <ParentPrimaryButton type="submit" disabled={busy} className="w-full">{busy ? 'Contacting email provider…' : 'Send password reset link'}</ParentPrimaryButton>
      </form>
      <p className="mt-5 text-xs leading-5 text-slate-500">For security, the response does not reveal whether an email address has a parent account.</p>
    </section>
  </main>;
}
