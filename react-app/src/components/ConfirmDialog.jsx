import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const ConfirmDialogContext = createContext(null);

export function ConfirmDialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const [input, setInput] = useState('');
  const [validation, setValidation] = useState('');
  const resolver = useRef(null);

  const open = useCallback((mode, options) => new Promise(resolve => {
    if (resolver.current) resolver.current(mode === 'prompt' ? null : false);
    resolver.current = resolve;
    setInput('');
    setValidation('');
    setDialog({ mode, ...options });
  }), []);

  const confirm = useCallback(options => open('confirm', typeof options === 'string' ? { message: options } : options), [open]);
  const prompt = useCallback(options => open('prompt', options || {}), [open]);

  const finish = useCallback(value => {
    const resolve = resolver.current;
    resolver.current = null;
    setDialog(null);
    setInput('');
    setValidation('');
    resolve?.(value);
  }, []);

  useEffect(() => {
    if (!dialog) return undefined;
    const onKeyDown = event => {
      if (event.key === 'Escape') finish(dialog.mode === 'prompt' ? null : false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog, finish]);

  function submit() {
    if (dialog?.mode === 'prompt') {
      const value = input.trim();
      if (value.length < (dialog.requiredMinLength || 0)) {
        setValidation(dialog.validationMessage || 'Please enter a little more detail.');
        return;
      }
      return finish(value);
    }
    finish(true);
  }

  const Icon = dialog?.tone === 'danger' ? AlertTriangle : dialog?.tone === 'success' ? CheckCircle2 : Info;
  const iconStyle = dialog?.tone === 'danger' ? 'bg-red-50 text-red-600' : dialog?.tone === 'success' ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-700';
  const confirmStyle = dialog?.tone === 'danger' ? 'bg-red-600 hover:bg-red-700 focus:ring-red-200' : 'bg-blue-700 hover:bg-blue-800 focus:ring-blue-200';

  return <ConfirmDialogContext.Provider value={{ confirm, prompt }}>
    {children}
    {dialog && <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-[2px]" onMouseDown={event => { if (event.target === event.currentTarget) finish(dialog.mode === 'prompt' ? null : false); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-message" className="my-auto w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className={'mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-xl ' + iconStyle}><Icon size={21}/></span>
            <div className="min-w-0 flex-1">
              <h2 id="confirm-dialog-title" className="text-lg font-bold text-slate-900">{dialog.title || (dialog.mode === 'prompt' ? 'Additional information' : 'Please confirm')}</h2>
              <p id="confirm-dialog-message" className="mt-1.5 whitespace-pre-line text-sm leading-6 text-slate-600">{dialog.message || 'Are you sure you want to continue?'}</p>
            </div>
            <button type="button" onClick={() => finish(dialog.mode === 'prompt' ? null : false)} aria-label="Close dialog" className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"><X size={18}/></button>
          </div>
          {dialog.mode === 'prompt' && <label className="mt-5 block text-sm font-semibold text-slate-700">{dialog.label || 'Your response'}<textarea autoFocus rows={4} value={input} onChange={event => { setInput(event.target.value); setValidation(''); }} placeholder={dialog.placeholder || ''} maxLength={dialog.maxLength || 1000} className="mt-1.5 w-full resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100"/></label>}
          {validation && <p role="alert" className="mt-2 text-sm text-red-600">{validation}</p>}
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button type="button" onClick={() => finish(dialog.mode === 'prompt' ? null : false)} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">{dialog.cancelLabel || 'Cancel'}</button>
          {dialog.mode === 'prompt' && dialog.skipLabel && <button type="button" onClick={() => finish(dialog.skipValue ?? '')} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">{dialog.skipLabel}</button>}
          <button type="button" onClick={submit} className={'rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm outline-none transition focus:ring-4 ' + confirmStyle}>{dialog.confirmLabel || (dialog.mode === 'prompt' ? 'Continue' : 'Confirm')}</button>
        </div>
      </section>
    </div>}
  </ConfirmDialogContext.Provider>;
}

export function useConfirmDialog() {
  const context = useContext(ConfirmDialogContext);
  if (!context) throw new Error('useConfirmDialog must be used inside ConfirmDialogProvider.');
  return context;
}
