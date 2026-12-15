import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clearPlatformSession, platformRequest, platformToken, platformUser } from '../services/platformApi.js';

const inputClass = 'mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100';
const primary = 'rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50';
const secondary = 'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const dateTime = (value) => value ? new Date(value).toLocaleString() : '—';

export default function PlatformEnrollmentSnapshotsPage() {
  const navigate = useNavigate();
  const user = platformUser();
  const [schools, setSchools] = useState([]);
  const [schoolId, setSchoolId] = useState('');
  const [snapshots, setSnapshots] = useState([]);
  const [baselineDate, setBaselineDate] = useState(null);
  const [form, setForm] = useState({
    academicYear: '',
    term: 'First Term',
    termStartDate: '',
    studentCount: '',
    approvalNote: '',
  });
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadSchools = useCallback(async () => {
    const result = await platformRequest('/platform/schools?limit=100');
    const rows = result.data || [];
    setSchools(rows);
    setSchoolId(current => current || rows[0]?.id || '');
  }, []);

  const loadSnapshots = useCallback(async (id) => {
    if (!id) { setSnapshots([]); setBaselineDate(null); return; }
    const result = await platformRequest('/platform/schools/' + id + '/enrollment-snapshots');
    setSnapshots(result.data || []);
    setBaselineDate(result.baselineDate || null);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await loadSchools();
      if (schoolId) await loadSnapshots(schoolId);
    } catch (err) {
      setError(err.message || 'Unable to load enrollment snapshots.');
    } finally {
      setLoading(false);
    }
  }, [loadSchools, loadSnapshots, schoolId]);

  useEffect(() => {
    if (!platformToken() || !user?.isPlatformAdmin) {
      navigate('/platform/login', { replace: true });
      return;
    }
    loadSchools().catch(err => setError(err.message || 'Unable to load schools.')).finally(() => setLoading(false));
  }, [loadSchools, navigate, user?.isPlatformAdmin]);

  useEffect(() => {
    if (schoolId) loadSnapshots(schoolId).catch(err => setError(err.message || 'Unable to load approved snapshots.'));
  }, [loadSnapshots, schoolId]);

  function update(key, value) {
    setForm(current => ({ ...current, [key]: value }));
  }

  async function approve(e) {
    e.preventDefault();
    if (!schoolId) { setError('Select a school first.'); return; }
    if (!verified) { setError('Confirm that the count was checked against the official school register.'); return; }
    const count = Number(form.studentCount);
    if (!Number.isSafeInteger(count) || count < 0) { setError('Enter a whole-number student count of zero or more.'); return; }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await platformRequest('/platform/schools/' + schoolId + '/enrollment-snapshots', {
        method: 'POST',
        body: {
          academicYear: form.academicYear.trim(),
          term: form.term,
          termStartDate: form.termStartDate,
          studentCount: count,
          approvalNote: form.approvalNote.trim(),
          verifiedAgainstOfficialRegister: true,
        },
      });
      setNotice('Enrollment snapshot approved and audit-logged. Snapshot ID: ' + result.id);
      setForm({ academicYear: '', term: 'First Term', termStartDate: '', studentCount: '', approvalNote: '' });
      setVerified(false);
      await loadSnapshots(schoolId);
    } catch (err) {
      setError(err.message || 'The enrollment snapshot could not be approved.');
    } finally {
      setSaving(false);
    }
  }

  function signOut() {
    clearPlatformSession();
    navigate('/platform/login', { replace: true });
  }

  if (!platformToken() || !user?.isPlatformAdmin) return null;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div><p className="text-xs font-bold uppercase tracking-widest text-blue-700">Nextech SMS</p><h1 className="text-lg font-bold">Enrollment billing snapshots</h1></div>
          <nav className="flex flex-wrap items-center gap-3 text-sm font-semibold">
            <Link to="/platform/operations" className="text-slate-600">Platform operations</Link>
            <Link to="/platform/tiers" className="text-slate-600">Subscription tiers</Link>
            <button onClick={signOut} className={secondary}>Sign out</button>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <div>
          <p className="text-sm font-semibold text-blue-700">Controlled exception workflow</p>
          <h2 className="mt-1 text-2xl font-bold">Approve a verified historical student count</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
            Use this only when the term began on or before the school’s enrollment-history baseline.
            The academic year, term and start date must exactly match that school’s Report Settings.
            Covered future terms use recorded enrollment history and cannot be overridden here.
          </p>
        </div>

        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <form onSubmit={approve} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h3 className="font-bold">New approval</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">Approval is permanent through the application. Duplicate snapshots cannot be overwritten.</p>
            </div>
            <label className="block text-sm font-medium">School
              <select required className={inputClass} value={schoolId} onChange={e => setSchoolId(e.target.value)}>
                <option value="">Choose a school</option>
                {schools.map(school => <option key={school.id} value={school.id}>{school.name} ({school.schoolCode})</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium">Academic year
              <input required minLength="4" maxLength="20" className={inputClass} value={form.academicYear} onChange={e => update('academicYear', e.target.value)} placeholder="e.g. 2026/2027" />
            </label>
            <label className="block text-sm font-medium">Term
              <select className={inputClass} value={form.term} onChange={e => update('term', e.target.value)}>
                <option>First Term</option><option>Second Term</option><option>Third Term</option>
              </select>
            </label>
            <label className="block text-sm font-medium">Configured term start date
              <input required type="date" className={inputClass} value={form.termStartDate} onChange={e => update('termStartDate', e.target.value)} />
            </label>
            <label className="block text-sm font-medium">Verified enrolled student count
              <input required type="number" min="0" step="1" inputMode="numeric" className={inputClass} value={form.studentCount} onChange={e => update('studentCount', e.target.value)} placeholder="Whole number" />
            </label>
            <label className="block text-sm font-medium">Verification rationale
              <textarea required minLength="5" maxLength="500" rows="3" className={inputClass} value={form.approvalNote} onChange={e => update('approvalNote', e.target.value)} placeholder="Identify the official register or records used to verify this count." />
            </label>
            <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              <input type="checkbox" className="mt-0.5" checked={verified} onChange={e => setVerified(e.target.checked)} />
              <span>I have independently checked this count against the school’s official enrollment register for the selected term.</span>
            </label>
            <button disabled={saving || loading || !schoolId} className={primary + ' w-full'}>{saving ? 'Approving…' : 'Approve historical enrollment snapshot'}</button>
          </form>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="font-bold">Approved snapshot history</h3><p className="mt-1 text-xs text-slate-500">Immutable approvals for the selected school.</p><p className="mt-1 text-xs font-medium text-slate-600">Enrollment history baseline: {baselineDate || 'Not initialized'}</p></div>
              <button type="button" onClick={refresh} disabled={loading} className={secondary}>Refresh</button>
            </div>
            {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading…</p> :
              !schoolId ? <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">Select a school to view its snapshots.</p> :
              !snapshots.length ? <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">No historical enrollment snapshots have been approved for this school.</p> :
              <div className="space-y-3">
                {snapshots.map(snapshot => <article key={snapshot.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><h4 className="font-semibold">{snapshot.academicYear} · {snapshot.term}</h4><p className="mt-1 text-xs text-slate-500">Term began {snapshot.termStartDate}</p></div>
                    <p className="text-lg font-bold tabular-nums">{Number(snapshot.studentCount).toLocaleString('en-NG')} students</p>
                  </div>
                  <p className="mt-3 text-sm text-slate-600">{snapshot.approvalNote}</p>
                  <p className="mt-2 text-xs text-slate-400">Approved by {snapshot.approverName || snapshot.approvedBy} · {dateTime(snapshot.approvedAt)}</p>
                </article>)}
              </div>}
          </section>
        </div>
      </section>
    </main>
  );
}
