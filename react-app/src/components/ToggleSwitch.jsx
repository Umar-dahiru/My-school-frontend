export default function ToggleSwitch({ checked, onChange, label, description, disabled = false, className = '' }) {
  return (
    <label className={'inline-flex min-w-0 items-center gap-3 ' + (disabled ? 'cursor-not-allowed opacity-60 ' : 'cursor-pointer ') + className}>
      <button
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        aria-label={typeof label === 'string' ? label : undefined}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-1 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 disabled:cursor-not-allowed ' + (checked ? 'bg-blue-700' : 'bg-slate-300')}
      >
        <span
          aria-hidden="true"
          className={'block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-in-out ' + (checked ? 'translate-x-5' : 'translate-x-0')}
        />
      </button>
      <span className="min-w-0 text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        {description && <span className="mt-0.5 block text-xs font-normal leading-5 text-slate-500">{description}</span>}
      </span>
    </label>
  );
}
