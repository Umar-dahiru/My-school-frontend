import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { get } from '../../../js/api.js';
import { verificationBrandColor } from '../utils/reportVerificationBranding.js';

function formatIssueDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export default function ReportVerificationPage() {
  const { token }=useParams();
  const [record,setRecord]=useState(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const brandColor = verificationBrandColor(record?.brandColor);

  useEffect(()=>{
    let active=true;
    setLoading(true);
    setRecord(null);
    setError('');
    get('/verify/'+encodeURIComponent(token||'')).then(data=>{
      if(active)setRecord(data);
    }).catch(err=>{
      if(active)setError(err.message||'This report verification link is invalid or unavailable.');
    }).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[token]);

  return <main className="min-h-screen bg-slate-50 px-4 py-10">
    <section className="mx-auto max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="px-6 py-5 text-white" style={{ backgroundColor: brandColor }}><p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-100">Nextech SMS</p><h1 className="mt-1 text-xl font-bold">Report Card Verification</h1></header>
      <div className="p-6">
        {loading?<p role="status" className="text-sm text-slate-600">Checking this report…</p>:error?<div role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-800">Invalid report card</div>:record?.status==='outdated'?<div role="alert" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900"><p className="font-semibold">Outdated report card</p><p className="mt-1">This report was changed after it was issued. Ask the school for the latest report card.</p></div>:record?.verified?<>
          <div className="flex items-center gap-2 rounded-lg p-3 text-sm font-semibold" style={{ backgroundColor: `${brandColor}14`, color: brandColor }}><span aria-hidden="true">✓</span> Verified report card</div>
          {record.photo&&<div className="mt-5 flex justify-center"><img src={record.photo} alt="Student passport photograph" className="h-32 w-24 rounded-lg border border-slate-200 object-cover" loading="eager"/></div>}
          <dl className="mt-5 divide-y divide-slate-100">{[['School',record.school],['Student',record.name],['Class',record.class],['Term',record.term],['Session',record.session],['Issue date',formatIssueDate(record.issuedAt)]].map(([label,value])=><div key={label} className="grid grid-cols-[110px_1fr] gap-3 py-3 text-sm"><dt className="text-slate-500">{label}</dt><dd className="font-medium text-slate-900">{value??'—'}</dd></div>)}</dl>
          <p className="mt-4 text-xs leading-5 text-slate-500">This page confirms that a report record with these details was issued by the school. It does not display academic marks or replace the original signed report card.</p>
        </>:<div role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-800">Invalid report card</div>}
      </div>
    </section>
  </main>;
}
