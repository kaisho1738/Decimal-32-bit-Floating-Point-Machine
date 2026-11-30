import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

const CATEGORY_BADGE_STYLES = {
  finite: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  subnormal: 'border-amber-200 bg-amber-50 text-amber-700',
  zero: 'border-slate-200 bg-slate-100 text-slate-700',
  infinity: 'border-violet-200 bg-violet-50 text-violet-700',
  qnan: 'border-rose-200 bg-rose-50 text-rose-700',
  snan: 'border-rose-200 bg-rose-50 text-rose-700',
};

function CopyButton({ textToCopy, label }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback ignored if clipboard permission unavailablea
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={label}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-600" />
          <span className="text-emerald-600">Copied</span>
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
      label: 'Sign · 1b',
      bits: result.fields.sign,
      pillClass: 'border-rose-200 bg-rose-50/90 text-rose-950',
    },
    {
      label: 'Comb · 5b',
      bits: result.fields.combination,
      pillClass: 'border-amber-200 bg-amber-50/90 text-amber-950',
    },
    {
      label: 'Exp Cont · 6b',
      bits: result.fields.exponentContinuation,
      pillClass: 'border-indigo-200 bg-indigo-50/90 text-indigo-950',
    },
    {
      label: 'DPD 1 · 10b',
      bits: result.fields.dpd1,
      pillClass: 'border-teal-200 bg-teal-50/90 text-teal-950',
    },
    {
      label: 'DPD 2 · 10b',
      bits: result.fields.dpd2,
      pillClass: 'border-teal-200 bg-teal-50/90 text-teal-950',
    },
  ];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <h2 className="text-base font-semibold text-slate-900">
          IEEE 754 Decimal32 Output
        </h2>
        <div className="flex flex-wrap items-center gap-1.5">
          {result.flags.invalidOperation && (
            <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
              Invalid operation
            </span>
          )}
          {result.flags.divisionByZero && (
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
              Division by zero
            </span>
          )}
          {result.flags.overflow && (
            <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
              Overflow
            </span>
          )}
          {result.flags.underflow && (
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
              Underflow
            </span>
          )}
          {result.flags.inexact && (
            <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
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

      {decimal !== undefined && (
        <div className="mb-5">
          <h3 className="mb-2 text-xs font-medium text-slate-600">Decimal</h3>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-base font-medium text-slate-900">
            {decimal}
          </div>
        </div>
      )}

      {/* Binary representation */}
      <div className="mb-5">
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="text-xs font-medium text-slate-600">
            Binary Representation (32-bit, Spaced)
          </h3>
          <CopyButton
            textToCopy={result.binarySpaced}
            label="Copy spaced 32-bit binary"
          />
        </div>

        <div className="flex flex-wrap items-start gap-2.5">
          {bitGroups.map((group) => (
            <div key={group.label} className="flex flex-col items-center gap-1.5">
              <div
                className={`rounded-full border px-3.5 py-1.5 font-mono text-sm font-medium tracking-wider sm:text-base ${group.pillClass}`}
              >
                {group.bits}
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                {group.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Hexadecimal representation */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-medium text-slate-600">Hexadecimal</h3>
          <CopyButton textToCopy={result.hex} label="Copy hexadecimal value" />
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-base font-medium text-slate-900">
          {result.hex}
        </div>
      </div>
    </section>
  );
}
