import { useId, useMemo, useState } from 'react';

function getPasswordStrength(value = '') {
  const checks = [
    { label: 'At least 12 characters', passed: value.length >= 12 },
    { label: 'Uppercase and lowercase letters', passed: /[a-z]/.test(value) && /[A-Z]/.test(value) },
    { label: 'At least one number', passed: /\d/.test(value) },
    { label: 'At least one symbol', passed: /[^A-Za-z0-9]/.test(value) },
  ];
  const score = checks.filter((item) => item.passed).length;
  return { checks, score, label: ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'][score], width: score * 25 };
}

export default function PasswordField({
  label,
  value = '',
  onChange,
  id,
  name,
  autoComplete = 'new-password',
  placeholder = 'Enter your password',
  required = false,
  minLength,
  disabled = false,
  showStrength = false,
  strengthMinLength = 12,
  className = '',
  inputClassName = '',
  hint,
}) {
  const [visible, setVisible] = useState(false);
  const generatedId = useId();
  const strength = useMemo(() => {
    const result = getPasswordStrength(value);
    result.checks[0] = { label: 'At least ' + strengthMinLength + ' characters', passed: value.length >= strengthMinLength };
    result.score = result.checks.filter((item) => item.passed).length;
    result.label = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'][result.score];
    result.width = result.score * 25;
    return result;
  }, [value, strengthMinLength]);
  const inputId = id || name || generatedId;
  const strengthId = inputId ? inputId + '-strength' : undefined;
  const tone = strength.score >= 3 ? 'bg-emerald-500' : strength.score === 2 ? 'bg-amber-500' : 'bg-rose-400';
  const textTone = strength.score >= 3 ? 'text-emerald-700' : strength.score === 2 ? 'text-amber-700' : 'text-rose-600';

  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</label>
      <div className="flex overflow-hidden rounded-xl border border-slate-300 bg-white transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
        <input
          id={inputId}
          name={name}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          placeholder={placeholder}
          required={required}
          minLength={minLength}
          disabled={disabled}
          aria-describedby={showStrength ? strengthId : undefined}
          className={'min-w-0 flex-1 bg-transparent px-3.5 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 disabled:opacity-60 ' + inputClassName}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          disabled={disabled}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          title={visible ? 'Hide password' : 'Show password'}
          className="grid w-11 shrink-0 place-items-center text-slate-500 transition hover:bg-slate-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 disabled:opacity-50"
        >
          {visible ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m3 3 18 18" /><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 5.2A11.5 11.5 0 0 1 12 5c5.2 0 9 5.2 9 7s-1.2 3.1-3.1 4.7M6.2 6.2C3.9 7.6 3 10.1 3 12c0 1.8 3.8 7 9 7 1.2 0 2.3-.3 3.3-.8" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2.5 12s3.3-7 9.5-7 9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="2.7" />
            </svg>
          )}
        </button>
      </div>
      {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
      {showStrength && (
        <div id={strengthId} className="mt-3" aria-live="polite">
          <div className="mb-2 flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-slate-500">Password strength</span>
            <span className={'font-bold ' + (value ? textTone : 'text-slate-400')}>{value ? strength.label : 'Start typing'}</span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-label="Password strength"
            aria-valuemin={0}
            aria-valuemax={4}
            aria-valuenow={strength.score}
          >
            <div className={'h-full rounded-full transition-[width,background-color] duration-300 ease-out ' + tone} style={{ width: strength.width + '%' }} />
          </div>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {strength.checks.map((item) => (
              <li key={item.label} className={'flex items-center gap-2 text-xs transition-colors duration-200 ' + (item.passed ? 'text-emerald-700' : 'text-slate-500')}>
                <span className={'grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] transition-colors ' + (item.passed ? 'bg-emerald-100' : 'bg-slate-100')}>{item.passed ? '✓' : '·'}</span>
                {item.label}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export { getPasswordStrength };
