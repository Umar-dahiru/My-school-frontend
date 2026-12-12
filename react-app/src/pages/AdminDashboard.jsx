import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { savedUser, token, clearSession } from '../../../js/api.js';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [user] = useState(() => savedUser());
  useEffect(() => {
    if (!token() || !user) navigate('/login', { replace: true });
  }, [navigate, user]);

  function signOut() {
    clearSession();
    navigate('/login', { replace: true });
  }

  if (!token() || !user) return null;
  return (
    <main className="min-h-screen bg-slate-50">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 sm:px-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-nextech-600">Nextech SMS</p>
          <h1 className="text-lg font-bold text-slate-900">School workspace</h1>
        </div>
        <button onClick={signOut} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Sign out</button>
      </header>
      <section className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <h2 className="text-2xl font-bold text-slate-900">Welcome, {user.name || 'User'}</h2>
        <p className="mt-2 text-slate-600">Your React migration workspace is connected to the existing Nextech school session.</p>
        <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-900">
          This is the migration foundation only. Existing school modules remain available in the current production portal while each module is moved and verified. No existing school data or API workflow has been replaced.
        </div>
      </section>
    </main>
  );
}
