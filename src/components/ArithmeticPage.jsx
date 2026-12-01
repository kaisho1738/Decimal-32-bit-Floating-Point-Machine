import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { ROUNDING_MODES } from '../engine/rounding.js';
import {
  computeDecimal32Operation,
  MODE_NAMES,
  OPERATIONS,
  OPERAND_FORMATS,
} from '../engine/arithmetic.js';
import Decimal32OutputCard from './Decimal32OutputCard.jsx';
import EncodingBreakdownCard from './EncodingBreakdownCard.jsx';

const MODE_ORDER = [
  ROUNDING_MODES.TIES_TO_EVEN,
  ROUNDING_MODES.CHOP,
  ROUNDING_MODES.ROUND_UP,
  ROUNDING_MODES.ROUND_DOWN,
];

const OPERATION_LABELS = {
  [OPERATIONS.SUBTRACT]: 'Subtraction (A − B)',
  [OPERATIONS.DIVIDE]: 'Division (A ÷ B)',
};

// Each preset fills both operands, the operation and the formats.
const PRESETS = [
  { a: '1.234567', b: '1.234566', op: OPERATIONS.SUBTRACT, note: 'exact' },
  { a: '1', b: '1e-8', op: OPERATIONS.SUBTRACT, note: 'carry' },
  { a: '1234567', b: '0.5', op: OPERATIONS.SUBTRACT, note: 'tie' },
  { a: '5.5', b: '5.5', op: OPERATIONS.SUBTRACT, note: '+0' },
  { a: '9.999999e96', b: '-9.999999e96', op: OPERATIONS.SUBTRACT, note: 'overflow' },
  { a: 'Inf', b: 'Inf', op: OPERATIONS.SUBTRACT, note: 'invalid' },
  { a: '1', b: '3', op: OPERATIONS.DIVIDE, note: 'inexact' },
  { a: '1', b: '4', op: OPERATIONS.DIVIDE, note: 'exact' },
  { a: '5', b: '0', op: OPERATIONS.DIVIDE, note: 'div by 0' },
  { a: '0', b: '0', op: OPERATIONS.DIVIDE, note: 'invalid' },
  { a: '1e-101', b: '10', op: OPERATIONS.DIVIDE, note: 'underflow' },
  { a: '0x222049C5', aFormat: OPERAND_FORMATS.HEX, b: '0x22500001', bFormat: OPERAND_FORMATS.HEX, op: OPERATIONS.DIVIDE, note: 'hex' },
];

const FIELD =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30';

const FLAG_BADGES = [
  ['invalid', 'Invalid operation', 'border-rose-200 bg-rose-50 text-rose-700'],
  ['divideByZero', 'Divide by zero', 'border-rose-200 bg-rose-50 text-rose-700'],
  ['overflow', 'Overflow', 'border-rose-200 bg-rose-50 text-rose-700'],
  ['underflow', 'Underflow', 'border-amber-200 bg-amber-50 text-amber-700'],
  ['inexact', 'Inexact', 'border-slate-200 bg-slate-100 text-slate-600'],
];

function OperandField({ label, value, format, onValue, onFormat }) {
  const isHex = format === OPERAND_FORMATS.HEX;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label htmlFor={`operand-${label}`} className="text-xs font-semibold text-slate-600">
          Operand {label}
        </label>
        <div className="flex gap-1" role="group" aria-label={`Operand ${label} format`}>
          {[
            [OPERAND_FORMATS.DECIMAL, 'Decimal'],
            [OPERAND_FORMATS.HEX, 'Hex'],
          ].map(([id, text]) => (
            <button
              key={id}
              type="button"
              aria-pressed={format === id}
              onClick={() => onFormat(id)}
              className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium ${
                format === id
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-300 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      </div>
      <input
        id={`operand-${label}`}
        className={`${FIELD} font-mono`}
        value={value}
        onChange={(e) => onValue(e.target.value)}
        spellCheck={false}
        autoComplete="off"
        placeholder={isHex ? '0x222049C5' : '-123.45, 1.25e-4, Inf, qNaN'}
      />
    </div>
  );
}

export default function ArithmeticPage() {
  const [a, setA] = useState('1');
  const [b, setB] = useState('3');
  const [aFormat, setAFormat] = useState(OPERAND_FORMATS.DECIMAL);
  const [bFormat, setBFormat] = useState(OPERAND_FORMATS.DECIMAL);
  const [operation, setOperation] = useState(OPERATIONS.DIVIDE);
  const [mode, setMode] = useState(ROUNDING_MODES.TIES_TO_EVEN);
  const [result, setResult] = useState(() =>
    computeDecimal32Operation({ a: '1', b: '3', operation: OPERATIONS.DIVIDE }),
  );

  function run(next = {}) {
    setResult(
      computeDecimal32Operation({
        a: next.a ?? a,
        b: next.b ?? b,
        aFormat: next.aFormat ?? aFormat,
        bFormat: next.bFormat ?? bFormat,
        operation: next.operation ?? operation,
        mode: next.mode ?? mode,
      }),
    );
  }

  function choosePreset(preset) {
    const next = {
      a: preset.a,
      b: preset.b,
      aFormat: preset.aFormat ?? OPERAND_FORMATS.DECIMAL,
      bFormat: preset.bFormat ?? OPERAND_FORMATS.DECIMAL,
      operation: preset.op,
    };
    setA(next.a);
    setB(next.b);
    setAFormat(next.aFormat);
    setBFormat(next.bFormat);
    setOperation(next.operation);
    run(next);
  }

  const symbol = operation === OPERATIONS.SUBTRACT ? '−' : '÷';
  const activeFlags = result?.ok ? FLAG_BADGES.filter(([key]) => result.flags[key]) : [];

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Decimal32 arithmetic</h2>
        <p className="mt-1 text-sm text-slate-600">
          Subtract or divide two decimal32 values. Operands can be decimal numbers or decimal32
          hex. The result is computed exactly, then rounded once to 7 digits with the method you
          choose.
        </p>

        <form
          className="mt-5 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            run();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
            <OperandField
              label="A"
              value={a}
              format={aFormat}
              onValue={(v) => {
                setA(v);
                setResult(null);
              }}
              onFormat={(f) => {
                setAFormat(f);
                setResult(null);
              }}
            />
            <div className="hidden pb-2.5 text-xl font-semibold text-slate-400 sm:block" aria-hidden="true">
              {symbol}
            </div>
            <OperandField
              label="B"
              value={b}
              format={bFormat}
              onValue={(v) => {
                setB(v);
                setResult(null);
              }}
              onFormat={(f) => {
                setBFormat(f);
                setResult(null);
              }}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className="mb-2 text-xs font-semibold text-slate-600">Operation</legend>
              <div className="flex flex-wrap gap-2">
                {Object.values(OPERATIONS).map((op) => (
                  <button
                    key={op}
                    type="button"
                    aria-pressed={operation === op}
                    onClick={() => {
                      setOperation(op);
                      setResult(null);
                    }}
                    className={`cursor-pointer rounded-lg border px-4 py-2 text-sm font-medium ${
                      operation === op
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {OPERATION_LABELS[op]}
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="space-y-2 text-xs font-semibold text-slate-600">
              Rounding method
              <select
                className={FIELD}
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value);
                  setResult(null);
                }}
              >
                {MODE_ORDER.map((m) => (
                  <option key={m} value={m}>
                    {MODE_NAMES[m]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="submit"
            className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          >
            Compute
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2" aria-label="Example inputs">
          {PRESETS.map((preset) => (
            <button
              key={`${preset.a}-${preset.op}-${preset.b}`}
              type="button"
              onClick={() => choosePreset(preset)}
              className="cursor-pointer rounded-full border border-slate-200 bg-slate-100 px-3 py-1 font-mono text-xs text-slate-700 hover:bg-blue-50"
            >
              {preset.a} {preset.op === OPERATIONS.SUBTRACT ? '−' : '÷'} {preset.b}
              <span className="ml-1.5 font-sans text-slate-400">{preset.note}</span>
            </button>
          ))}
        </div>
      </section>

      {result && !result.ok && (
        <section
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-white p-5 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{result.error}</span>
        </section>
      )}

      {result?.ok && (
        <div aria-live="polite" className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="text-base font-semibold text-slate-900">Result</h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {activeFlags.map(([key, text, style]) => (
                  <span key={key} className={`rounded-md border px-2 py-0.5 text-xs font-medium ${style}`}>
                    {text}
                  </span>
                ))}
              </div>
            </div>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-xs text-slate-500">Decimal (scientific)</dt>
                <dd className="mt-1 break-all font-mono text-lg font-semibold text-slate-900">
                  {result.decimal.scientific}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-slate-500">Decimal (positional)</dt>
                <dd className="mt-1 break-all font-mono text-lg font-semibold text-slate-900">
                  {result.decimal.plain ?? '—'}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-slate-500">
              Method: {MODE_NAMES[result.mode]}
            </p>
          </section>

          <Decimal32OutputCard result={result.encoded} />
          <EncodingBreakdownCard result={result.encoded} />

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">
              Step-by-step solution
            </h2>
            <ol className="mt-4 space-y-3">
              {result.steps.map((step, index) => (
                <li key={`${index}-${step.title}`} className="flex gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900">{step.title}</h3>
                    <p className="break-words text-sm text-slate-600">{step.detail}</p>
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