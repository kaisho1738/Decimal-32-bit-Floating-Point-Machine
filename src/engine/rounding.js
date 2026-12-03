/**
 * Exact decimal digit-string rounding helpers.
 * Supports the four rounding modes used by the demonstrator and arithmetic.
 */

export const ROUNDING_MODES = {
  TIES_TO_EVEN: 'ties-to-even',
  CHOP: 'chop',
  ROUND_UP: 'round-up',
  ROUND_DOWN: 'round-down',
};

/**
 * Adds 1 to an unsigned decimal digit string, returning the incremented string
 * and whether a carry overflowed past the most significant digit (e.g. "999" -> "1000").
 * @param {string} digitStr
 * @returns {{ digits: string, carry: boolean }}
 */
export function incrementDigitString(digitStr) {
  const arr = digitStr.split('').map((ch) => Number(ch));
  for (let i = arr.length - 1; i >= 0; i -= 1) {
    if (arr[i] < 9) {
      arr[i] += 1;
      return { digits: arr.join(''), carry: false };
    }
    arr[i] = 0;
  }
  return { digits: `1${arr.join('')}`, carry: true };
}

/**
 * Determines whether to increment magnitude given the discarded tail digits.
 */
function shouldIncrement(keptDigits, discardedDigits, mode, isNegative, trailingNonzero) {
  switch (mode) {
    case ROUNDING_MODES.CHOP:
      return false;
    case ROUNDING_MODES.ROUND_UP:
      return !isNegative;
    case ROUNDING_MODES.ROUND_DOWN:
      return isNegative;
    case ROUNDING_MODES.TIES_TO_EVEN: {
      const guard = Number(discardedDigits[0]);
      if (guard > 5) return true;
      if (guard < 5) return false;
      const stickyNonZero = trailingNonzero || /[1-9]/.test(discardedDigits.slice(1));
      if (stickyNonZero) return true;
      const lastKept = Number(keptDigits[keptDigits.length - 1] ?? 0);
      return lastKept % 2 === 1;
    }
    default:
      throw new Error(`Unsupported rounding mode: ${mode}`);
  }
}

/**
 * Rounds an unsigned integer digit string to `targetLength` digits.
 * If `digits.length <= targetLength`, returns the input unchanged.
 *
 * @param {string} digits - Non-empty string of decimal digits '0'-'9'
 * @param {number} targetLength - Target digit count (>= 1)
 * @param {string} [mode=ROUNDING_MODES.TIES_TO_EVEN]
 * @param {boolean} [isNegative=false]
 * @param {boolean} [trailingNonzero=false] - Nonzero tail after the supplied discarded digits
 * @returns {{ digits: string, carry: boolean, inexact: boolean }}
 */
export function roundDecimalDigits(
  digits,
  targetLength,
  mode = ROUNDING_MODES.TIES_TO_EVEN,
  isNegative = false,
  trailingNonzero = false
) {
  if (!Number.isInteger(targetLength) || targetLength < 1) {
    throw new RangeError(`targetLength must be a positive integer, got ${targetLength}`);
  }
  if (digits.length <= targetLength) {
    return { digits, carry: false, inexact: false };
  }

  const kept = digits.slice(0, targetLength);
  const discarded = digits.slice(targetLength);
  const inexact = trailingNonzero || /[1-9]/.test(discarded);

  if (!inexact || !shouldIncrement(kept, discarded, mode, isNegative, trailingNonzero)) {
    return { digits: kept, carry: false, inexact };
  }

  const { digits: incremented, carry } = incrementDigitString(kept);
  return {
    digits: carry ? incremented.slice(0, targetLength) : incremented,
    carry,
    inexact,
  };
}
