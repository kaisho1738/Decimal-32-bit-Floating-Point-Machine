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

/**
 * Converts a decimal string into IEEE 754 decimal32 (DPD) representation.
 * Returns spaced binary, hexadecimal, and full breakdown metadata.
 */
export function encodeDecimal32(rawInput, mode = ROUNDING_MODES.TIES_TO_EVEN) {
  const parsed = parseDecimalInput(rawInput);
  if (parsed.error) {
    return { ok: false, error: parsed.error };
  }
  return encodeParsedDecimal32(parsed, mode);
}

/**
 * Overflow policy per IEEE 754 section 7.4: nearest-even always overflows to Infinity,
 * while directed modes overflow to Infinity only when rounding away from zero;
 * otherwise the result saturates at the largest finite magnitude (9.999999e96).
 */
function overflowGoesToInfinity(mode, isNegative) {
  switch (mode) {
    case ROUNDING_MODES.CHOP:
      return false;
    case ROUNDING_MODES.ROUND_UP:
      return !isNegative;
    case ROUNDING_MODES.ROUND_DOWN:
      return isNegative;
    default:
      return true;
  }
}

/**
 * Encodes an already-parsed value ({ kind, sign, rawDigits, quantum }) into decimal32 using
 * the requested rounding mode. Arithmetic results (exact BigInt coefficient + exponent)
 * enter the encoder here so they are rounded exactly once, with the selected mode.
 */
export function encodeParsedDecimal32(parsed, mode = ROUNDING_MODES.TIES_TO_EVEN) {
  const signStr = String(parsed.sign);

  // Special values: Infinity, qNaN, sNaN
  if (parsed.kind === 'infinity') {
    const bits = formatBitsOutput(signStr, '11110', '000000', '0000000000', '0000000000');
    return {
      ok: true,
      category: 'infinity',
      label: parsed.sign ? '-Infinity' : '+Infinity',
      sign: parsed.sign,
      significand: null,
      exponent: null,
      biasedExponent: null,
      decletDigits: null,
      flags: { inexact: false, overflow: false, underflow: false, subnormal: false },
      ...bits,
    };
  }

  if (parsed.kind === 'qnan' || parsed.kind === 'snan') {
    const isSignaling = parsed.kind === 'snan';
    const expCont6 = isSignaling ? '100000' : '000000';
    const bits = formatBitsOutput(signStr, '11111', expCont6, '0000000000', '0000000000');
    return {
      ok: true,
      category: parsed.kind,
      label: isSignaling ? 'Signaling NaN' : 'Quiet NaN',
      sign: parsed.sign,
      significand: null,
      exponent: null,
      biasedExponent: null,
      decletDigits: null,
      flags: { inexact: false, overflow: false, underflow: false, subnormal: false },
      ...bits,
    };
  }

  // Finite numbers (including zero)
  const stripped = parsed.rawDigits.replace(/^0+/, '');
  let inexact = false;
  let overflow = false;
  let underflow = false;

  // Handle exact zero (preserve sign and cohort quantum clamped to [Q_MIN, Q_MAX])
  if (stripped.length === 0) {
    const q = clampQuantum(parsed.quantum);
    const encoded = encodeFiniteParts(parsed.sign, '0000000', q);
    return {
      ok: true,
      category: 'zero',
      label: 'Zero · DPD',
      sign: parsed.sign,
      significand: '0000000',
      exponent: q,
      flags: { inexact: false, overflow: false, underflow: false, subnormal: false },
      ...encoded,
    };
  }

  let digits = stripped;
  let qBig = parsed.quantum;

  // Step 1: Round significand down to 7 digits only if the resulting quantum stays >= Q_MIN.
  const qAfterPrecisionRound =
    qBig + BigInt(Math.max(0, digits.length - DECIMAL32_PRECISION));
  if (
    digits.length > DECIMAL32_PRECISION &&
    qAfterPrecisionRound >= BigInt(DECIMAL32_Q_MIN)
  ) {
    const excess = digits.length - DECIMAL32_PRECISION;
    const rounded = roundDecimalDigits(
      digits,
      DECIMAL32_PRECISION,
      mode,
      parsed.sign === 1
    );
    digits = rounded.digits;
    inexact = inexact || rounded.inexact;
    qBig += BigInt(excess);
    if (rounded.carry) {
      qBig += 1n;
    }
  }

  // Step 2: Handle large exponent q > Q_MAX (left-shift trailing zeros while digits <= 7)
  if (qBig > BigInt(DECIMAL32_Q_MAX)) {
    const neededShift = qBig - BigInt(DECIMAL32_Q_MAX);
    const maxShift = BigInt(DECIMAL32_PRECISION - digits.length);

    if (neededShift <= maxShift) {
      digits = digits.padEnd(digits.length + Number(neededShift), '0');
      qBig = BigInt(DECIMAL32_Q_MAX);
    } else {
      // Overflow: Infinity or the largest finite value, depending on the rounding mode.
      overflow = true;
      inexact = true;
      if (!overflowGoesToInfinity(mode, parsed.sign === 1)) {
        const maxEncoded = encodeFiniteParts(parsed.sign, '9999999', DECIMAL32_Q_MAX);
        return {
          ok: true,
          category: 'finite',
          label: 'Overflow → Max Finite',
          sign: parsed.sign,
          significand: '9999999',
          exponent: DECIMAL32_Q_MAX,
          flags: { inexact, overflow, underflow: false, subnormal: false },
          ...maxEncoded,
        };
      }
      const bits = formatBitsOutput(signStr, '11110', '000000', '0000000000', '0000000000');
      return {
        ok: true,
        category: 'infinity',
        label: 'Overflow → Infinity',
        sign: parsed.sign,
        significand: null,
        exponent: null,
        biasedExponent: null,
        decletDigits: null,
        flags: { inexact, overflow, underflow: false, subnormal: false },
        ...bits,
      };
    }
  }

  // Step 3: Handle small exponent q < Q_MIN (right-shift with rounding toward subnormals / zero)
  if (qBig < BigInt(DECIMAL32_Q_MIN)) {
    const shiftRight = BigInt(DECIMAL32_Q_MIN) - qBig;
    if (shiftRight > BigInt(digits.length + 1)) {
      // Value is below 0.1 ulp of the smallest subnormal. Only a mode rounding away from
      // zero can produce a non-zero result (the minimum subnormal, 1e-101).
      const roundsAway =
        (mode === ROUNDING_MODES.ROUND_UP && parsed.sign === 0) ||
        (mode === ROUNDING_MODES.ROUND_DOWN && parsed.sign === 1);
      if (roundsAway) {
        const minSub = encodeFiniteParts(parsed.sign, '0000001', DECIMAL32_Q_MIN);
        return {
          ok: true,
          category: 'subnormal',
          label: 'Subnormal · DPD',
          sign: parsed.sign,
          significand: '0000001',
          exponent: DECIMAL32_Q_MIN,
          flags: { inexact: true, overflow: false, underflow: true, subnormal: true },
          ...minSub,
        };
      }
      const encoded = encodeFiniteParts(parsed.sign, '0000000', DECIMAL32_Q_MIN);
      return {
        ok: true,
        category: 'zero',
        label: 'Underflow → Zero',
        sign: parsed.sign,
        significand: '0000000',
        exponent: DECIMAL32_Q_MIN,
        flags: { inexact: true, overflow: false, underflow: true, subnormal: false },
        ...encoded,
      };
    }

    const shiftNum = Number(shiftRight);
    const minLen = Math.max(digits.length + 1, shiftNum + 1);
    const padded = digits.padStart(minLen, '0');
    const targetLen = padded.length - shiftNum;
    const rounded = roundDecimalDigits(
      padded,
      targetLen,
      mode,
      parsed.sign === 1
    );
    digits = rounded.digits.replace(/^0+/, '') || '0';
    inexact = inexact || rounded.inexact;
    qBig = BigInt(DECIMAL32_Q_MIN);

    if (digits === '0') {
      underflow = true;
      const encoded = encodeFiniteParts(parsed.sign, '0000000', DECIMAL32_Q_MIN);
      return {
        ok: true,
        category: 'zero',
        label: 'Underflow → Zero',
        sign: parsed.sign,
        significand: '0000000',
        exponent: DECIMAL32_Q_MIN,
        flags: { inexact, overflow: false, underflow, subnormal: false },
        ...encoded,
      };
    }
  }

  const q = Number(qBig);
  const significand7 = digits.padStart(DECIMAL32_PRECISION, '0');

  // A finite non-zero decimal32 is subnormal when its magnitude < 10^(Q_MIN + P - 1) = 10^-95,
  // equivalently q + (digits.length - 1) < -95.
  const msdOrder = q + (digits.length - 1);
  const isSubnormal = msdOrder < -95;
  if (isSubnormal && inexact) {
    underflow = true;
  }

  const encoded = encodeFiniteParts(parsed.sign, significand7, q);
  return {
    ok: true,
    category: isSubnormal ? 'subnormal' : 'finite',
    label: isSubnormal ? 'Subnormal · DPD' : 'Finite · DPD',
    sign: parsed.sign,
    significand: significand7,
    exponent: q,
    flags: { inexact, overflow, underflow, subnormal: isSubnormal },
    ...encoded,
  };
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