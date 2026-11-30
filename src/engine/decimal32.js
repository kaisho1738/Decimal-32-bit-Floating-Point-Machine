import { encodeDPDDeclet, decodeDPDDeclet } from './dpd.js';
import { roundDecimalDigits, ROUNDING_MODES } from './rounding.js';

export const DECIMAL32_PRECISION = 7;
export const DECIMAL32_BIAS = 101;
export const DECIMAL32_Q_MIN = -101;
export const DECIMAL32_Q_MAX = 90;

const SPECIAL_CASE_PATTERNS = new Set(['inf', 'infinity', 'nan', 'qnan', 'snan']);

/**
 * Parses a decimal string (standard, scientific notation, or IEEE 754 special value)
 * without using binary64 Number arithmetic so precision is preserved exactly.
 */
export function parseDecimalInput(rawInput) {
  if (typeof rawInput !== 'string') {
    return { error: 'Input must be a string.' };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { error: 'Please enter a decimal number or special value (e.g., -123.45, 1.25e-4, Inf, qNaN).' };
  }

  let sign = 0;
  let body = trimmed;
  if (body[0] === '+' || body[0] === '-') {
    sign = body[0] === '-' ? 1 : 0;
    body = body.slice(1);
  }

  if (!body) {
    return {
      error: 'Incomplete input after sign. Enter digits or a special value (e.g., -123.45, -Inf).',
    };
  }

  const lower = body.toLowerCase();
  if (SPECIAL_CASE_PATTERNS.has(lower)) {
    if (lower === 'inf' || lower === 'infinity') {
      return { kind: 'infinity', sign };
    }
    if (lower === 'snan') {
      return { kind: 'snan', sign };
    }
    return { kind: 'qnan', sign };
  }

  // Standard or scientific decimal: digits with optional decimal point and optional exponent.
  const match = /^(\d+(?:\.\d*)?|\.\d+)(?:[eE]([+-]?\d+))?$/.exec(body);
  if (!match) {
    return { error: classifyInputError(body) };
  }

  const mantissaStr = match[1];
  const expStr = match[2];

  let expPart = 0n;
  if (expStr !== undefined) {
    expPart = BigInt(expStr);
  }

  const dotIdx = mantissaStr.indexOf('.');
  let intPart = mantissaStr;
  let fracPart = '';
  if (dotIdx !== -1) {
    intPart = mantissaStr.slice(0, dotIdx);
    fracPart = mantissaStr.slice(dotIdx + 1);
  }

  const rawDigits = `${intPart}${fracPart}`;
  const quantum = expPart - BigInt(fracPart.length);

  return {
    kind: 'finite',
    sign,
    rawDigits,
    quantum,
  };
}

function classifyInputError(body) {
  if (/\s/.test(body)) {
    return 'Spaces are not allowed inside a number.';
  }
  if (body.includes(',')) {
    return 'Commas are not supported. Enter the decimal number without thousand separators (e.g., 1234.56).';
  }
  if (/^0[xXbBoO]/.test(body)) {
    return 'Enter a base-10 decimal number (hexadecimal, binary, or octal prefixes are not accepted here).';
  }
  const [mantissaPart] = body.split(/[eE]/);
  if ((mantissaPart.match(/\./g) || []).length > 1) {
    return 'Invalid number: multiple decimal points found.';
  }
  if (/[eE]/.test(body)) {
    return 'Invalid scientific notation. Include an integer exponent after "e" (e.g., 1.5e-4).';
  }
  return 'Invalid decimal syntax. Use digits, an optional decimal point, optional scientific exponent (e.g. 1.25e-4), or Inf / qNaN / sNaN.';
}

function formatBitsOutput(signBit, comb5, expCont6, dpd1, dpd2) {
  const binary32 = `${signBit}${comb5}${expCont6}${dpd1}${dpd2}`;
  const binarySpaced = `${signBit} ${comb5} ${expCont6} ${dpd1} ${dpd2}`;
  const hexValue = parseInt(binary32, 2).toString(16).toUpperCase().padStart(8, '0');

  return {
    binary32,
    binarySpaced,
    hex: `0x${hexValue}`,
    hexRaw: hexValue,
    fields: {
      sign: signBit,
      combination: comb5,
      exponentContinuation: expCont6,
      dpd1,
      dpd2,
    },
  };
}

function clampQuantum(qBig) {
  if (qBig < BigInt(DECIMAL32_Q_MIN)) return DECIMAL32_Q_MIN;
  if (qBig > BigInt(DECIMAL32_Q_MAX)) return DECIMAL32_Q_MAX;
  return Number(qBig);
}

function encodeFiniteParts(sign, significand7, q) {
  const biasedExponent = q + DECIMAL32_BIAS;
  const expBits = biasedExponent.toString(2).padStart(8, '0');
  const e7e6 = expBits.slice(0, 2);
  const expCont6 = expBits.slice(2);

  const digits = significand7.split('').map((ch) => Number(ch));
  const d0 = digits[0];
  const d0Bcd = d0.toString(2).padStart(4, '0');

  const comb5 = d0 <= 7 ? `${e7e6}${d0Bcd.slice(1)}` : `11${e7e6}${d0Bcd[3]}`;
  const dpd1 = encodeDPDDeclet(digits[1], digits[2], digits[3]);
  const dpd2 = encodeDPDDeclet(digits[4], digits[5], digits[6]);

  return {
    ...formatBitsOutput(String(sign), comb5, expCont6, dpd1, dpd2),
    biasedExponent,
    decletDigits: [
      `${digits[1]}${digits[2]}${digits[3]}`,
      `${digits[4]}${digits[5]}${digits[6]}`,
    ],
  };
}

function encodeSpecialParts(sign, kind, overflow = false) {
  const isInfinity = kind === 'infinity';
  const isSignaling = kind === 'snan';
  const comb = isInfinity ? '11110' : '11111';
  const expCont = isSignaling ? '100000' : '000000';

  let label = isSignaling ? 'Signaling NaN' : 'Quiet NaN';
  if (isInfinity) {
    label = sign ? '-Infinity' : '+Infinity';
  }
  if (overflow) {
    label = 'Overflow → Infinity';
  }

  return {
    ok: true,
    category: kind,
    label,
    sign,
    significand: null,
    exponent: null,
    biasedExponent: null,
    decletDigits: null,
    flags: { inexact: overflow, overflow, underflow: false, subnormal: false },
    ...formatBitsOutput(String(sign), comb, expCont, '0000000000', '0000000000'),
  };
}

function formatFiniteResult(sign, digits, exponent, inexact = false, overflow = false) {
  const isZero = digits === '0';
  const minNormalOrder = DECIMAL32_Q_MIN + DECIMAL32_PRECISION - 1;
  const isSubnormal = !isZero && exponent + digits.length - 1 < minNormalOrder;
  const underflow = inexact && (isZero || isSubnormal);
  const significand = digits.padStart(DECIMAL32_PRECISION, '0');

  let category = 'finite';
  let label = overflow ? 'Overflow → Max finite' : 'Finite · DPD';
  if (isZero) {
    category = 'zero';
    label = underflow ? 'Underflow → Zero' : 'Zero · DPD';
  } else if (isSubnormal) {
    category = 'subnormal';
    label = 'Subnormal · DPD';
  }

  return {
    ok: true,
    category,
    label,
    sign,
    significand,
    exponent,
    flags: { inexact, overflow, underflow, subnormal: isSubnormal },
    ...encodeFiniteParts(sign, significand, exponent),
  };
}

/**
 * Rounds a finite coefficient once, at seven digits or at the minimum
 * exponent if that allows fewer digits. A nonzero tail beyond the supplied
 * digits is allowed when those digits already include the rounding digit.
 */
export function roundAndEncodeDecimal32(
  { sign, digits, quantum, trailingNonzero = false },
  mode = ROUNDING_MODES.TIES_TO_EVEN
) {
  let coefficient = digits.replace(/^0+/, '') || '0';
  if (coefficient === '0' && !trailingNonzero) {
    return { result: formatFiniteResult(sign, coefficient, clampQuantum(quantum)), rounding: null };
  }

  let q = quantum;
  let rounding = null;
  const precisionShift = BigInt(Math.max(0, coefficient.length - DECIMAL32_PRECISION));
  const exponentShift = BigInt(DECIMAL32_Q_MIN) - q;
  const shift = precisionShift > exponentShift ? precisionShift : exponentShift;

  if (shift > 0n) {
    // If even the first discarded digit is zero, keep just that zero and
    // record the original coefficient as a nonzero tail.
    const beyondDigits = shift > BigInt(coefficient.length);
    const padded = beyondDigits ? '00' : coefficient.padStart(Number(shift) + 1, '0');
    const keep = beyondDigits ? 1 : padded.length - Number(shift);
    const retained = padded.slice(0, keep);
    const discarded = padded.slice(keep);
    const nonzeroTail = beyondDigits || trailingNonzero;
    const rounded = roundDecimalDigits(padded, keep, mode, sign === 1, nonzeroTail);

    // A carry below full precision fits in the coefficient at the same exponent.
    const carryRaisesExponent = rounded.carry && keep === DECIMAL32_PRECISION;
    q += shift;
    rounding = {
      retained,
      firstDiscarded: discarded[0],
      sticky: nonzeroTail || /[1-9]/.test(discarded.slice(1)),
      incremented: rounded.carry || rounded.digits !== retained,
      carry: carryRaisesExponent,
      inexact: rounded.inexact,
      quantum: q.toString(),
    };
    coefficient = rounded.digits.replace(/^0+/, '') || '0';
    if (rounded.carry && !carryRaisesExponent) {
      coefficient += '0';
    }
    if (carryRaisesExponent) {
      q += 1n;
    }
  }

  if (q > BigInt(DECIMAL32_Q_MAX)) {
    const shiftLeft = q - BigInt(DECIMAL32_Q_MAX);
    if (shiftLeft > BigInt(DECIMAL32_PRECISION - coefficient.length)) {
      const toInfinity = mode === ROUNDING_MODES.TIES_TO_EVEN ||
        (mode === ROUNDING_MODES.ROUND_UP && sign === 0) ||
        (mode === ROUNDING_MODES.ROUND_DOWN && sign === 1);
      const result = toInfinity
        ? encodeSpecialParts(sign, 'infinity', true)
        : formatFiniteResult(sign, '9'.repeat(DECIMAL32_PRECISION), DECIMAL32_Q_MAX, true, true);
      return { result, rounding };
    }
    coefficient = coefficient.padEnd(coefficient.length + Number(shiftLeft), '0');
    q = BigInt(DECIMAL32_Q_MAX);
  }

  return {
    result: formatFiniteResult(sign, coefficient, Number(q), rounding?.inexact ?? false),
    rounding,
  };
}

/**
 * Converts a decimal string into IEEE 754 decimal32 (DPD) representation.
 * Returns spaced binary, hexadecimal, and full breakdown metadata.
 */
export function encodeDecimal32(rawInput) {
  const parsed = parseDecimalInput(rawInput);
  if (parsed.error) {
    return { ok: false, error: parsed.error };
  }
  if (parsed.kind !== 'finite') {
    return encodeSpecialParts(parsed.sign, parsed.kind);
  }
  return roundAndEncodeDecimal32({
    sign: parsed.sign,
    digits: parsed.rawDigits,
    quantum: parsed.quantum,
  }).result;
}

/**
 * Decodes a 32-bit binary string (or 0x-prefixed hex string) back into decimal32 components.
 */
export function decodeDecimal32Bits(input) {
  if (typeof input !== 'string') {
    throw new RangeError(`Expected a 32-bit binary or 8-char hex string, got ${typeof input}`);
  }
  let bits32 = input.trim();
  if (/^(?:0x)?[0-9a-fA-F]{8}$/.test(bits32) && !/^[01]{8}$/.test(bits32)) {
    const cleanHex = bits32.replace(/^0x/i, '');
    bits32 = parseInt(cleanHex, 16).toString(2).padStart(32, '0');
  } else {
    bits32 = bits32.replace(/\s+/g, '');
  }

  if (!/^[01]{32}$/.test(bits32)) {
    throw new RangeError(`Expected 32 binary bits or 8 hex chars, got "${input}"`);
  }

  const sign = Number(bits32[0]);
  const comb = bits32.slice(1, 6);
  const expCont = bits32.slice(6, 12);
  const dpd1 = bits32.slice(12, 22);
  const dpd2 = bits32.slice(22, 32);

  if (comb === '11110') {
    return { kind: 'infinity', sign };
  }
  if (comb === '11111') {
    return { kind: expCont[0] === '1' ? 'snan' : 'qnan', sign };
  }

  let e7e6;
  let d0;
  if (comb.slice(0, 2) === '11') {
    e7e6 = comb.slice(2, 4);
    d0 = parseInt(`100${comb[4]}`, 2);
  } else {
    e7e6 = comb.slice(0, 2);
    d0 = parseInt(`0${comb.slice(2, 5)}`, 2);
  }

  const biasedExponent = parseInt(`${e7e6}${expCont}`, 2);
  const exponent = biasedExponent - DECIMAL32_BIAS;
  const [d1, d2, d3] = decodeDPDDeclet(dpd1);
  const [d4, d5, d6] = decodeDPDDeclet(dpd2);

  return {
    kind: 'finite',
    sign,
    significand: `${d0}${d1}${d2}${d3}${d4}${d5}${d6}`,
    exponent,
    biasedExponent,
  };
}
