import { describe, expect, it } from 'vitest';
import { calculateDecimal32 } from '../arithmetic.js';
import { decodeDecimal32Bits, encodeDecimal32 } from '../decimal32.js';
import { ROUNDING_MODES } from '../rounding.js';

const decimal = (text) => ({ text, format: 'decimal' });
const hex = (text) => ({ text, format: 'hex' });

function subtract(left, right, roundingMode) {
  return calculateDecimal32({ left, right, operation: 'subtract', roundingMode });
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
    expect(subtract(decimal('-Inf'), decimal('Inf')).decimal).toBe('-Infinity');
    expect(subtract(decimal('Inf'), decimal('Inf'))).toMatchObject({
      decimal: 'qNaN', result: { hex: '0x7C000000', flags: { invalidOperation: true } },
    });
    expect(subtract(decimal('qNaN'), hex('FE000000'))).toMatchObject({
      decimal: '-qNaN', result: { hex: '0xFC000000', flags: { invalidOperation: true } },
    });
    expect(subtract(decimal('qNaN'), decimal('1')).decimal).toBe('qNaN');
  });
});
