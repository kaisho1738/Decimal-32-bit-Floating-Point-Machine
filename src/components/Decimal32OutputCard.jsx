import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

const CATEGORY_BADGE_STYLES = {
  finite: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  subnormal: 'border-amber-200 bg-amber-50 text-amber-800',
  zero: 'border-zinc-200 bg-zinc-100 text-zinc-800',
  infinity: 'border-violet-200 bg-violet-50 text-violet-800',
  qnan: 'border-rose-200 bg-rose-50 text-rose-800',
  snan: 'border-rose-200 bg-rose-50 text-rose-800',
};

function CopyButton({ textToCopy, label }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback ignored if clipboard permission unavailable
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={label}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-700" />
          <span className="text-emerald-700">Copied</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          <span>Copy</span>
        </>
      )}
    </button>
  );
}

export default function Decimal32OutputCard({ result, decimal }) {
  if (!result || !result.ok) {
    return null;
  }

  const badgeStyle = CATEGORY_BADGE_STYLES[result.category] || CATEGORY_BADGE_STYLES.finite;

  const bitGroups = [
    {
      label: 'Sign',
      range: 'b31 · 1b',
      bits: result.fields.sign,
      accent: 'border-t-rose-500 bg-rose-50/50 text-rose-950',
      flex: 'sm:flex-[1_1_0%]',
    },
    {
      label: 'Comb',
      range: 'b30–26 · 5b',
      bits: result.fields.combination,
      accent: 'border-t-amber-500 bg-amber-50/50 text-amber-950',
      flex: 'sm:flex-[2.2_1_0%]',
    },
    {
      label: 'Exp Cont',
      range: 'b25–20 · 6b',
      bits: result.fields.exponentContinuation,
      accent: 'border-t-indigo-500 bg-indigo-50/50 text-indigo-950',
      flex: 'sm:flex-[2.5_1_0%]',
    },
    {
      label: 'DPD 1',
      range: 'b19–10 · 10b',
      bits: result.fields.dpd1,
      accent: 'border-t-teal-500 bg-teal-50/50 text-teal-950',
      flex: 'sm:flex-[4_1_0%]',
    },
    {
      label: 'DPD 2',
      range: 'b9–0 · 10b',
      bits: result.fields.dpd2,
      accent: 'border-t-teal-600 bg-teal-50/50 text-teal-950',
      flex: 'sm:flex-[4_1_0%]',
    },
  ];

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <h2 className="text-base font-semibold text-zinc-900">
          IEEE 754 Decimal32 Output
        </h2>
        <div className="flex flex-wrap items-center gap-1.5">
          {result.flags.invalidOperation && (
            <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800">
              Invalid operation
            </span>
          )}
          {result.flags.divisionByZero && (
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
              Division by zero
            </span>
          )}
          {result.flags.overflow && (
            <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800">
              Overflow
            </span>
          )}
          {result.flags.underflow && (
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
              Underflow
            </span>
          )}
          {result.flags.inexact && (
            <span className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700">
              Inexact (Rounded)
            </span>
          )}
          <span
            className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${badgeStyle}`}
          >
            {result.label}
          </span>
        </div>
      </div>

      {/* Primary summary: Decimal (when provided) + Hexadecimal */}
      <div className={`mb-5 grid gap-3 ${decimal !== undefined ? 'sm:grid-cols-2' : ''}`}>
        {decimal !== undefined && (
          <div className="min-w-0 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
                Decimal Result
              </h3>
              <CopyButton textToCopy={decimal} label="Copy decimal value" />
            </div>
            <div className="mt-1 break-all font-mono text-lg font-semibold text-zinc-900">
              {decimal}
            </div>
          </div>
        )}

        <div className="min-w-0 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
              Hexadecimal
            </h3>
            <CopyButton textToCopy={result.hex} label="Copy hexadecimal value" />
          </div>
          <div className="mt-1 font-mono text-lg font-semibold text-zinc-900">
            {result.hex}
          </div>
        </div>
      </div>

      {/* Contiguous 32-bit Register Bar */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
            32-Bit Register (DPD)
          </h3>
          <CopyButton
            textToCopy={result.binarySpaced}
            label="Copy spaced 32-bit binary"
          />
        </div>

        <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-zinc-200 sm:flex">
          {bitGroups.map((group, idx) => (
            <div
              key={group.label}
              className={`min-w-0 border-t-[3px] px-2.5 py-2.5 text-center ${group.accent} ${group.flex} ${
                idx > 0 ? 'sm:border-l sm:border-l-zinc-200' : ''
              } ${idx >= 2 ? 'border-b border-b-zinc-200 sm:border-b-0' : 'border-b border-b-zinc-200 sm:border-b-0'} ${
                idx === 4 ? 'col-span-2 sm:col-span-1' : ''
              } ${idx % 2 === 1 ? 'border-l border-l-zinc-200' : ''}`}
            >
              <div className="font-mono text-xs font-semibold tracking-wider sm:text-[13px]">
                {group.bits}
              </div>
              <div className="mt-1 text-[11px] font-medium text-zinc-700">
                {group.label}
              </div>
              <div className="font-mono text-[10px] text-zinc-600">
                {group.range}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
