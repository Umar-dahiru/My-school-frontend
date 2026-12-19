import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_URL } from '../../../js/config.js';
import { token } from '../../../js/api.js';

const money = (kobo) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(Number(kobo || 0) / 100);
const highlights = [
  ['01', 'Student records', 'Organise admissions, student profiles and class information in one secure workspace.'],
  ['02', 'Teaching and attendance', 'Coordinate teachers, class assignments and daily attendance records.'],
  ['03', 'Assessments and results', 'Manage score sheets, grading, review and report cards.'],
  ['04', 'School communication', 'Publish announcements and use school email communication in one connected workflow.'],
];

const benefits = {
  tier_1: ['Student records and admissions', 'Teacher and staff management', 'Classes, subjects and attendance', 'Assessments and standard results'],
  tier_2: ['Everything included in Tier 1', 'Examination paper workflows', 'School email communications', 'Parent Portal and teacher tools'],
  tier_3: ['Student passport photos', 'QR verification on result sheets', 'Advanced automation and analytics'],
};

export default function LandingPage() {
  const loginPath = token() ? '/dashboard' : '/login';
  const [tiers, setTiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pricingError, setPricingError] = useState('');

  useEffect(() => {
    let active = true;
    fetch(API_URL + '/public/tiers')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Pricing is temporarily unavailable.')))
      .then(result => { if (active) setTiers(result.data || []); })
      .catch(error => { if (active) setPricingError(error.message || 'Unable to load subscription pricing.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <Link to="/" className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-700 text-lg font-extrabold text-white">N</span>
            <span><span className="block text-base font-extrabold tracking-tight">Nextech SMS</span><span className="block text-[10px] font-semibold uppercase tracking-[.18em] text-slate-500">School management</span></span>
          </Link>
          <nav className="flex items-center gap-3">
            <a href="#features" className="hidden text-sm font-semibold text-slate-600 hover:text-blue-700 sm:inline">Features</a>
            <a href="#pricing" className="hidden text-sm font-semibold text-slate-600 hover:text-blue-700 sm:inline">Pricing</a>
            <Link to={loginPath} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Sign in</Link>
            <Link to="/register-school" className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">Get started</Link>
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden bg-slate-950 text-white">
        <div className="absolute inset-0 opacity-30" aria-hidden="true"><div className="absolute -right-24 -top-32 h-96 w-96 rounded-full bg-blue-600 blur-3xl" /><div className="absolute -bottom-48 left-1/4 h-96 w-96 rounded-full bg-cyan-500 blur-3xl" /></div>
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 py-20 sm:py-28 lg:grid-cols-[1.1fr_.9fr] lg:items-center">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-300/30 bg-blue-400/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[.16em] text-blue-200"><span className="h-2 w-2 rounded-full bg-cyan-300" /> A smarter way to run your school</p>
            <h1 className="max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">Less administration. <span className="text-blue-300">More time for education.</span></h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-slate-300 sm:text-lg">Bring student records, teachers, attendance, assessments, results and school communication together in one connected school management platform.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Link to="/register-school" className="rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-950/30 hover:bg-blue-500">Register your school <span aria-hidden="true">→</span></Link><a href="#features" className="rounded-xl border border-white/20 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/10">Explore the platform</a></div>
            <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-xs font-medium text-slate-400"><span>✓ Multi-school architecture</span><span>✓ Role-based access</span><span>✓ Three clear subscription tiers</span></div>
          </div>
          <div className="rounded-3xl border border-white/10 bg-white/[.06] p-5 shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between border-b border-white/10 pb-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-blue-200">School workspace</p><p className="mt-1 text-lg font-bold">A clearer view of school operations</p></div><span className="rounded-lg bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">Connected</span></div>
            <div className="mt-5 grid grid-cols-2 gap-3">{[['Students', 'Records organised'], ['Attendance', 'Daily tracking'], ['Assessments', 'Scores and grades'], ['Communication', 'School updates']].map(([a, b]) => <div key={a} className="rounded-2xl border border-white/10 bg-slate-900/60 p-4"><div className="mb-5 h-2 w-10 rounded-full bg-blue-400" /><p className="font-bold">{a}</p><p className="mt-1 text-xs text-slate-400">{b}</p></div>)}</div>
            <div className="mt-3 rounded-2xl bg-blue-600/15 p-4"><p className="text-xs font-semibold uppercase tracking-widest text-blue-200">Built around your school</p><p className="mt-1 text-sm leading-6 text-slate-300">Choose a subscription tier based on the size and needs of your school. Your school data remains in one protected workspace.</p></div>
          </div>
        </div>
      </section>

      <section id="features" className="scroll-mt-24 bg-white py-20">
        <div className="mx-auto max-w-7xl px-5">
          <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-blue-700">One connected platform</p><h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">The everyday tools your school depends on.</h2><p className="mt-4 leading-7 text-slate-600">Bring essential academic and administrative work into a consistent workflow, with access controlled by each user's role and subscription tier.</p></div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{highlights.map(([n, title, description]) => <article key={n} className="rounded-2xl border border-slate-200 bg-slate-50 p-6"><p className="text-xs font-bold tracking-widest text-blue-700">{n}</p><h3 className="mt-6 text-lg font-bold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{description}</p></article>)}</div>
        </div>
      </section>

      <section id="pricing" className="scroll-mt-24 bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-5">
          <div className="max-w-3xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-blue-700">Simple subscription pricing</p><h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">One price per student. Every term.</h2><p className="mt-4 leading-7 text-slate-600">Choose from three subscription tiers. Your term quote is calculated using the number of students enrolled at the start of the term, subject to the minimum invoice for your selected tier.</p></div>
          {loading ? <p className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading subscription pricing…</p>
            : pricingError ? <p role="alert" className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">{pricingError}</p>
              : <div className="mt-10 grid gap-4 lg:grid-cols-3">
                {tiers.map(tier => {
                  const availabilityStatus = tier.availabilityStatus || (tier.isAvailable ? 'live' : 'coming_soon');
                  const comingSoon = availabilityStatus === 'coming_soon';
                  const statusLabel = availabilityStatus.replaceAll('_', ' ');
                  const items = benefits[tier.code] || [];
                  return <article key={tier.code} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex items-start justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-wider text-blue-700">{tier.code.replaceAll('_', ' ')}</p><h3 className="mt-1 text-xl font-bold">{tier.name}</h3></div><span className={'rounded-full px-3 py-1 text-xs font-semibold ' + (availabilityStatus === 'live' ? 'bg-emerald-50 text-emerald-800' : availabilityStatus === 'in_development' ? 'bg-blue-50 text-blue-800' : 'bg-slate-100 text-slate-600')}>{statusLabel}</span></div>
                    <p className="mt-5 text-3xl font-extrabold">{money(tier.pricePerStudentKobo)}<span className="ml-1 text-xs font-medium text-slate-500">/ student / term</span></p>
                    <p className="mt-1 text-xs text-slate-500">Minimum invoice: {money(tier.minimumInvoiceKobo)} per term</p>
                    <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-600">{items.map(item => <li key={item} className="flex gap-2"><span className="text-emerald-600">✓</span><span>{item}</span></li>)}</ul>
                    <Link to="/register-school" aria-disabled={comingSoon} className={'mt-7 inline-flex justify-center rounded-xl px-4 py-3 text-sm font-bold ' + (comingSoon ? 'pointer-events-none bg-slate-100 text-slate-400' : 'bg-blue-700 text-white hover:bg-blue-800')}>{comingSoon ? 'Not available yet' : 'Get started'}</Link>
                  </article>;
                })}
              </div>}
          <p className="mt-5 text-xs leading-5 text-slate-500">Tier availability is managed by Nextech. A 14-day Tier 2 trial is provided during onboarding.</p>
        </div>
      </section>

      <section className="bg-blue-700 py-16 text-white"><div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-5 md:flex-row md:items-center"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-blue-200">Start with your school</p><h2 className="mt-2 text-3xl font-extrabold">Ready to bring your school together?</h2><p className="mt-2 max-w-xl text-sm leading-6 text-blue-100">Submit your school details. Our platform team will review your application and guide you through onboarding.</p></div><Link to="/register-school" className="shrink-0 rounded-xl bg-white px-6 py-3 font-bold text-blue-800 hover:bg-blue-50">Get started</Link></div></section>
      <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 px-5 py-7 text-xs text-slate-500 sm:flex-row"><span className="font-bold text-slate-700">Nextech SMS</span><span>School management, made clearer.</span><div className="flex gap-4"><Link to={loginPath} className="hover:text-blue-700">Sign in</Link><Link to="/register-school" className="hover:text-blue-700">Register school</Link></div></div></footer>
    </main>
  );
}
