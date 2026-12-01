/**
 * Decimal32 arithmetic (subtraction and division) with selectable rounding.
 *
 * Strategy: every operand is decoded to an exact triple, the operation
 * is carried out EXACTLY with BigInt, and the exact result is rounded
 * to 7 digits exactly once by the shared decimal32 encoder.
 */
import { ROUNDING_MODES, roundDecimalDigits } from './rounding.js';
import {
  DECIMAL32_PRECISION,
  DECIMAL32_Q_MIN,
  DECIMAL32_Q_MAX,
  decodeDecimal32Bits,
  encodeDecimal32,
  encodeParsedDecimal32,
} from './decimal32.js';

export const OPERATIONS = { SUBTRACT: 'subtract', DIVIDE: 'divide' };
export const OPERAND_FORMATS = { DECIMAL: 'decimal', HEX: 'hex' };

export const MODE_NAMES = {
  [ROUNDING_MODES.CHOP]: 'Chopping (toward zero)',
  [ROUNDING_MODES.ROUND_UP]: 'Round-up (toward +∞)',
  [ROUNDING_MODES.ROUND_DOWN]: 'Round-down (toward −∞)',
  [ROUNDING_MODES.TIES_TO_EVEN]: 'Round-to-nearest, ties-to-even',
};

// Division scales the dividend so the integer quotient has at least this many digits
// (7 kept + guard + room for the sticky digit), which makes rounding exact for every mode.
const DIVISION_MIN_QUOTIENT_DIGITS = DECIMAL32_PRECISION + 3;

/**
 * Formats sign x digits x 10^q as scientific (d.dddddde+X) and, when the exponent is
 * moderate, plain positional notation.
 */
export function formatDecimalValue(sign, digits, q) {
  const s = sign ? '-' : '';
  const d = String(digits).replace(/^0+/, '');
  if (!d) return { scientific: `${s}0`, plain: `${s}0` };

  const power = BigInt(q) + BigInt(d.length - 1);
  const mantissa = d.length > 1 ? `${d[0]}.${d.slice(1)}` : d;
  const scientific = `${s}${mantissa}e${power >= 0n ? '+' : ''}${power}`;

  const point = BigInt(d.length) + BigInt(q); // digits left of the decimal point
  let plain = null;
  if (point >= -20n && point <= 40n) {
    const idx = Number(point);
    if (idx <= 0) plain = `${s}0.${'0'.repeat(-idx)}${d}`;
    else if (idx >= d.length) plain = `${s}${d}${'0'.repeat(idx - d.length)}`;
    else plain = `${s}${d.slice(0, idx)}.${d.slice(idx)}`;
  }
  return { scientific, plain };
}

/** Decimal rendering of an encoded decimal32 result. */
function decimalFromEncoded(encoded) {
  switch (encoded.category) {
    case 'infinity':
      return { scientific: encoded.sign ? '-Infinity' : '+Infinity', plain: null };
    case 'qnan':
    case 'snan':
      return { scientific: 'NaN', plain: null };
    default:
      return formatDecimalValue(encoded.sign, encoded.significand, encoded.exponent);
  }
}

/** Returns the display symbol for a sign bit (1 = negative). */
const signSymbol = (sign) => (sign ? '−' : '+');

/** Short human-readable form of an operand for the step list, e.g. "+12345 × 10^-3". */
function describeOperand(op) {
  if (op.kind === 'infinity') return `${signSymbol(op.sign)}Infinity`;
  if (op.kind === 'qnan') return 'Quiet NaN (qNaN)';
  if (op.kind === 'snan') return 'Signaling NaN (sNaN)';
  return `${signSymbol(op.sign)}${op.coeff} × 10^${op.q}`;
}

/**
 * Parses one operand, given either as a decimal string or as a decimal32 hex / 32-bit binary
 * string, into an exact { kind, sign, coeff, q } triple.
 * Decimal inputs are first converted to decimal32 (so the operand is the value the machine
 * would actually store); `inexact` reports whether that conversion rounded.
 */
export function parseOperand(raw, format, mode = ROUNDING_MODES.TIES_TO_EVEN) {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, error: 'Enter a value.' };
  }

  let decoded;
  let inexact = false;
  let encoded = null;

  // Hex / binary input is decoded directly; decimal input goes through the encoder first.

  if (format === OPERAND_FORMATS.HEX) {
    try {
      decoded = decodeDecimal32Bits(raw);
    } catch (err) {
      return {
        ok: false,
        error: 'Enter 8 hex digits (e.g. 0x222049C5) or 32 binary bits for a decimal32 value.',
      };
    }
  } else {
    encoded = encodeDecimal32(raw, mode);
    if (!encoded.ok) return { ok: false, error: encoded.error };
    inexact = encoded.flags.inexact;
    if (encoded.category === 'infinity') {
      decoded = { kind: 'infinity', sign: encoded.sign };
    } else if (encoded.category === 'qnan' || encoded.category === 'snan') {
      decoded = { kind: encoded.category, sign: encoded.sign };
    } else {
      decoded = {
        kind: 'finite',
        sign: encoded.sign,
        significand: encoded.significand,
        exponent: encoded.exponent,
      };
    }
  }

  // Convert the decoded fields into the exact BigInt triple used by the arithmetic below.
  const operand =
    decoded.kind === 'finite'
      ? {
          kind: 'finite',
          sign: decoded.sign,
          coeff: BigInt(decoded.significand),
          q: BigInt(decoded.exponent),
        }
      : { kind: decoded.kind, sign: decoded.sign };

  // Normalised decimal32 encoding of the operand, shown in the UI.
  const normalised = encoded ?? encodeParsedDecimal32(toParsed(operand), mode);
  return { ok: true, operand, inexact, encoded: normalised };
}

/** Converts an operand back into the { kind, sign, rawDigits, quantum } shape the encoder accepts. */
function toParsed(op) {
  if (op.kind === 'finite') {
    return { kind: 'finite', sign: op.sign, rawDigits: op.coeff.toString(), quantum: op.q };
  }
  return { kind: op.kind, sign: op.sign };
}

/**
 * Handles NaN operands for both operations. Returns null when neither operand is a NaN.
 * Any NaN input gives a quiet NaN; only a signaling NaN also raises the invalid flag.
 */
function nanOutcome(a, b, steps) {
  const aNaN = a.kind === 'qnan' || a.kind === 'snan';
  const bNaN = b.kind === 'qnan' || b.kind === 'snan';
  if (!aNaN && !bNaN) return null;
  const signaling = a.kind === 'snan' || b.kind === 'snan';
  steps.push({
    title: 'NaN operand',
    detail: signaling
      ? 'A signaling NaN raises the invalid-operation flag; the result is a quiet NaN.'
      : 'Any operation with a quiet NaN returns a quiet NaN.',
  });
  return { parsed: { kind: 'qnan', sign: 0 }, invalid: signaling, divideByZero: false };
}

/** Builds the result for an invalid operation (e.g. Inf − Inf, 0 ÷ 0): a quiet NaN plus the invalid flag. */
function invalidOutcome(steps, reason) {
  steps.push({ title: 'Invalid operation', detail: `${reason} The result is a quiet NaN and the invalid flag is raised.` });
  return { parsed: { kind: 'qnan', sign: 0 }, invalid: true, divideByZero: false };
}

/**
 * A − B computed as A + (−B), exactly.
 * Order of checks: NaN, then infinities, then the finite case. The finite case aligns both
 * coefficients to the smaller exponent, adds them as BigInt integers, and returns the exact
 * sum. The caller rounds it to 7 digits.
 */
function subtract(a, b, mode, steps) {
  const negB = { ...b, sign: b.sign ^ 1 };
  steps.push({
    title: 'Rewrite as addition',
    detail: `A − B = A + (−B). Flipping the sign of B gives ${describeOperand(negB)}.`,
  });

  const nan = nanOutcome(a, b, steps);
  if (nan) return nan;

  // Infinities: opposite infinities cancel (invalid); otherwise the infinity wins.
  if (a.kind === 'infinity' || b.kind === 'infinity') {
    if (a.kind === 'infinity' && b.kind === 'infinity') {
      if (a.sign !== negB.sign) return invalidOutcome(steps, 'Infinity − Infinity (same sign) is undefined.');
      steps.push({ title: 'Infinite operands', detail: 'Two infinities of the same effective sign add to that infinity.' });
      return { parsed: { kind: 'infinity', sign: a.sign }, invalid: false, divideByZero: false };
    }
    const sign = a.kind === 'infinity' ? a.sign : negB.sign;
    steps.push({ title: 'Infinite operand', detail: 'A finite value added to an infinity leaves the infinity unchanged.' });
    return { parsed: { kind: 'infinity', sign }, invalid: false, divideByZero: false };
  }

  // Finite case: align to the smaller exponent so both coefficients are exact integers.
  const qMin = a.q < negB.q ? a.q : negB.q;
  const alignedA = a.coeff * 10n ** (a.q - qMin);
  const alignedB = negB.coeff * 10n ** (negB.q - qMin);
  const signedA = a.sign ? -alignedA : alignedA;
  const signedB = negB.sign ? -alignedB : alignedB;
  steps.push({
    title: 'Align exponents',
    detail:
      `Use the smaller exponent q = ${qMin}. A → ${signedA} × 10^${qMin}, ` +
      `(−B) → ${signedB} × 10^${qMin}.`,
  });

  const total = signedA + signedB;
  steps.push({
    title: 'Add the aligned coefficients exactly',
    detail: `${signedA} + (${signedB}) = ${total}, so the exact result is ${total} × 10^${qMin}.`,
  });

  // Choose the sign of the result.
  let sign;
  if (total === 0n) {
    // IEEE 754 6.3: exact zero sums are +0, except -0 under round-down;
    // two zeros of the same effective sign keep that sign.
    const bothZero = a.coeff === 0n && b.coeff === 0n;
    if (bothZero && a.sign === negB.sign) sign = a.sign;
    else sign = mode === ROUNDING_MODES.ROUND_DOWN ? 1 : 0;
    steps.push({
      title: 'Zero result sign',
      detail: `The result is exactly zero, so its sign is ${sign ? 'negative' : 'positive'} (${
        bothZero && a.sign === negB.sign
          ? 'both operands are zeros of the same effective sign'
          : 'exact cancellation gives +0, or −0 under round-down'
      }).`,
    });
  } else {
    sign = total < 0n ? 1 : 0;
  }

  const magnitude = total < 0n ? -total : total;
  return {
    parsed: { kind: 'finite', sign, rawDigits: magnitude.toString(), quantum: qMin },
    invalid: false,
    divideByZero: false,
  };
}

/**
 * A ÷ B using exact BigInt integer division.
 * Special cases (NaN, infinities, division by zero, zero dividend) are handled first. For the
 * finite case the dividend is scaled by 10^k so the quotient has enough digits, and a non-zero
 * remainder is recorded as a sticky digit so the shared rounding code sees an inexact result.
 */
function divide(a, b, mode, steps) {
  const sign = a.sign ^ b.sign;
  steps.push({
    title: 'Result sign',
    detail: `Signs ${a.sign ? '−' : '+'} and ${b.sign ? '−' : '+'} give a ${sign ? 'negative' : 'positive'} quotient.`,
  });

  const nan = nanOutcome(a, b, steps);
  if (nan) return nan;

  if (a.kind === 'infinity') {
    if (b.kind === 'infinity') return invalidOutcome(steps, 'Infinity ÷ Infinity is undefined.');
    steps.push({ title: 'Infinite dividend', detail: 'Infinity ÷ finite is Infinity with the quotient sign.' });
    return { parsed: { kind: 'infinity', sign }, invalid: false, divideByZero: false };
  }
  if (b.kind === 'infinity') {
    steps.push({ title: 'Infinite divisor', detail: `Finite ÷ Infinity is a zero with the quotient sign (exponent ${DECIMAL32_Q_MIN}).` });
    return {
      parsed: { kind: 'finite', sign, rawDigits: '0', quantum: BigInt(DECIMAL32_Q_MIN) },
      invalid: false,
      divideByZero: false,
    };
  }
  if (b.coeff === 0n) {
    if (a.coeff === 0n) return invalidOutcome(steps, '0 ÷ 0 is undefined.');
    steps.push({ title: 'Division by zero', detail: 'A non-zero value divided by zero is Infinity and raises the divide-by-zero flag.' });
    return { parsed: { kind: 'infinity', sign }, invalid: false, divideByZero: true };
  }

  // Preferred exponent of an exact quotient is qA − qB (IEEE 754 cohort rule).
  const preferredQ = a.q - b.q;
  if (a.coeff === 0n) {
    steps.push({
      title: 'Zero dividend',
      detail: `0 ÷ finite is a zero with the quotient sign and preferred exponent qA − qB = ${preferredQ} (clamped to the format).`,
    });
    return {
      parsed: { kind: 'finite', sign, rawDigits: '0', quantum: preferredQ },
      invalid: false,
      divideByZero: false,
    };
  }

  // Scale the dividend by 10^k so the integer quotient carries enough digits to round correctly.
  const lenA = a.coeff.toString().length;
  const lenB = b.coeff.toString().length;
  const k = Math.max(0, DIVISION_MIN_QUOTIENT_DIGITS - (lenA - lenB));
  const scaled = a.coeff * 10n ** BigInt(k);
  const quotient = scaled / b.coeff;
  const remainder = scaled % b.coeff;
  let q = preferredQ - BigInt(k);
  let digits = quotient.toString();

  steps.push({
    title: 'Divide the coefficients',
    detail:
      `Scale the dividend by 10^${k} for extra digits: ${scaled} ÷ ${b.coeff} = ${quotient} ` +
      `remainder ${remainder}. Exponent: qA − qB − ${k} = ${q}.`,
  });

  if (remainder !== 0n) {
    // The true quotient is slightly above 'digits'; a trailing 1 acts as the sticky digit
    // so every rounding mode sees a non-zero tail.
    digits += '1';
    q -= 1n;
    steps.push({
      title: 'Sticky digit',
      detail: 'The remainder is non-zero, so the quotient is inexact. A trailing sticky digit 1 is appended so the discarded tail is never mistaken for an exact tie or an exact zero.',
    });
  } else {
    // Exact quotient: strip trailing zeros back toward the preferred exponent qA − qB.
    while (q < preferredQ && digits.length > 1 && digits.endsWith('0')) {
      digits = digits.slice(0, -1);
      q += 1n;
    }
    steps.push({
      title: 'Exact quotient',
      detail: `The remainder is zero. Trailing zeros are removed toward the preferred exponent ${preferredQ}, giving ${digits} × 10^${q}.`,
    });
  }

  return {
    parsed: { kind: 'finite', sign, rawDigits: digits, quantum: q },
    invalid: false,
    divideByZero: false,
  };
}

/**
 * Builds the "round to 7 digits" step for the UI. This only explains the rounding;
 * the encoder performs the actual rounding.
 */
function roundingStep(parsed, mode, encoded) {
  const title = `Round to ${DECIMAL32_PRECISION} digits (${MODE_NAMES[mode]})`;
  if (parsed.kind !== 'finite') {
    return { title, detail: 'Special values need no rounding.' };
  }
  const digits = parsed.rawDigits.replace(/^0+/, '');
  if (!digits) return { title, detail: 'The exact result is zero; nothing to round.' };

  if (digits.length > DECIMAL32_PRECISION) {
    const kept = digits.slice(0, DECIMAL32_PRECISION);
    const discarded = digits.slice(DECIMAL32_PRECISION);
    const precisionQ = parsed.quantum + BigInt(digits.length - DECIMAL32_PRECISION);
    if (precisionQ >= BigInt(DECIMAL32_Q_MIN)) {
      const r = roundDecimalDigits(digits, DECIMAL32_PRECISION, mode, parsed.sign === 1);
      const action = r.digits !== kept || r.carry ? 'increments the kept digits' : 'keeps the kept digits';
      return {
        title,
        detail:
          `The exact coefficient has ${digits.length} digits. Keep ${kept}, discard ${discarded}. ` +
          `${r.inexact ? `This mode ${action}${r.carry ? ' (carry out: the exponent rises by 1)' : ''}.` : 'The discarded digits are all zero, so nothing is lost.'}`,
      };
    }
    return {
      title,
      detail: `The exact coefficient has ${digits.length} digits and the value lies in the subnormal range, so it is shifted to the minimum exponent ${DECIMAL32_Q_MIN} and rounded there.`,
    };
  }
  return {
    title,
    detail: encoded.flags.inexact
      ? `The coefficient already fits in ${DECIMAL32_PRECISION} digits, but the exponent range forced extra rounding or saturation.`
      : `The coefficient has ${digits.length} digit(s), which fits in ${DECIMAL32_PRECISION}; no rounding is needed.`,
  };
}

/**
 * Computes A − B or A ÷ B in decimal32.
 *
 * @param {object} args
 * @param {string} args.a - Operand A (decimal text, or decimal32 hex / 32-bit binary)
 * @param {string} args.b - Operand B
 * @param {'decimal'|'hex'} [args.aFormat]
 * @param {'decimal'|'hex'} [args.bFormat]
 * @param {'subtract'|'divide'} args.operation
 * @param {string} [args.mode] - One of ROUNDING_MODES
 */
export function computeDecimal32Operation({
  a,
  b,
  aFormat = OPERAND_FORMATS.DECIMAL,
  bFormat = OPERAND_FORMATS.DECIMAL,
  operation,
  mode = ROUNDING_MODES.TIES_TO_EVEN,
}) {
  if (!Object.values(OPERATIONS).includes(operation)) {
    return { ok: false, error: 'Choose subtraction or division.' };
  }
  if (!Object.values(ROUNDING_MODES).includes(mode)) {
    return { ok: false, error: 'Choose a valid rounding mode.' };
  }

  // 1. Parse both operands (decimal text or decimal32 hex) into exact values.
  const pa = parseOperand(a, aFormat, mode);
  if (!pa.ok) return { ok: false, error: `Operand A: ${pa.error}` };
  const pb = parseOperand(b, bFormat, mode);
  if (!pb.ok) return { ok: false, error: `Operand B: ${pb.error}` };

  const steps = [];
  const symbol = operation === OPERATIONS.SUBTRACT ? '−' : '÷';

  const operandStep = (label, parsedOperand, format) => {
    const { operand, inexact, encoded } = parsedOperand;
    const source = format === OPERAND_FORMATS.HEX ? 'Decoded from decimal32 bits' : 'Converted to decimal32';
    const dec = operand.kind === 'finite' ? formatDecimalValue(operand.sign, operand.coeff.toString(), operand.q).scientific : null;
    return {
      title: `Operand ${label}`,
      detail:
        `${source}: ${describeOperand(operand)}${dec ? ` (= ${dec})` : ''}.` +
        `${inexact ? ' The input needed more than 7 digits, so it was rounded when stored.' : ''}` +
        ` Hex ${encoded.hex}.`,
    };
  };
  steps.push(operandStep('A', pa, aFormat));
  steps.push(operandStep('B', pb, bFormat));
  steps.push({
    title: 'Operation',
    detail: `Compute A ${symbol} B exactly, then round once using ${MODE_NAMES[mode]}.`,
  });

  // 2. Compute the exact result (or a special value) for the chosen operation.
  const outcome =
    operation === OPERATIONS.SUBTRACT
      ? subtract(pa.operand, pb.operand, mode, steps)
      : divide(pa.operand, pb.operand, mode, steps);

  // 3. Round once to 7 digits with the chosen mode and encode to decimal32 bits.
  const encoded = encodeParsedDecimal32(outcome.parsed, mode);

  // 4. Add the explanation steps (rounding, overflow, underflow, encoding) for the UI.
  if (outcome.parsed.kind === 'finite') {
    const exactDigits = outcome.parsed.rawDigits.replace(/^0+/, '') || '0';
    steps.push({
      title: 'Exact intermediate result',
      detail: `${outcome.parsed.sign ? '−' : '+'}${exactDigits} × 10^${outcome.parsed.quantum} (${exactDigits === '0' ? 1 : exactDigits.length} digit(s) before rounding).`,
    });
    steps.push(roundingStep(outcome.parsed, mode, encoded));
    if (encoded.flags.overflow) {
      steps.push({
        title: 'Overflow',
        detail:
          encoded.category === 'infinity'
            ? 'The magnitude exceeds 9.999999 × 10^96, so this mode returns Infinity.'
            : 'The magnitude exceeds 9.999999 × 10^96, but this mode rounds toward zero, so the result saturates at the largest finite value.',
      });
    }
    if (encoded.flags.underflow) {
      steps.push({
        title: 'Underflow',
        detail: 'The result is tiny and inexact (subnormal or flushed to zero) because the exponent cannot go below −101.',
      });
    }
  }

  steps.push({
    title: 'Encode as decimal32',
    detail:
      encoded.category === 'infinity'
        ? 'Combination field 11110 encodes Infinity.'
        : encoded.category === 'qnan' || encoded.category === 'snan'
          ? 'Combination field 11111 encodes a NaN.'
          : `Coefficient ${encoded.significand}, exponent q = ${encoded.exponent}, biased exponent ${encoded.biasedExponent} (q + 101). Declets: ${encoded.decletDigits.join(' | ')} → hex ${encoded.hex}.`,
  });

  // 5. Return the encoded result, decimal rendering, and flags (encoder flags + invalid / divide-by-zero).
  return {
    ok: true,
    operation,
    mode,
    operands: [
      { label: 'A', text: describeOperand(pa.operand), encoded: pa.encoded, inexact: pa.inexact },
      { label: 'B', text: describeOperand(pb.operand), encoded: pb.encoded, inexact: pb.inexact },
    ],
    steps,
    encoded,
    decimal: decimalFromEncoded(encoded),
    flags: {
      ...encoded.flags,
      invalid: outcome.invalid,
      divideByZero: outcome.divideByZero,
    },
  };
}