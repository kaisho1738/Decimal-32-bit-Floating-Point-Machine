/**
 * Densely Packed Decimal (DPD) encoding and decoding per IEEE 754-2008 Section 3.5.2.
 * Compresses 3 decimal digits (12-bit BCD) into a 10-bit declet.
 */

function toBcd4(digit) {
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) {
    throw new RangeError(`Invalid decimal digit for DPD: ${digit}`);
  }
  return digit.toString(2).padStart(4, '0');
}

/**
 * Encodes 3 decimal digits (each 0-9) into a 10-bit DPD binary string.
 * @param {number} d1 - Most significant digit of the declet (0-9)
 * @param {number} d2 - Middle digit of the declet (0-9)
 * @param {number} d3 - Least significant digit of the declet (0-9)
 * @returns {string} 10-bit binary string
 */
export function encodeDPDDeclet(d1, d2, d3) {
  const [a, b, c, d] = toBcd4(d1);
  const [e, f, g, h] = toBcd4(d2);
  const [i, j, k, m] = toBcd4(d3);

  const key = `${a}${e}${i}`;
  switch (key) {
    case '000':
      return `${b}${c}${d}${f}${g}${h}0${j}${k}${m}`;
    case '001':
      return `${b}${c}${d}${f}${g}${h}100${m}`;
    case '010':
      return `${b}${c}${d}${j}${k}${h}101${m}`;
    case '100':
      return `${j}${k}${d}${f}${g}${h}110${m}`;
    case '110':
      return `${j}${k}${d}00${h}111${m}`;
    case '101':
      return `${f}${g}${d}01${h}111${m}`;
    case '011':
      return `${b}${c}${d}10${h}111${m}`;
    case '111':
      return `00${d}11${h}111${m}`;
    default:
      throw new Error(`Unexpected BCD major bits: ${key}`);
  }
}

/**
 * Decodes a 10-bit DPD binary string back into 3 decimal digits.
 * @param {string} bits10 - 10-character '0'/'1' string
 * @returns {[number, number, number]}
 */
export function decodeDPDDeclet(bits10) {
  if (typeof bits10 !== 'string' || !/^[01]{10}$/.test(bits10)) {
    throw new RangeError(`Expected 10-bit binary string, got "${bits10}"`);
  }

  const [p, q, r, s, t, u, v, w, x, y] = bits10;

  let b1;
  let b2;
  let b3;

  if (v === '0') {
    b1 = `0${p}${q}${r}`;
    b2 = `0${s}${t}${u}`;
    b3 = `0${w}${x}${y}`;
  } else {
    const wx = `${w}${x}`;
    if (wx === '00') {
      b1 = `0${p}${q}${r}`;
      b2 = `0${s}${t}${u}`;
      b3 = `100${y}`;
    } else if (wx === '01') {
      b1 = `0${p}${q}${r}`;
      b2 = `100${u}`;
      b3 = `0${s}${t}${y}`;
    } else if (wx === '10') {
      b1 = `100${r}`;
      b2 = `0${s}${t}${u}`;
      b3 = `0${p}${q}${y}`;
    } else {
      const st = `${s}${t}`;
      if (st === '00') {
        b1 = `100${r}`;
        b2 = `100${u}`;
        b3 = `0${p}${q}${y}`;
      } else if (st === '01') {
        b1 = `100${r}`;
        b2 = `0${p}${q}${u}`;
        b3 = `100${y}`;
      } else if (st === '10') {
        b1 = `0${p}${q}${r}`;
        b2 = `100${u}`;
        b3 = `100${y}`;
      } else {
        b1 = `100${r}`;
        b2 = `100${u}`;
        b3 = `100${y}`;
      }
    }
  }

  return [parseInt(b1, 2), parseInt(b2, 2), parseInt(b3, 2)];
}
