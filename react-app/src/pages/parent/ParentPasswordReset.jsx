import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { parentApi } from '../../services/parentApi.js';
import { ParentAlert, ParentPageHeading, ParentPrimaryButton, friendlyParentError } from '../../components/parent/ParentUi.jsx';
import PasswordField from '../../components/PasswordField.jsx';

export default function ParentPasswordReset() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  async function submit(event) {
    event.preventDefault(); setError('');
    if (!token) return setError('This reset link is incomplete. Request a new one.');
    if (password.length < 12) return setError('Use at least 12 characters.');
    if (password !== confirm) return setError('The passwords do not match.');
    setBusy(true);
    try {
      await parentApi.resetPassword(token, password);
      setSuccess(true);
      window.setTimeout(() => navigate('/login', { replace: true, state: { passwordUpdated: true } }), 1600);
    } catch (err) { setError(friendlyParentError(err, 'This reset link is invalid or expired. Request a new one.')); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto flex min-h-[calc(100vh-130px)] max-w-6xl items-center justify-center px-4 py-10 sm:px-6">
    <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-9">
      <Link to="/login" className="text-sm font-semibold text-blue-700 hover:underline">← Parent Portal sign in</Link>
      <div className="mt-6"><ParentPageHeading eyebrow="Secure account recovery" title="Create a new password" description="Choose a new password of at least 12 characters. Your reset link can only be used once and expires after 30 minutes." /></div>
      {!token && <div className="mt-5"><ParentAlert>This reset link is missing its security token. Request a new link.</ParentAlert></div>}
      {error && <div className="mt-5"><ParentAlert>{error}</ParentAlert></div>}
      {success && <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">Your password has been changed. Returning to Parent Portal…</p>}
      {token && !success && <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <PasswordField label="New password" name="newPassword" value={password} onChange={event=>setPassword(event.target.value)} autoComplete="new-password" placeholder="At least 12 characters" minLength={12} required showStrength />
        <PasswordField label="Confirm new password" name="confirmPassword" value={confirm} onChange={event=>setConfirm(event.target.value)} autoComplete="new-password" placeholder="Enter the password again" minLength={12} required />
        <ParentPrimaryButton type="submit" disabled={busy} className="w-full">{busy ? 'Updating password…' : 'Update password'}</ParentPrimaryButton>
      </form>}
    </section>
  </main>;
}
