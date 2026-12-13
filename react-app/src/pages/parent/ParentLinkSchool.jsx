import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { linkedSchools } from '../../data/parentMockData.js';
import { parentApi } from '../../services/parentApi.js';
import { ParentAlert, ParentField, ParentPrimaryButton } from '../../components/parent/ParentUi.jsx';

export default function ParentLinkSchool() {
  const [query, setQuery] = useState(''); const [school, setSchool] = useState(null); const [admissionNumber, setAdmissionNumber] = useState('');
  const [open, setOpen] = useState(false); const [error, setError] = useState(''); const [pending, setPending] = useState(false); const [busy, setBusy] = useState(false);
  const matches = useMemo(() => linkedSchools.filter((item) => item.name.toLowerCase().includes(query.toLowerCase())), [query]);
  async function submit(event) {
    event.preventDefault(); setError('');
    if (!school) return setError('Choose a school from the search results.');
    if (!admissionNumber.trim()) return setError('Enter your child’s admission number.');
    setBusy(true);
    try { await parentApi.requestSchoolLink({ schoolId: school.id, admissionNumber: admissionNumber.trim() }); setPending(true); }
    catch (err) { setError(err.message || 'Unable to send the link request.'); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto flex min-h-[calc(100vh-130px)] max-w-6xl items-center justify-center px-4 py-10 sm:px-6">
    <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-9">
      {!pending ? <>
        <div className="mb-6"><div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-blue-700"><svg viewBox="0 0 24 24" fill="none" className="h-6 w-6" stroke="currentColor" strokeWidth="1.8"><path d="M4 20V7l8-4 8 4v13H4Z"/><path d="M9 20v-6h6v6M8 9h.01M12 9h.01M16 9h.01"/></svg></div><p className="text-sm font-semibold text-blue-700">Connect your family</p><h1 className="mt-1 text-2xl font-bold text-slate-950">Link your child's school.</h1><p className="mt-2 text-sm leading-6 text-slate-500">Find the school and enter the admission number shown on your child’s school records.</p></div>
        {error && <div className="mb-5"><ParentAlert>{error}</ParentAlert></div>}
        <form onSubmit={submit} noValidate className="space-y-5">
          <div className="relative"><label className="mb-1.5 block text-sm font-semibold text-slate-700">School name</label><input value={query} onChange={(event) => { setQuery(event.target.value); setSchool(null); setOpen(true); }} onFocus={() => setOpen(true)} placeholder="Search for your child's school" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" aria-expanded={open} aria-autocomplete="list" role="combobox" />{school && <p className="mt-1.5 text-xs font-medium text-emerald-700">Selected: {school.name}</p>}
            {open && query && <div role="listbox" className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">{matches.length ? matches.map((item) => <button key={item.id} type="button" role="option" aria-selected={school?.id === item.id} onClick={() => { setSchool(item); setQuery(item.name); setOpen(false); }} className="block w-full rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-blue-50">{item.name}</button>) : <p className="px-3 py-3 text-sm text-slate-500">No matching school in this demo list.</p>}</div>}
          </div>
          <ParentField label="Admission number" value={admissionNumber} onChange={(event) => setAdmissionNumber(event.target.value)} placeholder="Enter your child's admission number" />
          <ParentPrimaryButton type="submit" disabled={busy} className="w-full">{busy ? 'Sending request…' : 'Request to Link'}</ParentPrimaryButton>
        </form>
        <p className="mt-5 text-center text-sm text-slate-500">Already linked your schools? <Link to="/parent/dashboard" className="font-semibold text-blue-700 hover:underline">Go to dashboard</Link></p>
      </> : <div className="py-5 text-center">
        <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full bg-amber-50 text-amber-600"><svg viewBox="0 0 24 24" fill="none" className="h-8 w-8" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></div>
        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-amber-800">Pending approval</span>
        <h1 className="mt-4 text-2xl font-bold text-slate-950">Link Request Sent</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">Waiting for the school admin.</p>
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Request details</p><p className="mt-2 text-sm font-semibold text-slate-900">{school?.name}</p><p className="mt-1 text-sm text-slate-600">Admission number: {admissionNumber}</p></div>
        <Link to="/parent/dashboard" className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800">Continue to Parent Portal</Link>
      </div>}
    </section>
  </main>;
}
