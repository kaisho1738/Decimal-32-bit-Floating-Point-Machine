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
const FIELD = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30';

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
    setRadix(base); setInput(value); setPrecision(String(target)); run(value, base, target);
  }
  function choosePreset(value, target) {
    setInput(value); setPrecision(String(target)); run(value, radix, target);
  }
  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Rounding methods</h2>
        <p className="mt-1 text-sm text-slate-600">Compare the four IEEE 754 rounding rules using significant {unit}, independently of the decimal32 converter's fixed precision.</p>
        <form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); run(); }}>
          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-slate-600">Input base</legend>
            <div className="flex gap-2">
              {[10, 2].map((base) => <button key={base} type="button" aria-pressed={radix === base} onClick={() => chooseBase(base)} className={`rounded-lg border px-4 py-2 text-sm font-medium ${radix === base ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-300 text-slate-600'}`}>{base === 10 ? 'Decimal (base 10)' : 'Binary (base 2)'}</button>)}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <label className="space-y-1 text-xs font-semibold text-slate-600">Number
              <input className={`${FIELD} font-mono`} value={input} maxLength={4096} onChange={(e) => {setInput(e.target.value); setResult(null);}} spellCheck={false} autoComplete="off" placeholder={radix === 10 ? '-1.55 or 1.25e-4' : '-1.101 or 0b1.01'}/>
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-600">Target significant {unit}
              <input className={FIELD} type="text" inputMode="numeric" value={precision} onChange={(e) => {setPrecision(e.target.value); setResult(null);}} placeholder={`1–${MAX_PRECISION}`}/>
            </label>
          </div>
          <p className="text-xs text-slate-500">Leading zeros are not significant. {radix === 10 ? 'Scientific notation uses e.' : 'Optional 0b prefix; p denotes a power of two.'}</p>
          <button type="submit" className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/30">Compare rounding methods</button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Example inputs">
          {PRESETS[radix].map(([value, target]) => <button key={value} type="button" onClick={() => choosePreset(value, target)} className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 font-mono text-xs text-slate-700 hover:bg-blue-50">{value} → {target}</button>)}
        </div>
      </section>
      {result && !result.ok && <section role="alert" className="rounded-xl border border-rose-200 bg-white p-5 text-sm text-rose-700">{result.error}</section>}
      {result?.ok && <div aria-live="polite" className="space-y-5">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h2 className="text-base font-semibold">Rounding breakdown</h2>
          <p className="mt-2 break-all font-mono text-sm">{result.original}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-slate-500">Kept {unit}</dt><dd className="mt-1 break-all font-mono text-blue-700">{result.kept}</dd></div>
            <div><dt className="text-xs text-slate-500">Discarded {unit}</dt><dd className="mt-1 break-all font-mono text-amber-700">{result.discarded || 'None'}</dd></div>
            <div><dt className="text-xs text-slate-500">First discarded</dt><dd className="mt-1 font-mono">{result.firstDiscarded ?? '—'}</dd></div>
            <div><dt className="text-xs text-slate-500">Remaining nonzero?</dt><dd className="mt-1">{result.sticky ? 'Yes' : 'No'}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-slate-600">{result.midpoint ? 'Exact midpoint: ties-to-even checks the parity of the last retained digit.' : 'Not an exact midpoint.'}</p>
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h2 className="border-b border-slate-100 pb-3 text-base font-semibold">Rounded results</h2>
          <div className="divide-y divide-slate-100">
            {result.results.map((row) => <article key={row.mode} className="grid gap-2 py-4 sm:grid-cols-[1fr_1fr]">
              <div><h3 className="text-sm font-semibold">{LABELS[row.mode][0]}</h3><p className="text-xs text-slate-500">{LABELS[row.mode][1]}</p></div>
              <div className="min-w-0"><p className="break-all font-mono text-lg font-semibold text-slate-900">{row.value}</p><p className="break-all font-mono text-xs text-slate-500">{row.scientific} · base {result.radix}</p></div>
              <p className="text-xs text-slate-600 sm:col-span-2">{row.reason}</p>
            </article>)}
          </div>
        </section>
      </div>}
    </div>
  );
}
