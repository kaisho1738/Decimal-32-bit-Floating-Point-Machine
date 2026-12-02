import { describe, expect, it } from 'vitest';
import { calculateDecimal32 } from '../arithmetic.js';
import { decodeDecimal32Bits, encodeDecimal32 } from '../decimal32.js';
import { ROUNDING_MODES } from '../rounding.js';

const decimal = (text) => ({ text, format: 'decimal' });
const hex = (text) => ({ text, format: 'hex' });

function subtract(left, right, roundingMode) {
  return calculateDecimal32({ left, right, operation: 'subtract', roundingMode });
}

function divide(left, right, roundingMode) {
  return calculateDecimal32({ left, right, operation: 'divide', roundingMode });
}

describe('decimal32 subtraction', () => {
  it('aligns mixed-format operands and generates all three result formats', () => {
    const result = subtract(decimal('12.5'), hex('0X' + encodeDecimal32('3.75').hexRaw));
    expect(result).toMatchObject({ ok: true, decimal: '8.75' });
    expect(result.result.hex).toBe(encodeDecimal32('8.75').hex);
    expect(decodeDecimal32Bits(result.result.binarySpaced)).toEqual(decodeDecimal32Bits(result.result.hex));
    expect(result.steps.map(({ title }) => title)).toEqual([
      'Left operand', 'Right operand', 'Align exponents', 'Subtract coefficients', 'Round to decimal32',
    ]);
    expect(subtract(hex('00000000'), decimal('0')).decimal).toBe('0');
  });

  it('uses ties-to-even for decimal operand conversion regardless of the result mode', () => {
    const result = subtract(decimal('1.0000005'), decimal('1'), ROUNDING_MODES.ROUND_UP);
    expect(result).toMatchObject({ ok: true, decimal: '0', result: { flags: { inexact: false } } });
    expect(result.steps[0].detail).toContain('rounded during conversion, ties-to-even');
  });

  it('returns input errors for the affected field', () => {
    expect(subtract(hex('0xGG000000'), decimal('1'))).toMatchObject({ ok: false, field: 'left' });
    expect(subtract(decimal('1'), decimal('z'))).toMatchObject({ ok: false, field: 'right' });
    expect(subtract(decimal('1'), hex('0000 0000'))).toMatchObject({ ok: false, field: 'right' });
  });

  it.each([
    [ROUNDING_MODES.TIES_TO_EVEN, '1.000000', '-1.000000'],
    [ROUNDING_MODES.CHOP, '1.000000', '-1.000000'],
    [ROUNDING_MODES.ROUND_UP, '1.000001', '-1.000000'],
    [ROUNDING_MODES.ROUND_DOWN, '1.000000', '-1.000001'],
  ])('uses %s for a positive and negative midpoint', (mode, positive, negative) => {
    expect(subtract(decimal('1'), decimal('-5e-7'), mode)).toMatchObject({
      decimal: positive, result: { flags: { inexact: true } },
    });
    expect(subtract(decimal('-1'), decimal('5e-7'), mode).decimal).toBe(negative);
  });

  it('preserves negative zero and uses round-down for exact cancellation', () => {
    expect(subtract(decimal('-0'), decimal('0')).result.sign).toBe(1);
    expect(subtract(decimal('0'), decimal('-0'), ROUNDING_MODES.ROUND_DOWN).result.sign).toBe(0);
    expect(subtract(decimal('1'), decimal('1')).decimal).toBe('0');
    expect(subtract(decimal('1'), decimal('1'), ROUNDING_MODES.ROUND_DOWN).decimal).toBe('-0');
    expect(subtract(decimal('2e-101'), decimal('1e-101')).result.flags).toMatchObject({
      subnormal: true, underflow: false, inexact: false,
    });
  });

  it('handles a carry and chooses the overflow result for the sign and mode', () => {
    expect(subtract(decimal('9999999'), decimal('-0.5'))).toMatchObject({
      decimal: '10000000', result: { exponent: 1 },
    });
    const max = decimal('9.999999e96');
    const min = decimal('-9.999999e96');
    expect(subtract(max, min)).toMatchObject({
      decimal: '+Infinity', result: { flags: { overflow: true, inexact: true } },
    });
    expect(subtract(max, min, ROUNDING_MODES.ROUND_DOWN)).toMatchObject({
      decimal: '9.999999e+96', result: { flags: { overflow: true } },
    });
    expect(subtract(min, max, ROUNDING_MODES.ROUND_UP).decimal).toBe('-9.999999e+96');
    expect(subtract(min, max, ROUNDING_MODES.ROUND_DOWN).decimal).toBe('-Infinity');
  });

  it('handles infinities and quiets signaling NaNs', () => {
    expect(subtract(decimal('4'), decimal('Inf')).decimal).toBe('-Infinity');
    expect(subtract(decimal('Inf'), decimal('5')).decimal).toBe('+Infinity');
    expect(subtract(decimal('Inf'), decimal('-Inf')).decimal).toBe('+Infinity');
    expect(subtract(decimal('-Inf'), decimal('Inf')).decimal).toBe('-Infinity');
    expect(subtract(decimal('Inf'), decimal('Inf'))).toMatchObject({
      decimal: 'qNaN', result: { hex: '0x7C000000', flags: { invalidOperation: true } },
    });
    expect(subtract(decimal('qNaN'), hex('FE000000'))).toMatchObject({
      decimal: '-qNaN', result: { hex: '0xFC000000', flags: { invalidOperation: true } },
    });
    expect(subtract(decimal('qNaN'), decimal('1')).decimal).toBe('qNaN');
  });

  it('rounds 1 - 1e-8 (with carry) and resolves odd/even ties across all four modes', () => {
    expect(subtract(decimal('1'), decimal('1e-8'), ROUNDING_MODES.TIES_TO_EVEN)).toMatchObject({
      decimal: '1.000000', result: { flags: { inexact: true } },
    });
    expect(subtract(decimal('1'), decimal('1e-8'), ROUNDING_MODES.ROUND_UP).decimal).toBe('1.000000');
    expect(subtract(decimal('1'), decimal('1e-8'), ROUNDING_MODES.CHOP).decimal).toBe('0.9999999');
    expect(subtract(decimal('1'), decimal('1e-8'), ROUNDING_MODES.ROUND_DOWN).decimal).toBe('0.9999999');

    // Exact positive tie: 1234566.5 (even) vs 1234567.5 (odd)
    expect(subtract(decimal('1234567'), decimal('0.5'), ROUNDING_MODES.TIES_TO_EVEN).result.significand).toBe('1234566');
    expect(subtract(decimal('1234568'), decimal('0.5'), ROUNDING_MODES.TIES_TO_EVEN).result.significand).toBe('1234568');
    expect(subtract(decimal('1234567'), decimal('0.5'), ROUNDING_MODES.ROUND_UP).result.significand).toBe('1234567');
    expect(subtract(decimal('1234567'), decimal('0.5'), ROUNDING_MODES.ROUND_DOWN).result.significand).toBe('1234566');

    // Exact negative tie: -1234566.5
    expect(subtract(decimal('0.5'), decimal('1234567'), ROUNDING_MODES.TIES_TO_EVEN).result.significand).toBe('1234566');
    expect(subtract(decimal('0.5'), decimal('1234567'), ROUNDING_MODES.ROUND_UP).result.significand).toBe('1234566');
    expect(subtract(decimal('0.5'), decimal('1234567'), ROUNDING_MODES.ROUND_DOWN).result.significand).toBe('1234567');
  });
});

describe('decimal32 division', () => {
  it('keeps the preferred exponent for exact quotients when possible', () => {
    const right = hex(encodeDecimal32('2').hexRaw);
    expect(divide(decimal('1.00'), right)).toMatchObject({
      decimal: '0.50', result: { exponent: -2, hex: encodeDecimal32('0.50').hex },
    });
    expect(divide(decimal('1'), right)).toMatchObject({
      decimal: '0.5', result: { exponent: -1, flags: { inexact: false } },
    });
    // The converter encodes 1e96 with quantum 90, so the preferred quotient quantum is 90 - 6.
    expect(divide(decimal('1e96'), decimal('1e6')).result.exponent).toBe(84);
    expect(divide(decimal('1e90'), decimal('1e-1')).result).toMatchObject({
      exponent: 90, significand: '0000010', hex: encodeDecimal32('1e91').hex,
    });
  });

  it('uses the remainder to distinguish above-midpoint results from ties', () => {
    const result = divide(decimal('5'), decimal('11'));
    expect(result).toMatchObject({
      decimal: '0.4545455', result: { hex: encodeDecimal32('0.4545455').hex, flags: { inexact: true } },
    });
    expect(result.steps.map(({ title }) => title)).toEqual([
      'Left operand', 'Right operand', 'Scale for division', 'Divide coefficients', 'Round to decimal32',
    ]);
    expect(result.steps[3].detail).toContain('with remainder 5');
    expect(result.steps[4].detail).toContain('Later nonzero digits: yes');
    expect(divide(decimal('1'), decimal('3')).decimal).toBe('0.3333333');
  });

  it.each([
    [ROUNDING_MODES.TIES_TO_EVEN, '0.6666667', '-0.6666667'],
    [ROUNDING_MODES.CHOP, '0.6666666', '-0.6666666'],
    [ROUNDING_MODES.ROUND_UP, '0.6666667', '-0.6666666'],
    [ROUNDING_MODES.ROUND_DOWN, '0.6666666', '-0.6666667'],
  ])('uses %s for a repeating quotient of either sign', (mode, positive, negative) => {
    expect(divide(decimal('2'), decimal('3'), mode).decimal).toBe(positive);
    expect(divide(decimal('2'), decimal('-3'), mode).decimal).toBe(negative);
  });

  it('rounds directly at the subnormal exponent, even when all retained digits are zero', () => {
    expect(divide(decimal('2e-101'), decimal('2'))).toMatchObject({
      decimal: '1e-101', result: { hex: '0x00000001', flags: { inexact: false, subnormal: true, underflow: false } },
    });
    expect(divide(decimal('1e-101'), decimal('2'))).toMatchObject({
      decimal: '0', result: { hex: '0x00000000', flags: { inexact: true, underflow: true } },
    });
    expect(divide(decimal('-1e-101'), decimal('2'), ROUNDING_MODES.ROUND_DOWN)).toMatchObject({
      decimal: '-1e-101', result: { hex: '0x80000001', flags: { inexact: true, subnormal: true, underflow: true } },
    });
    expect(divide(decimal('1e-101'), decimal('1e96'), ROUNDING_MODES.ROUND_UP).result.hex).toBe('0x00000001');
    expect(divide(decimal('9999995e-101'), decimal('10'))).toMatchObject({
      decimal: '1.000000e-95', result: {
        exponent: -101, significand: '1000000', flags: { inexact: true, subnormal: false, underflow: false },
      },
    });
  });

  it('applies the selected rounding mode on overflow', () => {
    expect(divide(decimal('9.999999e96'), decimal('0.1'))).toMatchObject({
      decimal: '+Infinity', result: { flags: { overflow: true, inexact: true } },
    });
    expect(divide(decimal('9.999999e96'), decimal('0.1'), ROUNDING_MODES.CHOP)).toMatchObject({
      decimal: '9.999999e+96', result: { hex: '0x77F3FCFF', flags: { overflow: true, inexact: true } },
    });
  });

  it('handles division by zero, signed zeros, infinities, and NaNs', () => {
    expect(divide(decimal('1'), decimal('-0'))).toMatchObject({
      decimal: '-Infinity', result: { hex: '0xF8000000', flags: { divisionByZero: true } },
    });
    expect(divide(decimal('0'), decimal('0'))).toMatchObject({
      decimal: 'qNaN', result: { flags: { invalidOperation: true } },
    });
    expect(divide(decimal('Inf'), decimal('-Inf'))).toMatchObject({
      decimal: 'qNaN', result: { flags: { invalidOperation: true } },
    });
    expect(divide(decimal('-Inf'), decimal('0')).result.flags.divisionByZero).toBeUndefined();
    expect(divide(decimal('4'), decimal('-Inf')).result.hex).toBe('0x80000000');
    expect(divide(decimal('5'), decimal('1e300')).result.category).toBe('zero');
    expect(divide(decimal('0.00'), decimal('-2')).result.hex).toBe(encodeDecimal32('-0.00').hex);
    expect(divide(hex('7E000000'), decimal('2')).result.flags.invalidOperation).toBe(true);
  });

  it('flags long exact terminating quotients with >7 digits as inexact and validates options', () => {
    // 1 / 8388608 = 1.1920928955078125e-7 (17 exact digits -> rounds to 1.192093e-7)
    expect(divide(decimal('1'), decimal('8388608'))).toMatchObject({
      ok: true,
      result: { significand: '1192093', flags: { inexact: true } },
    });
    expect(calculateDecimal32({ left: decimal('1'), right: decimal('1'), operation: 'add' }).ok).toBe(false);
    expect(calculateDecimal32({ left: decimal('1'), right: decimal('1'), operation: 'divide', roundingMode: 'bogus' }).ok).toBe(false);
  });
});
