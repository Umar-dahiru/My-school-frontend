import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ParentPageHeading } from '../../components/parent/ParentUi.jsx';
import { parentApi } from '../../services/parentApi.js';

export default function ParentSchoolInfoPage() {
  const [schools, setSchools] = useState([]);
  const [schoolId, setSchoolId] = useState('');
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const links = await parentApi.getSchoolLinks();
      const rows = (links.data || []).filter(item => item.status === 'approved');
      setSchools(rows);
      const chosen = rows.some(item => item.schoolId === schoolId) ? schoolId : rows[0]?.schoolId || '';
      setSchoolId(chosen);
      if (chosen) {
        const result = await parentApi.getSchoolInfo(chosen);
        setInfo(result.data || null);
      } else setInfo(null);
    } catch {
      setError('We could not load school information. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [schoolId]);

  useEffect(() => { load(); }, []);

  async function changeSchool(nextId) {
    setSchoolId(nextId);
    setInfo(null);
    setLoading(true);
    setError('');
    try {
      const result = await parentApi.getSchoolInfo(nextId);
      setInfo(result.data || null);
    } catch {
      setError('We could not load information for this school. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
    <ParentPageHeading eyebrow="Parent Portal" title="School information" description="Contact details and term dates shared by your linked schools." />
    {schools.length > 1 && <label className="mt-5 block text-base font-semibold text-slate-800">Choose a school
      <select value={schoolId} onChange={event => changeSchool(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">{schools.map(item => <option key={item.schoolId} value={item.schoolId}>{item.schoolName}</option>)}</select>
    </label>}
    {loading ? <p className="mt-5 rounded-xl border border-slate-200 bg-white p-5 text-base" aria-live="polite">Loading school information…</p>
      : error ? <div className="mt-5 rounded-xl border border-red-200 bg-white p-5" role="alert"><p className="text-base text-slate-700">{error}</p><button type="button" onClick={load} className="mt-3 min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white">Try again</button></div>
      : info?.school ? <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-bold text-slate-900">{info.school.schoolName}</h2>
        {info.school.address && <p className="mt-3 text-base text-slate-700">{info.school.address}</p>}
        {info.contact?.phone && <p className="mt-3 text-base text-slate-700">Phone: <a className="font-semibold text-blue-700" href={'tel:' + info.contact.phone}>{info.contact.phone}</a></p>}
        {info.contact?.email && <p className="mt-2 text-base text-slate-700">Email: <a className="font-semibold text-blue-700" href={'mailto:' + info.contact.email}>{info.contact.email}</a></p>}
        <div className="mt-5 rounded-xl bg-slate-50 p-4">
          <h3 className="font-semibold text-slate-900">Current term</h3>
          <p className="mt-1 text-base text-slate-700">{info.school.currentTerm} · {info.school.academicYear}</p>
          <dl className="mt-3 space-y-2 text-base text-slate-700">
            <div><dt className="inline font-semibold">Term begins: </dt><dd className="inline">{info.term?.termBegins || 'Not provided'}</dd></div>
            <div><dt className="inline font-semibold">School closes: </dt><dd className="inline">{info.term?.schoolCloses || 'Not provided'}</dd></div>
            <div><dt className="inline font-semibold">Next term begins: </dt><dd className="inline">{info.term?.nextTermBegins || 'Not provided'}</dd></div>
          </dl>
          {info.term?.notice && <p className="mt-3 whitespace-pre-wrap text-base text-slate-700">{info.term.notice}</p>}
        </div>
      </section> : <p className="mt-5 rounded-xl border border-dashed border-slate-300 bg-white p-5 text-base text-slate-600">No linked school information is available yet.</p>}
    <Link to="/parent/dashboard" className="mt-5 inline-flex min-h-11 items-center font-semibold text-blue-700">Back to home</Link>
  </main>;
}
