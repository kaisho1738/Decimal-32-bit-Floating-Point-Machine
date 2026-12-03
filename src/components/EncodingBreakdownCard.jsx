export default function EncodingBreakdownCard({ result }) {
  if (!result || !result.ok) {
    return null;
  }

  const isSpecial =
    result.category === 'infinity' ||
    result.category === 'qnan' ||
    result.category === 'snan';

  const signText = result.sign === 1 ? 'Negative (1)' : 'Positive (0)';
  const significandText = isSpecial ? 'N/A (Special)' : result.significand;
  const exponentText = isSpecial
    ? result.category === 'infinity'
      ? 'Comb = 11110 (∞)'
      : result.category === 'snan'
      ? 'Comb = 11111 (sNaN)'
      : 'Comb = 11111 (qNaN)'
    : `q = ${result.exponent} (Biased E = ${result.biasedExponent})`;

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6">
      <div className="mb-4 border-b border-zinc-100 pb-3">
        <h2 className="text-base font-semibold text-zinc-900">
          Encoding Breakdown
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
            Sign
          </div>
          <div className="mt-1 text-sm font-semibold text-zinc-900">
            {signText}
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
            Significand (7 digits)
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-zinc-900">
            {significandText}
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
            Exponent
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-zinc-900">
            {exponentText}
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
            DPD Declets
          </div>
          {isSpecial ? (
            <div className="mt-1 font-mono text-xs font-medium text-zinc-600">
              Payload zeros
            </div>
          ) : (
            <div className="mt-1 space-y-0.5 font-mono text-xs font-medium text-zinc-900">
              <div>
                {result.decletDigits[0]} → {result.fields.dpd1}
              </div>
              <div>
                {result.decletDigits[1]} → {result.fields.dpd2}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
