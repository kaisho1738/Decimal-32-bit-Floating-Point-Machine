import { useState } from 'react';
import { ROUNDING_MODES } from '../engine/rounding.js';
import { demonstrateRounding, MAX_PRECISION } from '../engine/roundingDemo.js';

const LABELS = {
  [ROUNDING_MODES.CHOP]: ['Chopping (truncation)', 'Toward zero'],
  [ROUNDING_MODES.ROUND_UP]: ['Round-up', 'Toward +∞ (ceiling)'],
  [ROUNDING_MODES.ROUND_DOWN]: ['Round-down', 'Toward −∞ (floor)'],
  [ROUNDING_MODES.TIES_TO_EVEN]: ['Round-to-nearest, ties-to-even', 'Nearest; midpoint goes to an even last digit'],
};
const PRESETS = {
  10: [['1.55', 2], ['-1.55', 2], ['1.45', 2], ['1.4501', 2], ['9.999', 3], ['0.00012235', 4], ['12.3400', 4], ['-0', 2]],
  2: [['1.101', 3], ['-1.101', 3], ['1.011', 3], ['1.1011', 3], ['1.111', 3], ['0.001011', 3], ['101.100', 4], ['-0', 2]],
};
const FIELD =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder-zinc-500 transition focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10';

export default function RoundingPage() {
  const [radix, setRadix] = useState(10);
  const [input, setInput] = useState('1.55');
  const [precision, setPrecision] = useState('2');
  const [result, setResult] = useState(() => demonstrateRounding('1.55', 10, 2));
  const unit = radix === 10 ? 'digits' : 'bits';

  function run(value = input, base = radix, target = precision) {
    setResult(demonstrateRounding(value, base, /^\d+$/.test(String(target).trim()) ? Number(target) : NaN));
  }

  function chooseBase(base) {
    if (base === radix) return;
    const [value, target] = PRESETS[base][0];
    setRadix(base);
    setInput(value);
    setPrecision(String(target));
    run(value, base, target);
  }

  function choosePreset(value, target) {
    setInput(value);
    setPrecision(String(target));
    run(value, radix, target);
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6">
        <div className="border-b border-zinc-100 pb-3">
          <h2 className="text-base font-semibold text-zinc-900">Rounding Methods</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Compare the four IEEE 754 rounding rules using significant {unit}, independently of the decimal32 converter's fixed precision.
          </p>
        </div>

        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            run();
          }}
        >
          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-zinc-700">Input base</legend>
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5">
              {[10, 2].map((base) => {
                const active = radix === base;
                return (
                  <button
                    key={base}
                    type="button"
                    aria-pressed={active}
                    onClick={() => chooseBase(base)}
                    className={`cursor-pointer rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
                      active
                        ? 'bg-white text-zinc-900 ring-1 ring-zinc-200'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {base === 10 ? 'Decimal (base 10)' : 'Binary (base 2)'}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <label className="space-y-1.5 text-xs font-semibold text-zinc-700">
              <span>Number</span>
              <input
                className={`${FIELD} font-mono`}
                value={input}
                maxLength={4096}
                onChange={(e) => {
                  setInput(e.target.value);
                  setResult(null);
                }}
                spellCheck={false}
                autoComplete="off"
                placeholder={radix === 10 ? '-1.55 or 1.25e-4' : '-1.101 or 0b1.01'}
              />
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-zinc-700">
              <span>Target significant {unit}</span>
              <input
                className={`${FIELD} font-mono`}
                type="text"
                inputMode="numeric"
                value={precision}
                onChange={(e) => {
                  setPrecision(e.target.value);
                  setResult(null);
                }}
                placeholder={`1–${MAX_PRECISION}`}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-zinc-600">
              Leading zeros are not significant. {radix === 10 ? 'Scientific notation uses e.' : 'Optional 0b prefix; p denotes a power of two.'}
            </p>
            <button
              type="submit"
              className="cursor-pointer rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900/25 active:bg-zinc-950"
            >
              Compare rounding methods
            </button>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-4" aria-label="Test vectors">
          <span className="mr-1 text-xs font-medium text-zinc-600">Test vectors:</span>
          {PRESETS[radix].map(([value, target]) => {
            const active = input.trim() === value && String(precision).trim() === String(target);
            return (
              <button
                key={value}
                type="button"
                onClick={() => choosePreset(value, target)}
                className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                  active
                    ? 'border-zinc-900 bg-zinc-900 font-medium text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100'
                }`}
              >
                {value} → {target}
              </button>
            );
          })}
        </div>
      </section>

      {result && !result.ok && (
        <section role="alert" className="rounded-xl border border-rose-200 bg-white p-5 text-sm text-rose-700">
          {result.error}
        </section>
      )}

      {result?.ok && (
        <div aria-live="polite" className="space-y-5">
          <section className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6">
            <div className="border-b border-zinc-100 pb-3">
              <h2 className="text-base font-semibold text-zinc-900">Rounding Breakdown</h2>
            </div>
            <p className="mt-3 break-all font-mono text-sm font-medium text-zinc-900">{result.original}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">Kept {unit}</dt>
                <dd className="mt-1 break-all font-mono font-semibold text-indigo-700">{result.kept}</dd>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">Discarded {unit}</dt>
                <dd className="mt-1 break-all font-mono font-semibold text-amber-700">{result.discarded || 'None'}</dd>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">First discarded</dt>
                <dd className="mt-1 font-mono font-semibold text-zinc-900">{result.firstDiscarded ?? '—'}</dd>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">Remaining nonzero?</dt>
                <dd className="mt-1 font-semibold text-zinc-900">{result.sticky ? 'Yes' : 'No'}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-zinc-600">
              {result.midpoint
                ? 'Exact midpoint: ties-to-even checks the parity of the last retained digit.'
                : 'Not an exact midpoint.'}
            </p>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6">
            <h2 className="border-b border-zinc-100 pb-3 text-base font-semibold text-zinc-900">
              Rounded Results
            </h2>
            <div className="divide-y divide-zinc-100">
              {result.results.map((row) => (
                <article key={row.mode} className="grid gap-2 py-4 first:pt-3 last:pb-0 sm:grid-cols-[1fr_1fr]">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900">{LABELS[row.mode][0]}</h3>
                    <p className="text-xs text-zinc-600">{LABELS[row.mode][1]}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="break-all font-mono text-lg font-semibold text-zinc-900">{row.value}</p>
                    <p className="break-all font-mono text-xs text-zinc-600">
                      {row.scientific} · base {result.radix}
                    </p>
                  </div>
                  <p className="text-xs text-zinc-600 sm:col-span-2">{row.reason}</p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
