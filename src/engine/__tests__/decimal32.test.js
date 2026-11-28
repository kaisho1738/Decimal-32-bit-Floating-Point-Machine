import { describe, expect, it } from 'vitest';
import { encodeDPDDeclet, decodeDPDDeclet } from '../dpd.js';
import { roundDecimalDigits, incrementDigitString, ROUNDING_MODES } from '../rounding.js';
import {
  encodeDecimal32,
  decodeDecimal32Bits,
  DECIMAL32_Q_MIN,
  DECIMAL32_Q_MAX,
} from '../decimal32.js';

describe('DPD declet encoding & decoding', () => {
  it('matches known IEEE 754 DPD truth-table vectors', () => {
    expect(encodeDPDDeclet(0, 1, 2)).toBe('0000010010');
    expect(encodeDPDDeclet(3, 4, 5)).toBe('0111000101');
    expect(encodeDPDDeclet(0, 0, 9)).toBe('0000001001');
    expect(encodeDPDDeclet(0, 8, 0)).toBe('0000001010');
    expect(encodeDPDDeclet(8, 0, 0)).toBe('0000001100');
    expect(encodeDPDDeclet(9, 8, 7)).toBe('1110001111');
    expect(encodeDPDDeclet(9, 7, 8)).toBe('1110111110');
    expect(encodeDPDDeclet(7, 9, 8)).toBe('1111011110');
    expect(encodeDPDDeclet(9, 9, 9)).toBe('0011111111');
  });

  it('round-trips all 1,000 digit combinations (000..999) uniquely', () => {
    const seenCodes = new Set();
    for (let d1 = 0; d1 <= 9; d1 += 1) {
      for (let d2 = 0; d2 <= 9; d2 += 1) {
        for (let d3 = 0; d3 <= 9; d3 += 1) {
          const code = encodeDPDDeclet(d1, d2, d3);
          expect(code).toHaveLength(10);
          expect(seenCodes.has(code)).toBe(false);
          seenCodes.add(code);
          expect(decodeDPDDeclet(code)).toEqual([d1, d2, d3]);
        }
      }
    }
    expect(seenCodes.size).toBe(1000);
  });
});

describe('Normal finite inputs', () => {
  it('encodes standard positive and negative decimals with spaced binary and hex', () => {
    const neg = encodeDecimal32('-123.45');
    expect(neg.ok).toBe(true);
    expect(neg.category).toBe('finite');
    expect(neg.binarySpaced).toBe('1 01000 100011 0000010010 0111000101');
    expect(neg.hex).toBe('0xA23049C5');
    expect(neg.significand).toBe('0012345');
    expect(neg.exponent).toBe(-2);
    expect(neg.biasedExponent).toBe(99);
    expect(decodeDecimal32Bits(neg.hex)).toMatchObject({
      kind: 'finite',
      sign: 1,
      significand: '0012345',
      exponent: -2,
    });

    const pos = encodeDecimal32('12.345');
    expect(pos.binarySpaced).toBe('0 01000 100010 0000010010 0111000101');
    expect(pos.hex).toBe('0x222049C5');
  });

  it('supports leading/trailing decimal points, whitespace padding, and scientific notation', () => {
    const leadingDot = encodeDecimal32('  .5  ');
    expect(leadingDot).toMatchObject({
      ok: true,
      category: 'finite',
      sign: 0,
      significand: '0000005',
      exponent: -1,
      biasedExponent: 100,
    });

    const trailingDot = encodeDecimal32('+42.');
    expect(trailingDot).toMatchObject({
      ok: true,
      category: 'finite',
      sign: 0,
      significand: '0000042',
      exponent: 0,
      biasedExponent: 101,
    });

    const sciLower = encodeDecimal32('1.25e-4');
    expect(sciLower).toMatchObject({
      ok: true,
      category: 'finite',
      sign: 0,
      significand: '0000125',
      exponent: -6,
      biasedExponent: 95,
    });

    const sciUpper = encodeDecimal32('-3.5E+2');
    expect(sciUpper).toMatchObject({
      ok: true,
      category: 'finite',
      sign: 1,
      significand: '0000035',
      exponent: 1,
      biasedExponent: 102,
    });
  });

  it('preserves cohort trailing fractional zeros and strips excess leading zeros', () => {
    const cohort = encodeDecimal32('00012.3400');
    expect(cohort).toMatchObject({
      ok: true,
      category: 'finite',
      significand: '0123400',
      exponent: -4,
      flags: { inexact: false },
    });

    const exactTrailingZeroTrim = encodeDecimal32('1234567.00');
    expect(exactTrailingZeroTrim).toMatchObject({
      ok: true,
      category: 'finite',
      significand: '1234567',
      exponent: 0,
      flags: { inexact: false },
    });
  });

  it('encodes MSD 8 and 9 using 11ee_c0 combination field and max finite bounds', () => {
    const maxPos = encodeDecimal32('9.999999e96');
    expect(maxPos).toMatchObject({
      ok: true,
      category: 'finite',
      binarySpaced: '0 11101 111111 0011111111 0011111111',
      hex: '0x77F3FCFF',
      significand: '9999999',
      exponent: 90,
      biasedExponent: 191,
    });

    const maxNeg = encodeDecimal32('-9.999999e96');
    expect(maxNeg).toMatchObject({
      ok: true,
      category: 'finite',
      binarySpaced: '1 11101 111111 0011111111 0011111111',
      hex: '0xF7F3FCFF',
    });

    const eightMsd = encodeDecimal32('8000000');
    expect(eightMsd.ok).toBe(true);
    expect(eightMsd.fields.combination).toBe('11010');
    expect(decodeDecimal32Bits(eightMsd.hex)).toMatchObject({
      significand: '8000000',
      exponent: 0,
    });
  });

  it('left-shifts finite digits when exponent exceeds Q_MAX up to 7 digits', () => {
    const shifted = encodeDecimal32('12e95');
    expect(shifted).toMatchObject({
      ok: true,
      category: 'finite',
      significand: '1200000',
      exponent: 90,
      biasedExponent: 191,
      flags: { overflow: false, inexact: false },
    });
  });

  it('rounds inputs with more than 7 significant digits using ties-to-even', () => {
    const carryRound = encodeDecimal32('9.9999995');
    expect(carryRound).toMatchObject({
      ok: true,
      significand: '1000000',
      exponent: -5,
      flags: { inexact: true },
    });

    expect(encodeDecimal32('1234562.5').significand).toBe('1234562');
    expect(encodeDecimal32('1234563.5').significand).toBe('1234564');
  });
});

describe('Subnormal and boundary inputs', () => {
  it('distinguishes smallest normal from subnormal numbers', () => {
    const smallestNormal = encodeDecimal32('1e-95');
    expect(smallestNormal).toMatchObject({
      ok: true,
      category: 'finite',
      significand: '0000001',
      exponent: -95,
      flags: { subnormal: false, underflow: false },
    });

    const smallestSub = encodeDecimal32('1e-101');
    expect(smallestSub).toMatchObject({
      ok: true,
      category: 'subnormal',
      significand: '0000001',
      exponent: -101,
      biasedExponent: 0,
      hex: '0x00000001',
      flags: { subnormal: true, inexact: false, underflow: false },
    });
  });

  it('handles subnormal rounding and carry into normal range without dropping digits', () => {
    // 9.999999e-96 = 999999.9e-101 -> ties-to-even rounds up to 1000000e-101 (normal)
    const roundedToNormal = encodeDecimal32('9.999999e-96');
    expect(roundedToNormal).toMatchObject({
      ok: true,
      category: 'finite',
      significand: '1000000',
      exponent: -101,
      biasedExponent: 0,
      flags: { inexact: true, subnormal: false },
    });

    // Subnormal ties-to-even checks at q = -101
    expect(encodeDecimal32('1.5e-101')).toMatchObject({
      category: 'subnormal',
      significand: '0000002',
      exponent: -101,
      flags: { inexact: true, underflow: true },
    });

    expect(encodeDecimal32('0.5e-101')).toMatchObject({
      category: 'zero',
      significand: '0000000',
      exponent: -101,
      flags: { inexact: true, underflow: true },
    });

    expect(encodeDecimal32('9e-102')).toMatchObject({
      category: 'subnormal',
      significand: '0000001',
      exponent: -101,
      flags: { inexact: true, underflow: true },
    });
  });
});

describe('Special cases (Zeroes, Infinity, NaN, Overflow, Underflow)', () => {
  it('preserves signed zeroes and clamps cohort exponent', () => {
    expect(encodeDecimal32('0')).toMatchObject({
      ok: true,
      category: 'zero',
      sign: 0,
      binarySpaced: '0 01000 100101 0000000000 0000000000',
      hex: '0x22500000',
    });

    expect(encodeDecimal32('-0')).toMatchObject({
      ok: true,
      category: 'zero',
      sign: 1,
      binarySpaced: '1 01000 100101 0000000000 0000000000',
      hex: '0xA2500000',
    });

    expect(encodeDecimal32('-0.00')).toMatchObject({
      ok: true,
      category: 'zero',
      sign: 1,
      exponent: -2,
      biasedExponent: 99,
    });

    expect(encodeDecimal32('0e200').exponent).toBe(90);
    expect(encodeDecimal32('-0e-200')).toMatchObject({
      sign: 1,
      exponent: -101,
    });
  });

  it('encodes Infinity, qNaN, and sNaN across case variants', () => {
    for (const input of ['Inf', '+Inf', 'Infinity', '+infinity']) {
      expect(encodeDecimal32(input)).toMatchObject({
        ok: true,
        category: 'infinity',
        sign: 0,
        binarySpaced: '0 11110 000000 0000000000 0000000000',
        hex: '0x78000000',
      });
    }

    for (const input of ['-Inf', '-Infinity', '-INF']) {
      expect(encodeDecimal32(input)).toMatchObject({
        ok: true,
        category: 'infinity',
        sign: 1,
        binarySpaced: '1 11110 000000 0000000000 0000000000',
        hex: '0xF8000000',
      });
    }

    for (const input of ['NaN', 'qNaN', 'qnan', '+qNaN']) {
      expect(encodeDecimal32(input)).toMatchObject({
        ok: true,
        category: 'qnan',
        sign: 0,
        binarySpaced: '0 11111 000000 0000000000 0000000000',
        hex: '0x7C000000',
      });
    }

    expect(encodeDecimal32('-qNaN')).toMatchObject({
      ok: true,
      category: 'qnan',
      sign: 1,
      hex: '0xFC000000',
    });

    expect(encodeDecimal32('sNaN')).toMatchObject({
      ok: true,
      category: 'snan',
      sign: 0,
      binarySpaced: '0 11111 100000 0000000000 0000000000',
      hex: '0x7E000000',
    });

    expect(encodeDecimal32('-SNAN')).toMatchObject({
      ok: true,
      category: 'snan',
      sign: 1,
      binarySpaced: '1 11111 100000 0000000000 0000000000',
      hex: '0xFE000000',
    });
  });

  it('handles overflow and extreme-exponent underflow safely', () => {
    expect(encodeDecimal32('1e97')).toMatchObject({
      ok: true,
      category: 'infinity',
      sign: 0,
      hex: '0x78000000',
      flags: { overflow: true, inexact: true },
    });

    expect(encodeDecimal32('-9.9999995e96')).toMatchObject({
      ok: true,
      category: 'infinity',
      sign: 1,
      hex: '0xF8000000',
      flags: { overflow: true, inexact: true },
    });

    expect(encodeDecimal32('1e999999999').hex).toBe('0x78000000');

    expect(encodeDecimal32('-1e-999999999')).toMatchObject({
      ok: true,
      category: 'zero',
      sign: 1,
      exponent: -101,
      flags: { underflow: true, inexact: true },
    });
  });
});

describe('Input error handling', () => {
  it('rejects empty, whitespace-only, non-string, and sign-only inputs', () => {
    expect(encodeDecimal32(null)).toEqual({ ok: false, error: 'Input must be a string.' });
    expect(encodeDecimal32(123)).toEqual({ ok: false, error: 'Input must be a string.' });
    expect(encodeDecimal32('').ok).toBe(false);
    expect(encodeDecimal32('   ').ok).toBe(false);
    expect(encodeDecimal32('+').error).toMatch(/Incomplete input after sign/);
    expect(encodeDecimal32('-').error).toMatch(/Incomplete input after sign/);
  });

  it('gives clear error messages for common syntax mistakes', () => {
    expect(encodeDecimal32('123 456').error).toMatch(/Spaces are not allowed/);
    expect(encodeDecimal32('1,234.56').error).toMatch(/Commas are not supported/);
    expect(encodeDecimal32('0xA23049C5').error).toMatch(/base-10 decimal number/);
    expect(encodeDecimal32('0b1010').error).toMatch(/base-10 decimal number/);
    expect(encodeDecimal32('12.34.56').error).toMatch(/multiple decimal points/);
    expect(encodeDecimal32('1.2e').error).toMatch(/scientific notation/);
    expect(encodeDecimal32('1.2e+').error).toMatch(/scientific notation/);
    expect(encodeDecimal32('e5').error).toMatch(/scientific notation/);
    expect(encodeDecimal32('1.2e3.4').error).toMatch(/scientific notation/);
  });

  it('rejects malformed tokens and non-numeric strings', () => {
    for (const invalid of ['abc', '.', '-.', '+.', '+-5', 'Infinity1', '12$3']) {
      const res = encodeDecimal32(invalid);
      expect(res.ok).toBe(false);
      expect(res.error).toBeTruthy();
    }
  });

  it('rejects extended malformed syntax, sign-space combos, and non-string edge cases', () => {
    for (const invalid of [
      undefined,
      {},
      [],
      true,
      '+ 1',
      '- Inf',
      '−5',
      '1_000',
      '++1',
      '--1',
      '-+1',
      '1e-',
      '1e+-2',
      '.e5',
      '-.e5',
      '1e1e1',
      '-0x10',
      '0o77',
      '0XFF',
      'Inf2',
      'NaN1',
      'sNaN(1)',
    ]) {
      const res = encodeDecimal32(invalid);
      expect(res.ok).toBe(false);
      expect(res.error).toBeTruthy();
    }
  });
});

describe('QA: DPD exhaustive bit-space & error validation', () => {
  it('decodes all 1,024 possible 10-bit DPD patterns into valid decimal digit triples', () => {
    for (let bits = 0; bits < 1024; bits += 1) {
      const bin = bits.toString(2).padStart(10, '0');
      const [d1, d2, d3] = decodeDPDDeclet(bin);
      expect(d1).toBeGreaterThanOrEqual(0);
      expect(d1).toBeLessThanOrEqual(9);
      expect(d2).toBeGreaterThanOrEqual(0);
      expect(d2).toBeLessThanOrEqual(9);
      expect(d3).toBeGreaterThanOrEqual(0);
      expect(d3).toBeLessThanOrEqual(9);
    }

    // Non-canonical redundant patterns (v=w=x=s=t=1, pq != 00) ignore pq per IEEE 754-2008
    expect(decodeDPDDeclet('1101111110')).toEqual([8, 9, 8]);
    expect(decodeDPDDeclet('0101111110')).toEqual([8, 9, 8]);
    expect(decodeDPDDeclet('1001111110')).toEqual([8, 9, 8]);
  });

  it('validates DPD encoder and decoder arguments', () => {
    expect(() => encodeDPDDeclet(-1, 0, 0)).toThrow(RangeError);
    expect(() => encodeDPDDeclet(0, 10, 0)).toThrow(RangeError);
    expect(() => encodeDPDDeclet(0, 0, 1.5)).toThrow(RangeError);
    expect(() => encodeDPDDeclet('1', 0, 0)).toThrow(RangeError);

    expect(() => decodeDPDDeclet('010101010')).toThrow(RangeError);
    expect(() => decodeDPDDeclet('01010101010')).toThrow(RangeError);
    expect(() => decodeDPDDeclet('0101210101')).toThrow(RangeError);
    expect(() => decodeDPDDeclet(null)).toThrow(RangeError);
  });
});

describe('QA: Rounding helpers & modes', () => {
  it('handles incrementDigitString carries and normal increments', () => {
    expect(incrementDigitString('0')).toEqual({ digits: '1', carry: false });
    expect(incrementDigitString('199')).toEqual({ digits: '200', carry: false });
    expect(incrementDigitString('9999999')).toEqual({ digits: '10000000', carry: true });
  });

  it('supports TIES_TO_EVEN, CHOP, ROUND_UP, and ROUND_DOWN accurately', () => {
    // Exact zero tail is never inexact
    expect(roundDecimalDigits('1234000', 4, ROUNDING_MODES.ROUND_UP, false)).toEqual({
      digits: '1234',
      carry: false,
      inexact: false,
    });

    // Ties-to-even with sticky digits vs exact tie
    expect(roundDecimalDigits('1234500', 4, ROUNDING_MODES.TIES_TO_EVEN)).toEqual({
      digits: '1234',
      carry: false,
      inexact: true,
    });
    expect(roundDecimalDigits('1234501', 4, ROUNDING_MODES.TIES_TO_EVEN)).toEqual({
      digits: '1235',
      carry: false,
      inexact: true,
    });
    expect(roundDecimalDigits('1235500', 4, ROUNDING_MODES.TIES_TO_EVEN)).toEqual({
      digits: '1236',
      carry: false,
      inexact: true,
    });

    // Directed rounding modes
    expect(roundDecimalDigits('1234001', 4, ROUNDING_MODES.CHOP, false).digits).toBe('1234');
    expect(roundDecimalDigits('1234999', 4, ROUNDING_MODES.CHOP, true).digits).toBe('1234');
    expect(roundDecimalDigits('1234001', 4, ROUNDING_MODES.ROUND_UP, false).digits).toBe('1235');
    expect(roundDecimalDigits('1234001', 4, ROUNDING_MODES.ROUND_UP, true).digits).toBe('1234');
    expect(roundDecimalDigits('1234001', 4, ROUNDING_MODES.ROUND_DOWN, false).digits).toBe('1234');
    expect(roundDecimalDigits('1234001', 4, ROUNDING_MODES.ROUND_DOWN, true).digits).toBe('1235');
  });

  it('rejects invalid targetLength or unsupported rounding mode', () => {
    expect(() => roundDecimalDigits('123', 0)).toThrow(RangeError);
    expect(() => roundDecimalDigits('123', -2)).toThrow(RangeError);
    expect(() => roundDecimalDigits('123', 1.5)).toThrow(RangeError);
    expect(() => roundDecimalDigits('12345', 3, 'invalid-mode')).toThrow(Error);
  });
});

describe('QA: Exhaustive combination field, sign, and exponent round-trips', () => {
  it('round-trips every MSD (0..9) across every valid exponent (q = -101..90) and both signs', () => {
    for (const signPrefix of ['', '-']) {
      const expectedSign = signPrefix === '-' ? 1 : 0;
      for (let d0 = 0; d0 <= 9; d0 += 1) {
        const significand = `${d0}123456`;
        for (let q = DECIMAL32_Q_MIN; q <= DECIMAL32_Q_MAX; q += 1) {
          const input = `${signPrefix}${significand}e${q}`;
          const encoded = encodeDecimal32(input);
          expect(encoded.ok).toBe(true);
          expect(encoded.sign).toBe(expectedSign);
          expect(encoded.significand).toBe(significand);
          expect(encoded.exponent).toBe(q);
          expect(encoded.biasedExponent).toBe(q + 101);
          expect(encoded.binary32).toHaveLength(32);

          const decoded = decodeDecimal32Bits(encoded.hex);
          expect(decoded).toEqual({
            kind: 'finite',
            sign: expectedSign,
            significand,
            exponent: q,
            biasedExponent: q + 101,
          });
          expect(decodeDecimal32Bits(encoded.binarySpaced)).toEqual(decoded);
        }
      }
    }
  });
});

describe('QA: Double-rounding prevention & subnormal/underflow edge cases', () => {
  it('avoids double rounding when >7 digits fall strictly below 10^-95', () => {
    // 1.4999999e-101 is closer to 1e-101 than 2e-101
    expect(encodeDecimal32('14999999e-108')).toMatchObject({
      ok: true,
      category: 'subnormal',
      significand: '0000001',
      exponent: -101,
      hex: '0x00000001',
      flags: { inexact: true, underflow: true, subnormal: true, overflow: false },
    });

    expect(encodeDecimal32('-14999999e-108')).toMatchObject({
      ok: true,
      category: 'subnormal',
      sign: 1,
      significand: '0000001',
      exponent: -101,
      hex: '0x80000001',
      flags: { inexact: true, underflow: true, subnormal: true },
    });

    // Sticky digit past 7 digits must still round 0.50000000001e-101 up to 1e-101
    expect(encodeDecimal32('0.50000000001e-101')).toMatchObject({
      ok: true,
      category: 'subnormal',
      significand: '0000001',
      exponent: -101,
      hex: '0x00000001',
      flags: { inexact: true, underflow: true, subnormal: true },
    });

    // 123455.49e-101 must round to 123455e-101 (not 123456e-101 via intermediate .55->.5)
    expect(encodeDecimal32('12345549e-103')).toMatchObject({
      ok: true,
      category: 'subnormal',
      significand: '0123455',
      exponent: -101,
      flags: { inexact: true, underflow: true, subnormal: true },
    });

    // 999999.49e-101 must stay subnormal 999999e-101 (not carry into normal 1000000e-101)
    expect(encodeDecimal32('99999949e-103')).toMatchObject({
      ok: true,
      category: 'subnormal',
      significand: '0999999',
      exponent: -101,
      flags: { inexact: true, underflow: true, subnormal: true },
    });

    // 999999.50e-101 is an exact tie between odd 999999 and even 1000000 -> rounds to normal
    expect(encodeDecimal32('99999950e-103')).toMatchObject({
      ok: true,
      category: 'finite',
      significand: '1000000',
      exponent: -101,
      flags: { inexact: true, underflow: false, subnormal: false },
    });

    // 999998.50e-101 is an exact tie between even 999998 and odd 999999 -> stays 999998
    expect(encodeDecimal32('99999850e-103')).toMatchObject({
      ok: true,
      category: 'subnormal',
      significand: '0999998',
      exponent: -101,
      flags: { inexact: true, underflow: true, subnormal: true },
    });
  });

  it('preserves exactness for subnormals with trailing zeros and normal 10^-95 cohorts', () => {
    expect(encodeDecimal32('1.0e-101')).toMatchObject({
      ok: true,
      category: 'subnormal',
      significand: '0000001',
      exponent: -101,
      flags: { inexact: false, underflow: false, subnormal: true },
    });

    expect(encodeDecimal32('1.00000000e-101')).toMatchObject({
      ok: true,
      category: 'subnormal',
      significand: '0000001',
      exponent: -101,
      flags: { inexact: false, underflow: false, subnormal: true },
    });

    // 1.000000e-95 has biasedExponent = 0 (q = -101) yet is NORMAL, not subnormal
    expect(encodeDecimal32('1.000000e-95')).toMatchObject({
      ok: true,
      category: 'finite',
      significand: '1000000',
      exponent: -101,
      biasedExponent: 0,
      flags: { inexact: false, underflow: false, subnormal: false },
    });

    expect(encodeDecimal32('8.000000e-95')).toMatchObject({
      ok: true,
      category: 'finite',
      significand: '8000000',
      exponent: -101,
      biasedExponent: 0,
      hex: '0x60000000',
      flags: { subnormal: false },
    });
  });

  it('handles signed underflow to zero and sticky subnormal rounding', () => {
    expect(encodeDecimal32('-0.5e-101')).toMatchObject({
      ok: true,
      category: 'zero',
      sign: 1,
      significand: '0000000',
      exponent: -101,
      hex: '0x80000000',
      flags: { inexact: true, underflow: true, subnormal: false },
    });

    expect(encodeDecimal32('2.5e-101')).toMatchObject({
      ok: true,
      category: 'subnormal',
      significand: '0000002',
      exponent: -101,
      flags: { inexact: true, underflow: true },
    });

    expect(encodeDecimal32('2.50000000001e-101')).toMatchObject({
      ok: true,
      category: 'subnormal',
      significand: '0000003',
      exponent: -101,
      flags: { inexact: true, underflow: true },
    });

    expect(encodeDecimal32(`0.${'0'.repeat(500)}1`)).toMatchObject({
      ok: true,
      category: 'zero',
      sign: 0,
      exponent: -101,
      flags: { inexact: true, underflow: true },
    });
  });
});

describe('QA: Overflow boundaries, long digit strings, zero cohorts, and decoder edge cases', () => {
  it('handles exact max finite vs rounding-induced overflow and left-shifts', () => {
    expect(encodeDecimal32('9.9999994999999e96')).toMatchObject({
      ok: true,
      category: 'finite',
      significand: '9999999',
      exponent: 90,
      hex: '0x77F3FCFF',
      flags: { overflow: false, inexact: true },
    });

    expect(encodeDecimal32('1e96')).toMatchObject({
      ok: true,
      category: 'finite',
      significand: '1000000',
      exponent: 90,
      flags: { overflow: false, inexact: false },
    });

    expect(encodeDecimal32('10e96')).toMatchObject({
      ok: true,
      category: 'infinity',
      sign: 0,
      hex: '0x78000000',
      flags: { overflow: true, inexact: true },
    });

    expect(encodeDecimal32('-1000000e91')).toMatchObject({
      ok: true,
      category: 'infinity',
      sign: 1,
      hex: '0xF8000000',
      flags: { overflow: true, inexact: true },
    });

    // Very long exact digit string
    expect(encodeDecimal32(`1${'0'.repeat(1000)}e-1000`)).toMatchObject({
      ok: true,
      category: 'finite',
      significand: '1000000',
      exponent: -6,
      flags: { inexact: false, overflow: false },
    });
  });

  it('handles all zero syntax forms and arbitrary-size cohort exponents', () => {
    expect(encodeDecimal32('-.0')).toMatchObject({
      ok: true,
      category: 'zero',
      sign: 1,
      exponent: -1,
    });
    expect(encodeDecimal32('+0.')).toMatchObject({
      ok: true,
      category: 'zero',
      sign: 0,
      exponent: 0,
    });
    expect(encodeDecimal32('-0e99999999999999999999')).toMatchObject({
      ok: true,
      category: 'zero',
      sign: 1,
      exponent: 90,
      flags: { inexact: false, overflow: false, underflow: false },
    });
    expect(encodeDecimal32('0e-99999999999999999999')).toMatchObject({
      ok: true,
      category: 'zero',
      sign: 0,
      exponent: -101,
      flags: { inexact: false, overflow: false, underflow: false },
    });
  });

  it('handles decodeDecimal32Bits hex/binary formatting, non-canonical specials, and invalid inputs', () => {
    expect(decodeDecimal32Bits('  0x78000001  ')).toEqual({ kind: 'infinity', sign: 0 });
    expect(decodeDecimal32Bits('ffffffff')).toEqual({ kind: 'snan', sign: 1 });
    expect(decodeDecimal32Bits('7c000005')).toEqual({ kind: 'qnan', sign: 0 });
    expect(decodeDecimal32Bits('00000000 00000000 00000000 00000001')).toMatchObject({
      kind: 'finite',
      sign: 0,
      significand: '0000001',
      exponent: -101,
    });

    expect(() => decodeDecimal32Bits(null)).toThrow(RangeError);
    expect(() => decodeDecimal32Bits(123)).toThrow(RangeError);
    expect(() => decodeDecimal32Bits('00000000')).toThrow(RangeError);
    expect(() => decodeDecimal32Bits('0x123')).toThrow(RangeError);
    expect(() => decodeDecimal32Bits('0101')).toThrow(RangeError);
  });
});
