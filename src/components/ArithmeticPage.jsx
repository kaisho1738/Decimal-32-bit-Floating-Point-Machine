import { useState } from 'react';
import Decimal32OutputCard from './Decimal32OutputCard.jsx';
import EncodingBreakdownCard from './EncodingBreakdownCard.jsx';
import { calculateDecimal32 } from '../engine/arithmetic.js';
import { ROUNDING_MODES } from '../engine/rounding.js';

const ROUNDING_LABELS = {
  [ROUNDING_MODES.TIES_TO_EVEN]: 'Round-to-nearest, ties-to-even',
  [ROUNDING_MODES.CHOP]: 'Chopping (toward zero)',
  [ROUNDING_MODES.ROUND_UP]: 'Round-up (toward +∞)',
  [ROUNDING_MODES.ROUND_DOWN]: 'Round-down (toward −∞)',
};

const OPERATIONS = [
  { id: 'subtract', label: 'Subtraction (A − B)', symbol: '−' },
  { id: 'divide', label: 'Division (A ÷ B)', symbol: '÷' },
];

const PRESETS = [
  { left: '12.5', right: '3.75', op: 'subtract', note: 'exact' },
  { left: '1', right: '1e-8', op: 'subtract', note: 'carry' },
  { left: '1234567', right: '0.5', op: 'subtract', note: 'tie' },
  { left: '5.5', right: '5.5', op: 'subtract', note: '+0' },
  { left: '9.999999e96', right: '-9.999999e96', op: 'subtract', note: 'overflow' },
  { left: 'Inf', right: 'Inf', op: 'subtract', note: 'invalid' },
  { left: '1', right: '3', op: 'divide', note: 'inexact' },
  { left: '1', right: '4', op: 'divide', note: 'exact' },
  { left: '5', right: '0', op: 'divide', note: 'div by 0' },
  { left: '0', right: '0', op: 'divide', note: 'invalid' },
  { left: '1e-101', right: '10', op: 'divide', note: 'underflow' },
  {
    left: '0x222049C5',
    leftFormat: 'hex',
    right: '0x22500001',
    rightFormat: 'hex',
    op: 'divide',
    note: 'hex',
  },
];

const INITIAL_LEFT = { text: '12.5', format: 'decimal' };
const INITIAL_RIGHT = { text: '3.75', format: 'decimal' };
const INITIAL_OPERATION = 'subtract';
const INITIAL_MODE = ROUNDING_MODES.TIES_TO_EVEN;

const FIELD =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder-zinc-500 transition focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10';

function OperandFields({ name, label, operand, onChange, error }) {
  return (
    <fieldset className="min-w-0 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <legend className="text-xs font-semibold text-zinc-700">{label}</legend>
        <div
          className="inline-flex rounded-md border border-zinc-200 bg-zinc-100 p-0.5"
          role="group"
          aria-label={`${label} format`}
        >
          {[
            ['decimal', 'DEC'],
            ['hex', 'HEX'],
          ].map(([fmt, text]) => {
            const active = operand.format === fmt;
            return (
              <button
                key={fmt}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...operand, format: fmt })}
                className={`cursor-pointer rounded px-2 py-0.5 font-mono text-[11px] font-medium transition ${
                  active
                    ? 'bg-white text-zinc-900 ring-1 ring-zinc-200'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {text}
              </button>
            );
          })}
        </div>
      </div>

      <label htmlFor={`${name}-value`} className="sr-only">
        {label} value
      </label>
      <input
        id={`${name}-value`}
        className={`${FIELD} font-mono ${error ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20' : ''}`}
        value={operand.text}
        onChange={(event) => onChange({ ...operand, text: event.target.value })}
        placeholder={operand.format === 'hex' ? 'e.g. 0x22500001' : 'e.g. -1.25 or Inf'}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${name}-error` : undefined}
        spellCheck={false}
        autoComplete="off"
      />
      {error && (
        <p id={`${name}-error`} role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export default function ArithmeticPage() {
  const [left, setLeft] = useState(INITIAL_LEFT);
  const [right, setRight] = useState(INITIAL_RIGHT);
  const [operation, setOperation] = useState(INITIAL_OPERATION);
  const [roundingMode, setRoundingMode] = useState(INITIAL_MODE);
  const [calculation, setCalculation] = useState(() =>
    calculateDecimal32({
      left: INITIAL_LEFT,
      right: INITIAL_RIGHT,
      operation: INITIAL_OPERATION,
      roundingMode: INITIAL_MODE,
    })
  );

  function compute(next = {}) {
    setCalculation(
      calculateDecimal32({
        left: next.left ?? left,
        right: next.right ?? right,
        operation: next.operation ?? operation,
        roundingMode: next.roundingMode ?? roundingMode,
      })
    );
  }

  function run(event) {
    event.preventDefault();
    compute();
  }

  function updateOperand(setter, value) {
    setter(value);
    setCalculation(null);
  }

  function chooseOperation(nextOp) {
    setOperation(nextOp);
    compute({ operation: nextOp });
  }

  function chooseRoundingMode(nextMode) {
    setRoundingMode(nextMode);
    compute({ roundingMode: nextMode });
  }

  function choosePreset(preset) {
    const nextLeft = { text: preset.left, format: preset.leftFormat ?? 'decimal' };
    const nextRight = { text: preset.right, format: preset.rightFormat ?? 'decimal' };
    setLeft(nextLeft);
    setRight(nextRight);
    setOperation(preset.op);
    compute({ left: nextLeft, right: nextRight, operation: preset.op });
  }

  const error = calculation?.ok === false ? calculation : null;
  const opSymbol = operation === 'subtract' ? '−' : '÷';

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6">
        <div className="border-b border-zinc-100 pb-3">
          <h2 className="text-base font-semibold text-zinc-900">Decimal32 Arithmetic</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Decimal operands are converted using ties-to-even. The selected rounding mode applies to the exact result.
          </p>
        </div>

        <form className="mt-4 space-y-4" onSubmit={run}>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
            <OperandFields
              name="left"
              label="Operand A"
              operand={left}
              onChange={(value) => updateOperand(setLeft, value)}
              error={error?.field === 'left' ? error.error : undefined}
            />
            <div
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 font-mono text-lg font-semibold text-zinc-700 sm:flex"
              aria-hidden="true"
            >
              {opSymbol}
            </div>
            <OperandFields
              name="right"
              label="Operand B"
              operand={right}
              onChange={(value) => updateOperand(setRight, value)}
              error={error?.field === 'right' ? error.error : undefined}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
            <fieldset>
              <legend className="mb-1.5 text-xs font-semibold text-zinc-700">Operation</legend>
              <div className="inline-flex w-full rounded-lg border border-zinc-200 bg-zinc-100 p-0.5">
                {OPERATIONS.map((op) => {
                  const active = operation === op.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => chooseOperation(op.id)}
                      className={`flex-1 cursor-pointer rounded-md px-3 py-2 text-sm font-medium transition ${
                        active
                          ? 'bg-white text-zinc-900 ring-1 ring-zinc-200'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {op.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <label htmlFor="arithmetic-rounding-mode" className="block text-xs font-semibold text-zinc-700">
                Rounding mode
              </label>
              <select
                id="arithmetic-rounding-mode"
                className={FIELD}
                value={roundingMode}
                onChange={(event) => chooseRoundingMode(event.target.value)}
              >
                {Object.entries(ROUNDING_LABELS).map(([mode, label]) => (
                  <option key={mode} value={mode}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="cursor-pointer rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900/25 active:bg-zinc-950"
            >
              Calculate
            </button>
            {error && !error.field && (
              <p role="alert" className="text-sm font-medium text-rose-700">
                {error.error}
              </p>
            )}
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-4" aria-label="Test vectors">
          <span className="mr-1 text-xs font-medium text-zinc-600">Test vectors:</span>
          {PRESETS.map((preset) => {
            const active =
              left.text.trim() === preset.left &&
              right.text.trim() === preset.right &&
              operation === preset.op &&
              left.format === (preset.leftFormat ?? 'decimal') &&
              right.format === (preset.rightFormat ?? 'decimal');
            return (
              <button
                key={`${preset.left}-${preset.op}-${preset.right}`}
                type="button"
                onClick={() => choosePreset(preset)}
                className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                  active
                    ? 'border-zinc-900 bg-zinc-900 font-medium text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100'
                }`}
              >
                {preset.left} {preset.op === 'subtract' ? '−' : '÷'} {preset.right}
                <span className={`ml-1.5 font-sans ${active ? 'text-zinc-300' : 'text-zinc-500'}`}>
                  {preset.note}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {calculation?.ok && (
        <div className="space-y-5" aria-live="polite">
          <Decimal32OutputCard result={calculation.result} decimal={calculation.decimal} />
          <EncodingBreakdownCard result={calculation.result} />
          <section className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6">
            <h2 className="border-b border-zinc-100 pb-3 text-base font-semibold text-zinc-900">
              Calculation Steps
            </h2>
            <ol className="divide-y divide-zinc-100">
              {calculation.steps.map(({ title, detail }, index) => (
                <li key={`${index}-${title}`} className="flex gap-3.5 py-3 first:pt-3.5 last:pb-0">
                  <span className="mt-0.5 w-6 shrink-0 font-mono text-xs font-semibold text-zinc-500">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
                    <p className="mt-0.5 break-words text-sm text-zinc-600">{detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}
