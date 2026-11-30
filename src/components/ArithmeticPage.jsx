import { useState } from 'react';
import Decimal32OutputCard from './Decimal32OutputCard.jsx';
import { calculateDecimal32 } from '../engine/arithmetic.js';
import { ROUNDING_MODES } from '../engine/rounding.js';

const ROUNDING_LABELS = {
  [ROUNDING_MODES.TIES_TO_EVEN]: 'Round-to-nearest, ties-to-even',
  [ROUNDING_MODES.CHOP]: 'Chopping (toward zero)',
  [ROUNDING_MODES.ROUND_UP]: 'Round-up (toward +∞)',
  [ROUNDING_MODES.ROUND_DOWN]: 'Round-down (toward −∞)',
};

const FIELD = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30';

function OperandFields({ name, label, operand, onChange, error }) {
  return (
    <fieldset className="min-w-0 space-y-2 rounded-lg border border-slate-200 px-3 pb-3">
      <legend className="px-1 text-xs font-semibold text-slate-600">{label}</legend>
      <label htmlFor={`${name}-format`} className="sr-only">{label} format</label>
      <select
        id={`${name}-format`}
        className={FIELD}
        value={operand.format}
        onChange={(event) => onChange({ ...operand, format: event.target.value })}
      >
        <option value="decimal">Decimal</option>
        <option value="hex">IEEE Hex</option>
      </select>
      <label htmlFor={`${name}-value`} className="sr-only">{label} value</label>
      <input
        id={`${name}-value`}
        className={`${FIELD} font-mono`}
        value={operand.text}
        onChange={(event) => onChange({ ...operand, text: event.target.value })}
        placeholder={operand.format === 'hex' ? 'e.g. 0x22500001' : 'e.g. -1.25 or Inf'}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${name}-error` : undefined}
        spellCheck={false}
        autoComplete="off"
      />
      {error && <p id={`${name}-error`} role="alert" className="text-xs font-medium text-rose-700">{error}</p>}
    </fieldset>
  );
}

export default function ArithmeticPage() {
  const [left, setLeft] = useState({ text: '12.5', format: 'decimal' });
  const [right, setRight] = useState({ text: '3.75', format: 'decimal' });
  const [operation, setOperation] = useState('subtract');
  const [roundingMode, setRoundingMode] = useState(ROUNDING_MODES.TIES_TO_EVEN);
  const [calculation, setCalculation] = useState(null);

  function run(event) {
    event.preventDefault();
    setCalculation(calculateDecimal32({ left, right, operation, roundingMode }));
  }

  function updateField(setField, value) {
    setField(value);
    setCalculation(null);
  }

  const error = calculation?.ok === false ? calculation : null;

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Decimal32 arithmetic</h2>
        <p className="mt-1 text-sm text-slate-600">
          Decimal operands are converted using ties-to-even. The selected rounding mode applies to the result.
        </p>
        <form className="mt-5 space-y-4" onSubmit={run}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OperandFields
              name="left"
              label="Left operand"
              operand={left}
              onChange={(value) => updateField(setLeft, value)}
              error={error?.field === 'left' ? error.error : undefined}
            />
            <OperandFields
              name="right"
              label="Right operand"
              operand={right}
              onChange={(value) => updateField(setRight, value)}
              error={error?.field === 'right' ? error.error : undefined}
            />
            <div className="space-y-1">
              <label htmlFor="arithmetic-operation" className="block text-xs font-semibold text-slate-600">Operation</label>
              <select
                id="arithmetic-operation"
                className={FIELD}
                value={operation}
                onChange={(event) => updateField(setOperation, event.target.value)}
              >
                <option value="subtract">Subtraction</option>
                <option value="divide">Division</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="arithmetic-rounding-mode" className="block text-xs font-semibold text-slate-600">Rounding mode</label>
              <select
                id="arithmetic-rounding-mode"
                className={FIELD}
                value={roundingMode}
                onChange={(event) => updateField(setRoundingMode, event.target.value)}
              >
                {Object.entries(ROUNDING_LABELS).map(([mode, label]) => (
                  <option key={mode} value={mode}>{label}</option>
                ))}
              </select>
            </div>
          </div>
          <button type="submit" className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/30">
            Calculate
          </button>
          {error && !error.field && <p role="alert" className="text-sm text-rose-700">{error.error}</p>}
        </form>
      </section>

      {calculation?.ok && (
        <div className="space-y-5" aria-live="polite">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">Calculation steps</h2>
            <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm text-slate-700">
              {calculation.steps.map(({ title, detail }) => (
                <li key={title}>
                  <h3 className="font-semibold text-slate-900">{title}</h3>
                  <p className="break-words">{detail}</p>
                </li>
              ))}
            </ol>
          </section>
          <Decimal32OutputCard result={calculation.result} decimal={calculation.decimal} />
        </div>
      )}
    </div>
  );
}
