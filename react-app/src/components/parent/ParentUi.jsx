import { useState } from 'react';

export function ParentPageHeading({ eyebrow, title, description }) {
  return <div className="mb-7"><p className="text-sm font-semibold text-blue-700">{eyebrow}</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{title}</h1>{description && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{description}</p>}</div>;
}

export function ParentField({ label, hint, ...props }) {
  return <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span><input {...props} className={'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 ' + (props.className || '')} />{hint && <span className="mt-1.5 block text-xs text-slate-500">{hint}</span>}</label>;
}

export function ParentAlert({ children, tone = 'error' }) {
  const styles = tone === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-700';
  return <div role={tone === 'success' ? 'status' : 'alert'} className={'rounded-xl border px-4 py-3 text-sm leading-5 ' + styles}>{children}</div>;
}

export function ParentModal({ title, description, onClose, children }) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="parent-modal-title" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7">
      <div className="mb-4 flex items-start justify-between gap-3"><div><h2 id="parent-modal-title" className="text-lg font-bold text-slate-900">{title}</h2>{description && <p className="mt-1 text-sm leading-5 text-slate-500">{description}</p>}</div><button type="button" onClick={onClose} aria-label="Close dialog" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700">×</button></div>
      {children}
    </section>
  </div>;
}

export function ParentPrimaryButton({ children, className = '', ...props }) {
  return <button {...props} className={'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-55 ' + className}>{children}</button>;
}

export function ParentSecondaryButton({ children, className = '', ...props }) {
  return <button {...props} className={'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-55 ' + className}>{children}</button>;
}

export function useParentForm(initial) {
  const [form, setForm] = useState(initial);
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  return [form, update, setForm];
}


export function friendlyParentError(error, fallback) {
  const message = String(error?.message || '');
  if (!message || /\b(?:HTTP|SQLSTATE|stack trace|internal server|status\s*\d{3})\b/i.test(message)) return fallback;
  return message;
}
