import { ROUNDING_MODES, roundDecimalDigits } from './rounding.js';

export const MAX_PRECISION = 1000;
export const MAX_INPUT_LENGTH = 4096;
export const ROUNDING_ORDER = [
  ROUNDING_MODES.CHOP, ROUNDING_MODES.ROUND_UP,
  ROUNDING_MODES.ROUND_DOWN, ROUNDING_MODES.TIES_TO_EVEN,
];

/** Parse exactly: value = (-1)^sign * digits * radix^exponent. */
function parseInput(raw, radix) {
  if (radix !== 10 && radix !== 2) throw new Error('Choose decimal or binary.');
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('Enter a number.');
  if (raw.length > MAX_INPUT_LENGTH) throw new Error(`Input is limited to ${MAX_INPUT_LENGTH} characters.`);
  const pattern = radix === 10
    ? /^([+-]?)(\d+(?:\.\d*)?|\.\d+)(?:[eE]([+-]?\d+))?$/
    : /^([+-]?)(?:0[bB])?([01]+(?:\.[01]*)?|\.[01]+)(?:[pP]([+-]?\d+))?$/;
  const match = pattern.exec(raw.trim());
  if (!match) throw new Error(radix === 10
    ? 'Enter a finite decimal number, e.g. -1.55 or 1.25e-4.'
    : 'Enter a finite binary number using only 0 and 1, e.g. -1.101 or 0b1.01.');
  const [, sign, mantissa, power] = match;
  const [whole, fraction = ''] = mantissa.split('.');
  const digits = (whole + fraction).replace(/^0+/, '') || '0';
  return { negative: sign === '-', digits, exponent: BigInt(power ?? '0') - BigInt(fraction.length) };
}

/** Round a binary coefficient; the first discarded bit and remaining bits
 * distinguish an exact midpoint from a value above it. No Number arithmetic. */
export function roundBinaryDigits(digits, precision, mode, negative = false) {
  if (!/^[01]+$/.test(digits)) throw new Error('Invalid binary coefficient.');
  if (!Number.isInteger(precision) || precision < 1) throw new Error('Invalid precision.');
  if (!ROUNDING_ORDER.includes(mode)) throw new Error('Invalid rounding mode.');
  if (digits.length <= precision) return { digits, carry: false, inexact: false };
  const kept = digits.slice(0, precision);
  const tail = digits.slice(precision);
  const inexact = tail.includes('1');
  const increment = inexact && (
    (mode === ROUNDING_MODES.ROUND_UP && !negative) ||
    (mode === ROUNDING_MODES.ROUND_DOWN && negative) ||
    (mode === ROUNDING_MODES.TIES_TO_EVEN && tail[0] === '1' &&
      (tail.slice(1).includes('1') || kept.endsWith('1')))
  );
  if (!increment) return { digits: kept, carry: false, inexact };
  const incremented = (BigInt('0b' + kept) + 1n).toString(2).padStart(precision, '0');
  const carry = incremented.length > precision;
  return { digits: carry ? incremented.slice(0, precision) : incremented, carry, inexact };
}

function scientific(digits, exponent, negative, radix) {
  const sign = negative ? '-' : '';
  if (digits === '0') return sign + '0';
  const power = exponent + BigInt(digits.length - 1);
  const coefficient = digits.length > 1 ? digits[0] + '.' + digits.slice(1) : digits;
  return `${sign}${coefficient}${radix === 10 ? 'e' : 'p'}${power >= 0n ? '+' : ''}${power}`;
}

/** Avoid allocating millions of zeros for huge scientific exponents. */
function formatValue(digits, exponent, negative, radix) {
  const sign = negative ? '-' : '';
  if (digits === '0') return sign + '0';
  const point = BigInt(digits.length) + exponent;
  if (point < -60n || point > BigInt(digits.length + 60)) return scientific(digits, exponent, negative, radix);
  const index = Number(point);
  if (index <= 0) return sign + '0.' + '0'.repeat(-index) + digits;
  if (index >= digits.length) return sign + digits + '0'.repeat(index - digits.length);
  return sign + digits.slice(0, index) + '.' + digits.slice(index);
}

/** Demonstrate all four modes at the requested significant-digit/bit precision.
 * Independent of decimal32 exponent limits and its fixed seven-digit encoding.
 * Decimal rounding delegates to the existing shared engine. */
export function demonstrateRounding(raw, radix, precision) {
  try {
    if (!Number.isInteger(precision) || precision < 1 || precision > MAX_PRECISION) {
      throw new Error(`Precision must be a whole number from 1 to ${MAX_PRECISION}.`);
    }
    const { negative, digits, exponent } = parseInput(raw, radix);
    const removed = Math.max(0, digits.length - precision);
    const kept = digits.slice(0, precision);
    const discarded = digits.slice(precision);
    const nonzero = /[1-9]/.test(discarded);
    const first = discarded[0] === undefined ? null : Number(discarded[0]);
    const sticky = /[1-9]/.test(discarded.slice(1));
    const midpoint = nonzero && first === radix / 2 && !sticky;
    const results = ROUNDING_ORDER.map((mode) => {
      const rounded = radix === 10
        ? roundDecimalDigits(digits, precision, mode, negative)
        : roundBinaryDigits(digits, precision, mode, negative);
      const q = exponent + BigInt(removed) + (rounded.carry ? 1n : 0n);
      const incremented = rounded.carry || rounded.digits !== kept;
      let reason;
      if (!nonzero) reason = 'Exact value; no nonzero digits discarded.';
      else if (mode === ROUNDING_MODES.CHOP) reason = 'Discard the tail; round toward zero.';
      else if (mode === ROUNDING_MODES.ROUND_UP) reason = negative ? 'Negative value: keep the truncated magnitude to approach +∞.' : 'Positive value: increment the magnitude to approach +∞.';
      else if (mode === ROUNDING_MODES.ROUND_DOWN) reason = negative ? 'Negative value: increment the magnitude to approach −∞.' : 'Positive value: keep the truncated magnitude to approach −∞.';
      else if (midpoint) reason = incremented ? 'Exact tie; retained last digit is odd, so increment to even.' : 'Exact tie; retained last digit is even, so keep it.';
      else reason = incremented ? 'Discarded tail is above the midpoint; increment to the nearest value.' : 'Discarded tail is below the midpoint; keep the nearest value.';
      if (rounded.carry) reason += ' Carry changes the exponent by +1.';
      return { mode, value: formatValue(rounded.digits, q, negative, radix),
        scientific: scientific(rounded.digits, q, negative, radix), digits: rounded.digits,
        exponent: q.toString(), inexact: rounded.inexact, incremented, carry: rounded.carry, reason };
    });
    return { ok: true, radix, precision, negative, original: formatValue(digits, exponent, negative, radix),
      significantCount: digits === '0' ? 0 : digits.length, kept, discarded,
      firstDiscarded: first, sticky, midpoint, results };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}
