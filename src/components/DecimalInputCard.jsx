import { AlertCircle, X } from 'lucide-react';

const PRESETS = [
  '12.345',
  '-0.0075',
  '9.999999e96',
  '+Infinity',
  'qNaN',
  'sNaN',
  '-0',
];

export default function DecimalInputCard({
  value,
  onChange,
  onConvert,
  onSelectPreset,
  error,
}) {
  const handleSubmit = (event) => {
    event.preventDefault();
    onConvert();
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-4 border-b border-slate-100 pb-3">
        <h2 className="text-base font-semibold text-slate-900">Decimal Input</h2>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="decimal-input" className="sr-only">
          Decimal number or special value
        </label>
        <div className="relative flex-1">
          <input
            id="decimal-input"
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="e.g. -123.45, 1.25e-4, +Infinity, qNaN"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={Boolean(error)}
            className={`w-full rounded-lg border bg-white py-2.5 pr-9 pl-3.5 font-mono text-base text-slate-900 placeholder-slate-400 transition focus:outline-none focus:ring-2 ${
              error
                ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
            }`}
          />
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="Clear input"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/30 active:bg-blue-800"
        >
          Convert
        </button>
      </form>

      {error ? (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            <strong className="font-semibold">Invalid input:</strong> {error}
          </span>
        </div>
      ) : (
        <p className="mt-2.5 text-xs text-slate-500">
          Enter a decimal number, scientific notation (e.g.{' '}
          <span className="font-mono text-slate-700">1.25e-4</span>), or special value (
          <span className="font-mono text-slate-700">Inf</span>,{' '}
          <span className="font-mono text-slate-700">-Inf</span>,{' '}
          <span className="font-mono text-slate-700">qNaN</span>,{' '}
          <span className="font-mono text-slate-700">sNaN</span>).
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {PRESETS.map((preset) => {
          const isCurrent = value.trim() === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onSelectPreset(preset)}
              className={`cursor-pointer rounded-full border px-3 py-1 font-mono text-xs transition ${
                isCurrent
                  ? 'border-blue-300 bg-blue-50 font-medium text-blue-700'
                  : 'border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-300 hover:bg-slate-200/70'
              }`}
            >
              {preset}
            </button>
          );
        })}
      </div>
    </section>
  );
}
