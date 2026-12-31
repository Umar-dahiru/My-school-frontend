import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ParentPageHeading } from '../../components/parent/ParentUi.jsx';
import { parentApi } from '../../services/parentApi.js';
import ProfilePhotoManager from '../../components/ProfilePhotoManager.jsx';

function readUser() {
  try { return JSON.parse(sessionStorage.getItem('nextech_parent_session') || 'null')?.user || {}; }
  catch { return {}; }
}

function safeError(error, fallback) {
  const message = String(error?.message || '');
  return !message || /\b(?:HTTP|SQLSTATE|internal server|stack trace)\b/i.test(message) ? fallback : message;
}

export default function ParentAccountPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState(readUser);
  const [schools, setSchools] = useState([]);
  const [schoolId, setSchoolId] = useState('');
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [phoneForm, setPhoneForm] = useState({ currentPassword: '', phone: user.phone || '' });
  const [emailForm, setEmailForm] = useState({ currentPassword: '', newEmail: '', code: '' });
  const [emailCodeSent, setEmailCodeSent] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    parentApi.getSchoolLinks().then(result => {
      if (!active) return;
      const approved = (result.data || []).filter(item => item.status === 'approved');
      setSchools(approved);
      if (approved[0]) setSchoolId(approved[0].schoolId);
    }).catch(() => {
      if (active) setError('We could not load your school profile settings. Please try again.');
    });
    return () => { active = false; };
  }, []);

  function updateSession(patch) {
    const session = JSON.parse(sessionStorage.getItem('nextech_parent_session') || 'null');
    const next = { ...session, user: { ...(session?.user || {}), ...patch } };
    sessionStorage.setItem('nextech_parent_session', JSON.stringify(next));
    setUser(next.user);
  }

  async function changePassword(event) {
    event.preventDefault();
    setError(''); setNotice('');
    if (passwordForm.newPassword !== passwordForm.confirmPassword) return setError('The new passwords do not match.');
    if (passwordForm.newPassword.length < 12) return setError('Use at least 12 characters for the new password.');
    setBusy('password');
    try {
      await parentApi.changePassword(passwordForm.currentPassword, passwordForm.newPassword);
      sessionStorage.removeItem('nextech_parent_session');
      setNotice('Your password has been changed. Please sign in again with the new password.');
      navigate('/parent/login', { replace: true, state: { accountType: 'parent', message: 'Your password has been changed. Sign in with your new password.' } });
    } catch (cause) {
      setError(safeError(cause, 'We could not change your password. Please try again.'));
    } finally { setBusy(''); }
  }

  async function updatePhone(event) {
    event.preventDefault();
    setError(''); setNotice(''); setBusy('phone');
    try {
      const result = await parentApi.updatePhone(phoneForm.currentPassword, phoneForm.phone.trim());
      updateSession({ phone: result.phone });
      setPhoneForm(current => ({ ...current, currentPassword: '' }));
      setNotice('Your phone number has been updated.');
    } catch (cause) {
      setError(safeError(cause, 'We could not update your phone number. Please try again.'));
    } finally { setBusy(''); }
  }

  async function requestEmailChange(event) {
    event.preventDefault();
    setError(''); setNotice(''); setBusy('email');
    try {
      const result = await parentApi.requestEmailChange(emailForm.currentPassword, emailForm.newEmail.trim());
      setEmailCodeSent(true);
      setNotice(result.message || 'A verification code has been sent to your new email address.');
    } catch (cause) {
      setError(safeError(cause, 'We could not send the email verification code. Please try again.'));
    } finally { setBusy(''); }
  }

  async function confirmEmailChange(event) {
    event.preventDefault();
    setError(''); setNotice(''); setBusy('verify-email');
    try {
      const result = await parentApi.confirmEmailChange(emailForm.code.trim());
      updateSession({ email: result.email });
      setEmailForm({ currentPassword: '', newEmail: '', code: '' });
      setEmailCodeSent(false);
      setNotice('Your email address has been updated.');
    } catch (cause) {
      setError(safeError(cause, 'We could not verify the new email address. Please try again.'));
    } finally { setBusy(''); }
  }

  async function signOut() {
    setBusy('logout'); setError('');
    try { await parentApi.logout(); } catch { /* Clear local session even when the network is unavailable. */ }
    sessionStorage.removeItem('nextech_parent_session');
    sessionStorage.removeItem('nextech_parent_selected_child');
    sessionStorage.removeItem('nextech_parent_chat_school');
    navigate('/parent/login', { replace: true, state: { accountType: 'parent' } });
  }

  const fieldClass = 'mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-200';
  const labelClass = 'block text-base font-semibold text-slate-800';
  return <main className="mx-auto max-w-3xl px-4 py-7 sm:px-6">
    <ParentPageHeading eyebrow="Parent Portal" title="My account" description="Manage your own contact details, password and profile picture." />
    {error && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-base text-red-800" role="alert">{error}</p>}
    {notice && <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-base text-emerald-800" role="status">{notice}</p>}
    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Your details</h2>
      <dl className="mt-3 space-y-2 text-base text-slate-700"><div><dt className="inline font-semibold">Name: </dt><dd className="inline">{user.name || 'Not provided'}</dd></div><div><dt className="inline font-semibold">Email: </dt><dd className="inline">{user.email || 'Not provided'}</dd></div><div><dt className="inline font-semibold">Phone: </dt><dd className="inline">{user.phone || 'Not provided'}</dd></div></dl>
    </section>

    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Your profile picture</h2>
      {schools.length ? <><label className={labelClass + ' mt-3'}>School<select className={fieldClass} value={schoolId} onChange={event => setSchoolId(event.target.value)}>{schools.map(item => <option key={item.schoolId} value={item.schoolId}>{item.schoolName}</option>)}</select></label><ProfilePhotoManager person={{ name: user.name || 'Parent' }} parentSchoolId={schoolId} parentUploadAllowed={Boolean(schools.find(item => item.schoolId === schoolId)?.allowParentProfilePhotos)} title="Your picture at this school" /></> : <p className="mt-2 text-base text-slate-600">An approved school link is needed before you can add a school profile picture.</p>}
    </section>

    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Change phone number</h2>
      <form className="mt-4 space-y-3" onSubmit={updatePhone}>
        <label className={labelClass}>New phone number<input className={fieldClass} type="tel" autoComplete="tel" value={phoneForm.phone} onChange={event => setPhoneForm(current => ({ ...current, phone: event.target.value }))} /></label>
        <label className={labelClass}>Current password<input className={fieldClass} type="password" autoComplete="current-password" required value={phoneForm.currentPassword} onChange={event => setPhoneForm(current => ({ ...current, currentPassword: event.target.value }))} /></label>
        <button type="submit" disabled={busy === 'phone'} className="min-h-11 rounded-xl bg-blue-700 px-5 font-semibold text-white disabled:opacity-60">{busy === 'phone' ? 'Saving…' : 'Update phone number'}</button>
      </form>
    </section>

    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Change email address</h2>
      {!emailCodeSent ? <form className="mt-4 space-y-3" onSubmit={requestEmailChange}>
        <label className={labelClass}>New email address<input className={fieldClass} type="email" autoComplete="email" required value={emailForm.newEmail} onChange={event => setEmailForm(current => ({ ...current, newEmail: event.target.value }))} /></label>
        <label className={labelClass}>Current password<input className={fieldClass} type="password" autoComplete="current-password" required value={emailForm.currentPassword} onChange={event => setEmailForm(current => ({ ...current, currentPassword: event.target.value }))} /></label>
        <button type="submit" disabled={busy === 'email'} className="min-h-11 rounded-xl bg-blue-700 px-5 font-semibold text-white disabled:opacity-60">{busy === 'email' ? 'Sending code…' : 'Send verification code'}</button>
      </form> : <form className="mt-4 space-y-3" onSubmit={confirmEmailChange}>
        <p className="text-base text-slate-600">Enter the six-digit code sent to {emailForm.newEmail}.</p>
        <label className={labelClass}>Verification code<input className={fieldClass} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={emailForm.code} onChange={event => setEmailForm(current => ({ ...current, code: event.target.value.replace(/\D/g, '').slice(0,6) }))} /></label>
        <button type="submit" disabled={busy === 'verify-email'} className="min-h-11 rounded-xl bg-blue-700 px-5 font-semibold text-white disabled:opacity-60">{busy === 'verify-email' ? 'Verifying…' : 'Confirm new email'}</button>
      </form>}
    </section>

    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Change password</h2>
      <form className="mt-4 space-y-3" onSubmit={changePassword}>
        <label className={labelClass}>Current password<input className={fieldClass} type="password" autoComplete="current-password" required value={passwordForm.currentPassword} onChange={event => setPasswordForm(current => ({ ...current, currentPassword: event.target.value }))} /></label>
        <label className={labelClass}>New password<input className={fieldClass} type="password" autoComplete="new-password" minLength={12} required value={passwordForm.newPassword} onChange={event => setPasswordForm(current => ({ ...current, newPassword: event.target.value }))} /></label>
        <label className={labelClass}>Confirm new password<input className={fieldClass} type="password" autoComplete="new-password" minLength={12} required value={passwordForm.confirmPassword} onChange={event => setPasswordForm(current => ({ ...current, confirmPassword: event.target.value }))} /></label>
        <p className="text-base text-slate-600">You will need to sign in again after changing your password.</p>
        <button type="submit" disabled={busy === 'password'} className="min-h-11 rounded-xl bg-blue-700 px-5 font-semibold text-white disabled:opacity-60">{busy === 'password' ? 'Changing…' : 'Change password'}</button>
      </form>
    </section>

    <section className="mt-5 rounded-2xl border border-red-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Sign out</h2>
      <p className="mt-2 text-base text-slate-600">Sign out of the Parent Portal on this device.</p>
      <button type="button" onClick={signOut} disabled={busy === 'logout'} className="mt-3 min-h-11 rounded-xl border border-red-300 px-5 font-semibold text-red-700 disabled:opacity-60">{busy === 'logout' ? 'Signing out…' : 'Sign out'}</button>
    </section>
  </main>;
}
