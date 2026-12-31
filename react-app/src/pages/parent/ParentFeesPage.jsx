import { Link } from 'react-router-dom';
import { ParentPageHeading } from '../../components/parent/ParentUi.jsx';

export default function ParentFeesPage() {
  return <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
    <ParentPageHeading eyebrow="Parent Portal" title="School fees" description="A simple place to check fee information will be available here." />
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 text-center">
      <h2 className="text-xl font-bold text-slate-900">Coming soon</h2>
      <p className="mt-3 text-base leading-7 text-slate-600">Fee information is not available in the Parent Portal yet. Please contact the school office for current fee details.</p>
      <Link to="/parent/dashboard" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-blue-700 px-5 font-semibold text-white">Back to home</Link>
    </section>
  </main>;
}
