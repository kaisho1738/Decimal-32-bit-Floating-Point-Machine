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
    <section className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6">
      <div className="mb-4 border-b border-zinc-100 pb-3">
        <h2 className="text-base font-semibold text-zinc-900">Decimal Input</h2>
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
            className={`w-full rounded-lg border bg-white py-2.5 pr-9 pl-3.5 font-mono text-base text-zinc-900 placeholder-zinc-500 transition focus:outline-none focus:ring-2 ${
              error
                ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-zinc-300 focus:border-zinc-900 focus:ring-zinc-900/10'
            }`}
          />
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="Clear input"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900/25 active:bg-zinc-950"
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
        <p className="mt-2.5 text-xs text-zinc-600">
          Enter a decimal number, scientific notation (e.g.{' '}
          <span className="font-mono text-zinc-800">1.25e-4</span>), or special value (
          <span className="font-mono text-zinc-800">Inf</span>,{' '}
          <span className="font-mono text-zinc-800">-Inf</span>,{' '}
          <span className="font-mono text-zinc-800">qNaN</span>,{' '}
          <span className="font-mono text-zinc-800">sNaN</span>).
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-1.5" aria-label="Test vectors">
        <span className="mr-1 text-xs font-medium text-zinc-600">Test vectors:</span>
        {PRESETS.map((preset) => {
          const isCurrent = value.trim() === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onSelectPreset(preset)}
              className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                isCurrent
                  ? 'border-zinc-900 bg-zinc-900 font-medium text-white'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100'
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
