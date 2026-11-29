import { describe, it, expect } from 'vitest';
import { demonstrateRounding, roundBinaryDigits, MAX_PRECISION } from '../roundingDemo.js';
import { ROUNDING_MODES } from '../rounding.js';

const cases = [
  ['1.55', 10, 2, ['1.5', '1.6', '1.5', '1.6']],
  ['-1.55', 10, 2, ['-1.5', '-1.5', '-1.6', '-1.6']],
  ['1.45', 10, 2, ['1.4', '1.5', '1.4', '1.4']],
  ['-1.45', 10, 2, ['-1.4', '-1.4', '-1.5', '-1.4']],
  ['1.4501', 10, 2, ['1.4', '1.5', '1.4', '1.5']],
  ['1.4499', 10, 2, ['1.4', '1.5', '1.4', '1.4']],
  ['9.999', 10, 3, ['9.99', '10.0', '9.99', '10.0']],
  ['-9.999', 10, 3, ['-9.99', '-9.99', '-10.0', '-10.0']],
  ['0.00012235', 10, 4, ['0.0001223', '0.0001224', '0.0001223', '0.0001224']],
  ['12.3400', 10, 4, ['12.34', '12.34', '12.34', '12.34']],
  ['1.25e-4', 10, 2, ['0.00012', '0.00013', '0.00012', '0.00012']],
  ['-0', 10, 2, ['-0', '-0', '-0', '-0']],
  ['0.00', 10, 2, ['0', '0', '0', '0']],
  ['123', 10, 7, ['123', '123', '123', '123']],
  ['999999999999999999999999.5', 10, 24, ['999999999999999999999999', '1000000000000000000000000', '999999999999999999999999', '1000000000000000000000000']],
  ['1.101', 2, 3, ['1.10', '1.11', '1.10', '1.10']],
  ['-1.101', 2, 3, ['-1.10', '-1.10', '-1.11', '-1.10']],
  ['1.011', 2, 3, ['1.01', '1.10', '1.01', '1.10']],
  ['1.1011', 2, 3, ['1.10', '1.11', '1.10', '1.11']],
  ['1.111', 2, 3, ['1.11', '10.0', '1.11', '10.0']],
  ['0.001011', 2, 3, ['0.00101', '0.00110', '0.00101', '0.00110']],
  ['101.100', 2, 4, ['101.1', '101.1', '101.1', '101.1']],
  ['-0b1.011', 2, 3, ['-1.01', '-1.01', '-1.10', '-1.10']],
  ['0b1.01p+2', 2, 2, ['100', '110', '100', '100']],
  ['-0', 2, 1, ['-0', '-0', '-0', '-0']],
  ['1.5e1000000000000', 10, 1, ['1e+1000000000000', '2e+1000000000000', '1e+1000000000000', '2e+1000000000000']],
];

describe('rounding demonstrator', () => {
  for (const [input, radix, precision, expected] of cases) {
    it(`rounds ${input} in base ${radix} to ${precision} significant digits`, () => {
      const result = demonstrateRounding(input, radix, precision);
      expect(result.ok).toBe(true);
      expect(result.results.map(row => row.value)).toEqual(expected);
    });
  }
  it('explains midpoint, sticky digits, parity and carry', () => {
    const tie = demonstrateRounding('1.4500', 10, 2);
    expect(tie.midpoint).toBe(true);
    expect(tie.sticky).toBe(false);
    expect(tie.results[3].incremented).toBe(false);
    const above = demonstrateRounding('1.4501', 10, 2);
    expect(above.midpoint).toBe(false);
    expect(above.sticky).toBe(true);
    expect(above.results[3].incremented).toBe(true);
    expect(demonstrateRounding('1.111', 2, 3).results[3].carry).toBe(true);
  });
  it('marks discarded zeros as exact', () => {
    expect(demonstrateRounding('12.3400', 10, 4).results.every(r => !r.inexact)).toBe(true);
  });
  for (const [input, radix, precision] of [
    ['', 10, 2], ['NaN', 10, 2], ['Infinity', 10, 2], ['1..2', 10, 2],
    ['1e', 10, 2], ['0b102', 2, 2], ['1.2', 2, 2], ['1p', 2, 2],
    ['1', 8, 2], ['1', 10, 0], ['1', 10, -1], ['1', 10, 1.5],
    ['1', 10, MAX_PRECISION + 1], ['1', 10, NaN], ['1'.repeat(4097), 10, 2],
  ]) {
    it(`rejects invalid input or precision (base ${radix}, precision ${precision})`, () => {
      expect(demonstrateRounding(input, radix, precision).ok).toBe(false);
    });
  }
  it('rejects invalid low-level binary arguments', () => {
    expect(() => roundBinaryDigits('102', 2, ROUNDING_MODES.CHOP)).toThrow();
    expect(() => roundBinaryDigits('101', 0, ROUNDING_MODES.CHOP)).toThrow();
    expect(() => roundBinaryDigits('101', 2, 'unknown')).toThrow();
  });
});
