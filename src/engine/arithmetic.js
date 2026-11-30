import {
  DECIMAL32_PRECISION,
  DECIMAL32_Q_MIN,
  decodeDecimal32Bits,
  encodeDecimal32,
  roundAndEncodeDecimal32,
} from './decimal32.js';
import { ROUNDING_MODES } from './rounding.js';

function decimalText({ sign, significand, exponent, kind }) {
  const prefix = sign ? '-' : '';
  if (kind === 'infinity') return sign ? '-Infinity' : '+Infinity';
  if (kind === 'qnan') return `${prefix}qNaN`;
  if (kind === 'snan') return `${prefix}sNaN`;

  const digits = significand.replace(/^0+/, '') || '0';
  if (digits === '0') return `${prefix}0`;

  const point = digits.length + exponent;
  if (point > 12 || point < -5) {
    const fraction = digits.length > 1 ? `.${digits.slice(1)}` : '';
    const order = point - 1;
    return `${prefix}${digits[0]}${fraction}e${order >= 0 ? '+' : ''}${order}`;
  }
  if (point <= 0) return `${prefix}0.${'0'.repeat(-point)}${digits}`;
  if (point >= digits.length) return prefix + digits.padEnd(point, '0');
  return `${prefix}${digits.slice(0, point)}.${digits.slice(point)}`;
}

function readOperand(operand) {
  if (operand?.format === 'decimal') {
    const encoded = encodeDecimal32(operand.text);
    if (!encoded.ok) return encoded;

    const value = decodeDecimal32Bits(encoded.hex);
    const rounded = encoded.flags.inexact ? ' (rounded during conversion, ties-to-even)' : '';
    return { value, detail: `${decimalText(value)} → ${encoded.hex}${rounded}` };
  }

  if (operand?.format === 'hex') {
    const hex = typeof operand.text === 'string' ? operand.text.trim().replace(/^0x/i, '') : '';
    if (!/^[0-9a-f]{8}$/i.test(hex)) {
      return { error: 'Enter eight hexadecimal digits, optionally prefixed by 0x.' };
    }
    const value = decodeDecimal32Bits(`0x${hex}`);
    return { value, detail: `0x${hex.toUpperCase()} → ${decimalText(value)} (DPD)` };
  }

  return { error: 'Choose Decimal or IEEE Hex.' };
}

function specialResult(value, sign, detail, flags = {}) {
  const result = encodeDecimal32(`${sign ? '-' : ''}${value}`);
  Object.assign(result.flags, flags);
  return { result, steps: [{ title: 'Special case', detail }] };
}

function roundResult(parts, mode) {
  const { result, rounding } = roundAndEncodeDecimal32(parts, mode);
  const steps = [];
  if (rounding?.inexact) {
    const { retained, firstDiscarded, sticky, incremented, carry, quantum } = rounding;
    let detail = `At exponent ${quantum}, retain ${retained}. First discarded digit: ${firstDiscarded}. Later nonzero digits: ${sticky ? 'yes' : 'no'}. `;
    detail += incremented ? 'Increase the retained magnitude by one.' : 'Keep the retained magnitude.';
    if (carry) detail += ' The carry raises the exponent by one.';
    steps.push({ title: 'Round to decimal32', detail });
  } else {
    steps.push({ title: 'Round to decimal32', detail: 'No nonzero digits are discarded.' });
  }

  if (result.flags.overflow) {
    const detail = result.category === 'infinity'
      ? 'The exponent exceeds the decimal32 range. This mode returns signed infinity.'
      : 'The exponent exceeds the decimal32 range. This mode returns the largest finite magnitude.';
    steps.push({ title: 'Overflow', detail });
  }
  if (result.flags.underflow) {
    const detail = result.category === 'zero'
      ? 'The result rounds to signed zero.'
      : 'The result rounds to a subnormal number.';
    steps.push({ title: 'Underflow', detail });
  }
  return { result, steps };
}

function subtract(left, right, mode) {
  if (left.kind === 'infinity' && right.kind === 'infinity' && left.sign === right.sign) {
    return specialResult('qNaN', 0, 'Subtracting infinities of the same sign is invalid.', {
      invalidOperation: true,
    });
  }
  if (left.kind === 'infinity' || right.kind === 'infinity') {
    const sign = left.kind === 'infinity' ? left.sign : 1 - right.sign;
    return specialResult('Infinity', sign, 'The subtraction yields infinity with the indicated sign.');
  }

  const exponent = Math.min(left.exponent, right.exponent);
  const leftMagnitude = BigInt(left.significand) * 10n ** BigInt(left.exponent - exponent);
  const rightMagnitude = BigInt(right.significand) * 10n ** BigInt(right.exponent - exponent);
  const leftCoefficient = left.sign ? -leftMagnitude : leftMagnitude;
  const rightCoefficient = right.sign ? -rightMagnitude : rightMagnitude;
  const difference = leftCoefficient - rightCoefficient;

  let negative = difference < 0n;
  if (difference === 0n) {
    negative = left.sign === right.sign ? mode === ROUNDING_MODES.ROUND_DOWN : left.sign === 1;
  }

  const rounded = roundResult({
    sign: Number(negative),
    digits: (difference < 0n ? -difference : difference).toString(),
    quantum: BigInt(exponent),
  }, mode);
  return {
    result: rounded.result,
    steps: [
      {
        title: 'Align exponents',
        detail: `Use exponent ${exponent}. The aligned coefficients are ${leftCoefficient} and ${rightCoefficient}.`,
      },
      {
        title: 'Subtract coefficients',
        detail: `${leftCoefficient} − (${rightCoefficient}) = ${negative && difference === 0n ? '-0' : difference}.`,
      },
      ...rounded.steps,
    ],
  };
}

function coefficientOrder(numerator, denominator) {
  const estimate = numerator.toString().length - denominator.toString().length;
  const meetsEstimate = estimate >= 0
    ? numerator >= denominator * 10n ** BigInt(estimate)
    : numerator * 10n ** BigInt(-estimate) >= denominator;
  return meetsEstimate ? estimate : estimate - 1;
}

function divide(left, right, mode) {
  const sign = left.sign ^ right.sign;
  const leftInfinite = left.kind === 'infinity';
  const rightInfinite = right.kind === 'infinity';

  if (leftInfinite && rightInfinite) {
    return specialResult('qNaN', 0, 'Infinity divided by infinity is invalid.', { invalidOperation: true });
  }
  if (leftInfinite) {
    return specialResult('Infinity', sign, 'An infinite dividend yields signed infinity.');
  }
  if (rightInfinite) {
    return specialResult(`0e${DECIMAL32_Q_MIN}`, sign, 'A finite dividend divided by infinity yields signed zero.');
  }

  const numerator = BigInt(left.significand);
  const denominator = BigInt(right.significand);
  if (denominator === 0n) {
    if (numerator === 0n) {
      return specialResult('qNaN', 0, 'Zero divided by zero is invalid.', { invalidOperation: true });
    }
    return specialResult('Infinity', sign, 'A nonzero finite value divided by zero yields signed infinity.', {
      divisionByZero: true,
    });
  }

  const preferredQuantum = left.exponent - right.exponent;
  if (numerator === 0n) {
    return specialResult(`0e${preferredQuantum}`, sign, 'A zero dividend yields signed zero.');
  }

  // Compute one digit beyond the final precision. The remainder determines
  // whether the expansion beyond that digit contains any nonzero digits.
  const order = preferredQuantum + coefficientOrder(numerator, denominator);
  const resultQuantum = Math.max(DECIMAL32_Q_MIN, order - (DECIMAL32_PRECISION - 1));
  const guardQuantum = resultQuantum - 1;
  const shift = preferredQuantum - guardQuantum;
  const scaledNumerator = numerator * 10n ** BigInt(Math.max(0, shift));
  const scaledDenominator = denominator * 10n ** BigInt(Math.max(0, -shift));
  const quotient = scaledNumerator / scaledDenominator;
  const remainder = scaledNumerator % scaledDenominator;

  let digits = quotient.toString();
  let quantum = guardQuantum;
  if (remainder === 0n) {
    // Preserve the preferred exponent when the exact coefficient permits it.
    while (quantum < preferredQuantum && digits.endsWith('0')) {
      digits = digits.slice(0, -1);
      quantum += 1;
    }
  }

  const rounded = roundResult({
    sign, digits, quantum: BigInt(quantum), trailingNonzero: remainder !== 0n,
  }, mode);
  return {
    result: rounded.result,
    steps: [
      {
        title: 'Scale for division',
        detail: `Subtract the operand exponents: ${left.exponent} − (${right.exponent}) = ${preferredQuantum}. Scale the coefficients to include the rounding digit at exponent ${guardQuantum}.`,
      },
      {
        title: 'Divide coefficients',
        detail: `${scaledNumerator} ÷ ${scaledDenominator} gives ${quotient} with remainder ${remainder}. The result sign is ${sign ? 'negative' : 'positive'}.`,
      },
      ...rounded.steps,
    ],
  };
}

const OPERATIONS = new Map([
  ['subtract', subtract],
  ['divide', divide],
]);

/**
 * Calculates with decimal32 operands and returns the encoded result and
 * worked steps. Typed decimal operands use the converter's ties-to-even mode.
 */
export function calculateDecimal32({
  left,
  right,
  operation,
  roundingMode = ROUNDING_MODES.TIES_TO_EVEN,
} = {}) {
  const calculate = OPERATIONS.get(operation);
  if (!calculate) {
    return { ok: false, error: 'Choose a supported operation.' };
  }
  if (!Object.values(ROUNDING_MODES).includes(roundingMode)) {
    return { ok: false, error: 'Choose a supported rounding mode.' };
  }

  const leftOperand = readOperand(left);
  if (leftOperand.error) return { ok: false, field: 'left', error: leftOperand.error };
  const rightOperand = readOperand(right);
  if (rightOperand.error) return { ok: false, field: 'right', error: rightOperand.error };

  const operands = [leftOperand.value, rightOperand.value];
  const signaling = operands.find((value) => value.kind === 'snan');
  const nan = signaling || operands.find((value) => value.kind === 'qnan');
  const { result, steps } = nan
    ? specialResult(
      'qNaN',
      nan.sign,
      signaling ? 'A signaling NaN becomes a quiet NaN and signals invalid operation.' : 'A quiet NaN propagates.',
      { invalidOperation: Boolean(signaling) }
    )
    : calculate(...operands, roundingMode);

  return {
    ok: true,
    result,
    decimal: decimalText({ ...result, kind: result.category }),
    steps: [
      { title: 'Left operand', detail: leftOperand.detail },
      { title: 'Right operand', detail: rightOperand.detail },
      ...steps,
    ],
  };
}
