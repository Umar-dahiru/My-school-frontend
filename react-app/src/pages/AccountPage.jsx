import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { clearSession, savedUser, token as schoolToken, get, post, patch, setSession } from '../../../js/api.js';
import { setLanguage } from '../../../js/i18n.js';
import PasswordField from '../components/PasswordField.jsx';
import ProfilePhotoManager from '../components/ProfilePhotoManager.jsx';
import {
  clearPlatformSession, platformRequest, platformToken, platformUser, setPlatformSession,
} from '../services/platformApi.js';

const field = 'mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100';
const button = 'rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50';
const primary = button + ' bg-blue-700 text-white hover:bg-blue-800';
const secondary = button + ' border border-slate-300 bg-white text-slate-700 hover:bg-slate-50';

export default function AccountPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const session = useMemo(() => {
    const usePlatform = new URLSearchParams(location.search).get('scope') === 'platform'
      || (!schoolToken() && Boolean(platformToken()));
    return {
      isPlatform: usePlatform,
      user: usePlatform ? platformUser() : savedUser(),
      token: usePlatform ? platformToken() : schoolToken(),
    };
  }, [location.search]);
  const initialUser = session.user;
  const isPlatform = session.isPlatform;
  const [profile, setProfile] = useState({ name: '', email: '', phone: '', role: '', preferredLanguage: 'en' });
  const [savedProfile, setSavedProfile] = useState({ name: '', email: '', phone: '', role: '', preferredLanguage: 'en' });
  const [editing, setEditing] = useState({ profile: false, language: false, password: false });
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingLanguage, setSavingLanguage] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    if (!session.token || !initialUser) {
      navigate(isPlatform ? '/platform/login' : '/login', { replace: true });
      return undefined;
    }
    const load = isPlatform ? platformRequest('/auth/me') : get('/auth/me');
    load.then(({ user }) => {
      if (!active) return;
      const loadedProfile = {
        name: user.name || '', email: user.email || '', phone: user.phone || '',
        role: user.role || initialUser.role || '', preferredLanguage: user.preferredLanguage || 'en',
      };
      setProfile(loadedProfile);
      setSavedProfile(loadedProfile);
    }).catch((err) => {
      if (active) setError(err.message || 'Could not load account information.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [navigate, session.token, initialUser, isPlatform]);

  function change(key, value) {
    setProfile((current) => ({ ...current, [key]: value }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    setSavingProfile(true);
    setError('');
    setNotice('');
    try {
      const result = isPlatform
        ? await platformRequest('/auth/profile', { method: 'PATCH', body: { name: profile.name, phone: profile.phone } })
        : await patch('/auth/profile', { name: profile.name, phone: profile.phone });
      const merged = { ...initialUser, ...result.user };
      if (isPlatform) setPlatformSession(session.token, merged);
      else setSession(session.token, merged);
      setProfile((current) => ({ ...current, name: result.user.name || '', phone: result.user.phone || '' }));
      setSavedProfile(current => ({ ...current, name: result.user.name || '', phone: result.user.phone || '' }));
      setEditing(old => ({ ...old, profile: false }));
      setNotice('Your account profile has been updated.');
    } catch (err) {
      setError(err.message || 'Could not update your profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveLanguage(event) {
    event.preventDefault();
    if (isPlatform) return;
    setSavingLanguage(true);
    setError('');
    setNotice('');
    try {
      await patch('/auth/language', { preferredLanguage: profile.preferredLanguage });
      setSession(session.token, { ...initialUser, preferredLanguage: profile.preferredLanguage });
      setLanguage(profile.preferredLanguage);
      setSavedProfile(current => ({ ...current, preferredLanguage: profile.preferredLanguage }));
      setEditing(old => ({ ...old, language: false }));
      setNotice('Language preference saved.');
      window.location.reload();
    } catch (err) {
      setError(err.message || 'Could not save language preference.');
    } finally {
      setSavingLanguage(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (password.newPassword !== password.confirmPassword) {
      setError('The new password and confirmation do not match.');
      return;
    }
    if (password.newPassword.length < 8) {
      setError('Use at least 8 characters for the new password.');
      return;
    }
    setSavingPassword(true);
    try {
      if (isPlatform) {
        await platformRequest('/auth/change-password', {
          method: 'POST',
          body: { currentPassword: password.currentPassword, newPassword: password.newPassword },
        });
      } else {
        await post('/auth/change-password', {
          currentPassword: password.currentPassword,
          newPassword: password.newPassword,
        });
      }
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setEditing(old => ({ ...old, password: false }));
      setNotice('Password changed successfully. Your current session remains active.');
    } catch (err) {
      setError(err.message || 'Could not change your password.');
    } finally {
      setSavingPassword(false);
    }
  }

  async function signOut() {
    try {
      if (isPlatform) await platformRequest('/auth/logout', { method: 'POST' });
      else await post('/auth/logout');
    } catch {
      // Clear the local session even if the API is temporarily unavailable.
    }
    if (isPlatform) {
      clearPlatformSession();
      navigate('/platform/login', { replace: true });
    } else {
      clearSession();
      navigate('/login', { replace: true });
    }
  }

  if (!session.token || !initialUser) return null;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <section className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-wide text-blue-700">Nextech SMS</p><h1 className="text-2xl font-bold">Account and security</h1><p className="mt-1 text-sm text-slate-500">Manage your personal details and sign-in security.</p></div>
          <div className="flex items-center gap-3"><Link to={isPlatform ? '/platform' : '/dashboard'} className="text-sm font-semibold text-slate-600">Back to dashboard</Link><button type="button" onClick={signOut} className={secondary}>Sign out</button></div>
        </div>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading account…</div> : <>
          {!isPlatform && <ProfilePhotoManager person={initialUser} role="self" title="Your profile picture" />}
          <form onSubmit={saveProfile} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <div><h3 className="font-bold">Profile information</h3><p className="mt-1 text-sm text-slate-500">Your email address is your sign-in identity and is read-only here.</p></div>
              {!editing.profile && <button type="button" onClick={() => setEditing(old => ({ ...old, profile: true }))} className={secondary}>Edit profile</button>}
            </div>
            <fieldset disabled={!editing.profile} className="grid gap-4 sm:grid-cols-2 disabled:opacity-90">
              <label className="text-sm font-medium">Full name<input required maxLength={150} className={field} value={profile.name} onChange={(event) => change('name', event.target.value)} /></label>
              <label className="text-sm font-medium">Email address<input readOnly className={field + ' bg-slate-50 text-slate-500'} value={profile.email} /></label>
              <label className="text-sm font-medium">Phone number<input type="tel" maxLength={40} className={field} value={profile.phone} onChange={(event) => change('phone', event.target.value)} /></label>
              <label className="text-sm font-medium">Account role<input readOnly className={field + ' bg-slate-50 capitalize text-slate-500'} value={profile.role.replaceAll('_', ' ')} /></label>
            </fieldset>
            {editing.profile && <div className="flex justify-end gap-2"><button type="button" onClick={() => { setProfile(savedProfile); setEditing(old => ({ ...old, profile: false })); }} className={secondary}>Cancel</button><button disabled={savingProfile || loading} className={primary}>{savingProfile ? 'Saving…' : 'Save profile'}</button></div>}
          </form>
          {!isPlatform && <form onSubmit={saveLanguage} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold">Language preference</h3><p className="mt-1 text-sm text-slate-500">Choose the language used by supported parts of Nextech SMS.</p></div>{!editing.language && <button type="button" onClick={() => setEditing(old => ({ ...old, language: true }))} className={secondary}>Edit language</button>}</div>
            <fieldset disabled={!editing.language} className="disabled:opacity-90"><label className="block max-w-sm text-sm font-medium">Preferred language<select className={field} value={profile.preferredLanguage} onChange={(event) => change('preferredLanguage', event.target.value)}><option value="en">English</option><option value="ar">العربية (Arabic)</option></select></label></fieldset>
            {editing.language && <div className="flex justify-end gap-2"><button type="button" onClick={() => { setProfile(current => ({ ...current, preferredLanguage: savedProfile.preferredLanguage })); setEditing(old => ({ ...old, language: false })); }} className={secondary}>Cancel</button><button disabled={savingLanguage} className={primary}>{savingLanguage ? 'Saving…' : 'Save language'}</button></div>}
          </form>}
          <form onSubmit={changePassword} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold">Change password</h3><p className="mt-1 text-sm text-slate-500">Enter your current password, then choose a new password of at least eight characters.</p></div>{!editing.password && <button type="button" onClick={() => setEditing(old => ({ ...old, password: true }))} className={secondary}>Edit password</button>}</div>
            <fieldset disabled={!editing.password} className="grid gap-4 sm:grid-cols-2 disabled:opacity-90">
              <PasswordField label="Current password" value={password.currentPassword} onChange={(event) => setPassword((current) => ({ ...current, currentPassword: event.target.value }))} autoComplete="current-password" required className="sm:col-span-2" />
              <PasswordField label="New password" value={password.newPassword} onChange={(event) => setPassword((current) => ({ ...current, newPassword: event.target.value }))} autoComplete="new-password" required minLength={8} strengthMinLength={8} showStrength />
              <PasswordField label="Confirm new password" value={password.confirmPassword} onChange={(event) => setPassword((current) => ({ ...current, confirmPassword: event.target.value }))} autoComplete="new-password" required minLength={8} />
            </fieldset>
            {editing.password && <div className="flex justify-end gap-2"><button type="button" onClick={() => { setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' }); setEditing(old => ({ ...old, password: false })); }} className={secondary}>Cancel</button><button disabled={savingPassword} className={primary}>{savingPassword ? 'Changing…' : 'Change password'}</button></div>}
          </form>
        </>}
        <p className="text-xs text-slate-500">For security, changing your password requires the current password. Your email address cannot be changed from this screen.</p>
      </section>
    </main>
  );
}
