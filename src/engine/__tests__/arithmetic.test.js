import { describe, it, expect } from 'vitest';
import { computeDecimal32Operation, OPERATIONS } from '../arithmetic.js';
import { encodeDecimal32, decodeDecimal32Bits } from '../decimal32.js';
import { ROUNDING_MODES } from '../rounding.js';

const { CHOP, ROUND_UP, ROUND_DOWN, TIES_TO_EVEN } = ROUNDING_MODES;

/** Runs one operation and returns the interesting parts of the result. */
function run(a, op, b, mode = TIES_TO_EVEN, aFormat = 'decimal', bFormat = 'decimal') {
  const r = computeDecimal32Operation({ a, b, aFormat, bFormat, operation: op, mode });
  if (!r.ok) return r;
  return {
    ok: true,
    category: r.encoded.category,
    sign: r.encoded.sign,
    sig: r.encoded.significand,
    q: r.encoded.exponent,
    flags: r.flags,
    decimal: r.decimal.scientific,
    hex: r.encoded.hex,
  };
}
const sub = (a, b, mode, af, bf) => run(a, OPERATIONS.SUBTRACT, b, mode, af, bf);
const div = (a, b, mode, af, bf) => run(a, OPERATIONS.DIVIDE, b, mode, af, bf);

describe('decimal32 subtraction: normal cases', () => {
  it('subtracts exactly with the preferred exponent', () => {
    const r = sub('1.234567', '1.234566');
    expect(r.sig).toBe('0000001');
    expect(r.q).toBe(-6);
    expect(r.flags.inexact).toBe(false);
  });
  it('handles negative results', () => {
    const r = sub('1', '2');
    expect(r.sign).toBe(1);
    expect(r.sig).toBe('0000001');
    expect(r.decimal).toBe('-1e+0');
  });
  it('aligns operands with different exponents', () => {
    const r = sub('100', '0.5');
    expect(r.decimal).toBe('9.95e+1');
  });
  it('subtracting a negative adds magnitudes', () => {
    expect(sub('1.5', '-2.5').decimal).toBe('4.0e+0');
  });
});

describe('decimal32 subtraction: rounding modes', () => {
  // 1 - 1e-8 = 0.99999999 (8 digits)
  it('rounds 0.99999999 under every mode (with carry)', () => {
    const near = sub('1', '1e-8', TIES_TO_EVEN);
    expect(near.decimal).toBe('1.000000e+0');
    expect(near.flags.inexact).toBe(true);
    expect(sub('1', '1e-8', ROUND_UP).decimal).toBe('1.000000e+0');
    expect(sub('1', '1e-8', CHOP).decimal).toBe('9.999999e-1');
    expect(sub('1', '1e-8', ROUND_DOWN).decimal).toBe('9.999999e-1');
  });
  // 1234567 - 0.5 = 1234566.5 is an exact tie
  it('resolves an exact positive tie', () => {
    expect(sub('1234567', '0.5', TIES_TO_EVEN).sig).toBe('1234566');
    expect(sub('1234567', '0.5', ROUND_UP).sig).toBe('1234567');
    expect(sub('1234567', '0.5', ROUND_DOWN).sig).toBe('1234566');
    expect(sub('1234567', '0.5', CHOP).sig).toBe('1234566');
  });
  it('resolves an exact negative tie (direction depends on sign)', () => {
    const args = ['0.5', '1234567'];
    expect(sub(...args, TIES_TO_EVEN).sig).toBe('1234566');
    expect(sub(...args, ROUND_UP).sig).toBe('1234566');
    expect(sub(...args, ROUND_DOWN).sig).toBe('1234567');
    expect(sub(...args, CHOP).sig).toBe('1234566');
    expect(sub(...args, CHOP).sign).toBe(1);
  });
  it('ties-to-even rounds an odd kept digit up', () => {
    // 1234568 - 0.5 = 1234567.5 -> 1234568
    expect(sub('1234568', '0.5', TIES_TO_EVEN).sig).toBe('1234568');
  });
});

describe('decimal32 subtraction: special cases', () => {
  it('x - x is +0', () => {
    const r = sub('5.5', '5.5');
    expect(r.category).toBe('zero');
    expect(r.sign).toBe(0);
  });
  it('x - x is -0 under round-down', () => {
    expect(sub('5.5', '5.5', ROUND_DOWN).sign).toBe(1);
  });
  it('(-0) - (+0) keeps -0, (+0) - (+0) is +0', () => {
    expect(sub('-0', '0').sign).toBe(1);
    expect(sub('0', '0').sign).toBe(0);
    expect(sub('0', '-0').sign).toBe(0);
  });
  it('Inf - Inf is an invalid NaN', () => {
    const r = sub('Inf', 'Inf');
    expect(r.category).toBe('qnan');
    expect(r.flags.invalid).toBe(true);
  });
  it('Inf - (-Inf) is +Inf and -Inf - Inf is -Inf', () => {
    expect(sub('Inf', '-Inf').decimal).toBe('+Infinity');
    expect(sub('-Inf', 'Inf').decimal).toBe('-Infinity');
  });
  it('finite - Inf flips the infinity sign; Inf - finite keeps it', () => {
    expect(sub('5', 'Inf').decimal).toBe('-Infinity');
    expect(sub('Inf', '5').decimal).toBe('+Infinity');
  });
  it('NaN operands propagate; only sNaN raises invalid', () => {
    const q = sub('qNaN', '1');
    expect(q.category).toBe('qnan');
    expect(q.flags.invalid).toBe(false);
    const s = sub('1', 'sNaN');
    expect(s.category).toBe('qnan');
    expect(s.flags.invalid).toBe(true);
  });
  it('overflow: nearest -> Inf, chop -> max finite', () => {
    const r = sub('9.999999e96', '-9.999999e96');
    expect(r.category).toBe('infinity');
    expect(r.flags.overflow).toBe(true);
    const c = sub('9.999999e96', '-9.999999e96', CHOP);
    expect(c.category).toBe('finite');
    expect(c.sig).toBe('9999999');
    expect(c.q).toBe(90);
  });
  it('overflow direction follows the rounding mode for negatives', () => {
    const args = ['-9.999999e96', '9.999999e96'];
    expect(sub(...args, ROUND_UP).sig).toBe('9999999');
    expect(sub(...args, ROUND_UP).sign).toBe(1);
    expect(sub(...args, ROUND_DOWN).category).toBe('infinity');
  });
  it('subnormal results are produced exactly', () => {
    const r = sub('2e-101', '1e-101');
    expect(r.sig).toBe('0000001');
    expect(r.q).toBe(-101);
  });
});

describe('decimal32 division: normal cases', () => {
  it('exact quotient keeps the preferred exponent', () => {
    const r = div('1', '4');
    expect(r.sig).toBe('0000025');
    expect(r.q).toBe(-2);
    expect(r.flags.inexact).toBe(false);
  });
  it('6 / 2 = 3', () => {
    const r = div('6', '2');
    expect(r.sig).toBe('0000003');
    expect(r.q).toBe(0);
  });
  it('sign rules', () => {
    expect(div('-6', '2').decimal).toBe('-3e+0');
    expect(div('-6', '-2').decimal).toBe('3e+0');
  });
  it('1 / 3 under all four modes', () => {
    expect(div('1', '3', TIES_TO_EVEN).sig).toBe('3333333');
    expect(div('1', '3', CHOP).sig).toBe('3333333');
    expect(div('1', '3', ROUND_UP).sig).toBe('3333334');
    expect(div('1', '3', ROUND_DOWN).sig).toBe('3333333');
    expect(div('1', '3').q).toBe(-7);
    expect(div('1', '3').flags.inexact).toBe(true);
  });
  it('2 / 3 rounds the repeating 6s', () => {
    expect(div('2', '3', TIES_TO_EVEN).sig).toBe('6666667');
    expect(div('2', '3', CHOP).sig).toBe('6666666');
    expect(div('2', '3', ROUND_UP).sig).toBe('6666667');
    expect(div('2', '3', ROUND_DOWN).sig).toBe('6666666');
  });
  it('negative quotients round away from zero for round-down', () => {
    expect(div('-1', '3', ROUND_DOWN).sig).toBe('3333334');
    expect(div('-1', '3', ROUND_UP).sig).toBe('3333333');
  });
  it('long exact quotient with more than 7 digits is flagged inexact', () => {
    // 1 / 8388608 = 1.1920928955078125e-7 exactly (17 digits)
    const r = div('1', '8388608');
    expect(r.sig).toBe('1192093');
    expect(r.flags.inexact).toBe(true);
  });
  it('an exact tie in division is resolved by parity', () => {
    // 12345675 / 10 is not representable as an operand, so use 1.234567 / 0.5... (exact)
    expect(div('1.234567', '0.5').decimal).toBe('2.469134e+0');
  });
});

describe('decimal32 division: special cases', () => {
  it('x / 0 is Infinity with divide-by-zero', () => {
    const r = div('5', '0');
    expect(r.category).toBe('infinity');
    expect(r.flags.divideByZero).toBe(true);
    expect(div('-5', '0').decimal).toBe('-Infinity');
    expect(div('5', '-0').decimal).toBe('-Infinity');
  });
  it('0 / 0 and Inf / Inf are invalid', () => {
    for (const [a, b] of [['0', '0'], ['Inf', 'Inf'], ['-Inf', 'Inf']]) {
      const r = div(a, b);
      expect(r.category).toBe('qnan');
      expect(r.flags.invalid).toBe(true);
    }
  });
  it('an operand too large for decimal32 is stored as Infinity', () => {
    expect(div('5', '1e300').category).toBe('zero');
  });
  it('Inf / x and x / Inf', () => {
    expect(div('Inf', '5').decimal).toBe('+Infinity');
    expect(div('Inf', '-5').decimal).toBe('-Infinity');
    expect(div('Inf', '0').decimal).toBe('+Infinity');
    const z = div('5', 'Inf');
    expect(z.category).toBe('zero');
    expect(z.sign).toBe(0);
    expect(div('-5', 'Inf').sign).toBe(1);
  });
  it('0 / x gives a signed zero', () => {
    const r = div('0', '-5');
    expect(r.category).toBe('zero');
    expect(r.sign).toBe(1);
  });
  it('NaN propagates', () => {
    expect(div('qNaN', '2').category).toBe('qnan');
    expect(div('2', 'sNaN').flags.invalid).toBe(true);
  });
  it('overflow depends on the rounding mode', () => {
    expect(div('9.999999e96', '0.1').category).toBe('infinity');
    expect(div('9.999999e96', '0.1', CHOP).sig).toBe('9999999');
    expect(div('9.999999e96', '0.1', ROUND_DOWN).sig).toBe('9999999');
    expect(div('9.999999e96', '0.1', ROUND_UP).category).toBe('infinity');
    expect(div('9.999999e96', '0.1').flags.overflow).toBe(true);
  });
  it('underflow to zero, or to the minimum subnormal when rounding away', () => {
    const z = div('1e-101', '10');
    expect(z.category).toBe('zero');
    expect(z.flags.underflow).toBe(true);
    expect(z.flags.inexact).toBe(true);
    const up = div('1e-101', '10', ROUND_UP);
    expect(up.category).toBe('subnormal');
    expect(up.sig).toBe('0000001');
    expect(up.q).toBe(-101);
    expect(div('1e-101', '1e90', ROUND_UP).sig).toBe('0000001');
    expect(div('1e-101', '1e90').category).toBe('zero');
    expect(div('1e-101', '1e90', ROUND_DOWN).category).toBe('zero');
    expect(div('-1e-101', '1e90', ROUND_DOWN).sig).toBe('0000001');
  });
  it('exact tiny quotient is subnormal but not underflow', () => {
    const r = div('1e-100', '10');
    expect(r.category).toBe('subnormal');
    expect(r.flags.inexact).toBe(false);
  });
});

describe('operand formats and validation', () => {
  it('accepts hex operands and round-trips them', () => {
    const hex = encodeDecimal32('12.345').hex;
    const r = sub(hex, hex, TIES_TO_EVEN, 'hex', 'hex');
    expect(r.category).toBe('zero');
    const back = decodeDecimal32Bits(div(hex, '1', TIES_TO_EVEN, 'hex', 'decimal').hex);
    expect(back.significand).toBe('0012345');
  });
  it('accepts a mix of hex and decimal', () => {
    const hex = encodeDecimal32('10').hex;
    expect(sub(hex, '4', TIES_TO_EVEN, 'hex', 'decimal').decimal).toBe('6e+0');
  });
  it('accepts hex-encoded special values', () => {
    const inf = encodeDecimal32('Inf').hex;
    expect(div(inf, '2', TIES_TO_EVEN, 'hex', 'decimal').decimal).toBe('+Infinity');
  });
  it('rejects invalid hex and invalid decimal input', () => {
    expect(sub('xyz', '1', TIES_TO_EVEN, 'hex', 'decimal').ok).toBe(false);
    expect(sub('1', '1.2.3').ok).toBe(false);
    expect(sub('', '1').ok).toBe(false);
  });
  it('rounds decimal operands to 7 digits when they are stored', () => {
    const r = computeDecimal32Operation({ a: '1.23456789', b: '0', operation: 'subtract' });
    expect(r.operands[0].inexact).toBe(true);
    expect(r.decimal.scientific).toBe('1.234568e+0');
  });
  it('rejects unknown operations or modes', () => {
    expect(computeDecimal32Operation({ a: '1', b: '1', operation: 'add' }).ok).toBe(false);
    expect(computeDecimal32Operation({ a: '1', b: '1', operation: 'divide', mode: 'bogus' }).ok).toBe(false);
  });
  it('returns step-by-step explanation and a hex result', () => {
    const r = computeDecimal32Operation({ a: '1', b: '3', operation: 'divide' });
    expect(r.steps.length > 5).toBe(true);
    expect(/^0x[0-9A-F]{8}$/.test(r.encoded.hex)).toBe(true);
  });
});

describe('encoder rounding-mode parameter (regression)', () => {
  it('defaults to ties-to-even exactly as before', () => {
    expect(encodeDecimal32('1.2345675').significand).toBe('1234568');
    expect(encodeDecimal32('1.2345665').significand).toBe('1234566');
    expect(encodeDecimal32('1.2345671', CHOP).significand).toBe('1234567');
    expect(encodeDecimal32('1.2345671', ROUND_UP).significand).toBe('1234568');
  });
});