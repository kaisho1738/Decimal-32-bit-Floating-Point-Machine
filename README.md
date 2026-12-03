# Machine 4: Decimal 32-bit Floating-Point Machine

**Process:** IEEE 754 decimal single-precision (`decimal32`, DPD encoding) operations.

## Project Specifications

### 1. Convert Decimal to Decimal-Based Single-Precision
- **Input:** A decimal number (including scientific notation and special values).
- **Output:** The IEEE 754 decimal single-precision representation (including special cases) in:
  1. Binary with proper spacing (`Sign | Combination | Exponent Continuation | DPD 1 | DPD 2`)
  2. Hexadecimal

### 2. Demonstrate Rounding Methods
- **Input:**
  - A number in either decimal (base 10) or binary (base 2) format.
  - The target number of significant digits/bits to be rounded.
- **Output:** The rounded results using all four methods:
  - Chopping (truncation toward zero)
  - Round-up (toward $+\infty$)
  - Round-down (toward $-\infty$)
  - Round-to-nearest, ties-to-even

### 3. Perform Arithmetic Operations Using Rounding Method
- **Input:**
  - Operands in either decimal or IEEE 754 `decimal32` hexadecimal format.
  - The type of operation: **Subtraction** ($A - B$) or **Division** ($A \div B$).
  - Rounding method selection.
- **Output:** The step-by-step solution and final result (including special cases) in:
  1. Decimal
  2. Binary with proper spacing
  3. Hexadecimal

---

## Additional Features

- **32-Bit Register & Encoding Breakdown:** Interactive bit-field breakdown showing `Sign` (`b31`), `Comb` (`b30–26`), `Exp Cont` (`b25–20`), `DPD 1` (`b19–10`), and `DPD 2` (`b9–0`), along with the 7-digit significand, unbiased/biased exponent ($q$ and $E$), and Densely Packed Decimal (DPD) declet mappings.
- **IEEE 754 Status Flags & Category Badges:** Automatically flags `Invalid operation`, `Division by zero`, `Overflow`, `Underflow`, and `Inexact (Rounded)`, and labels value categories (`Finite`, `Subnormal`, `Zero`, `Infinity`, `qNaN`, `sNaN`).
- **Configurable Rounding in Arithmetic:** Choose any of the four IEEE 754 rounding modes when computing subtraction or division.
- **Preset Test Vectors:** Built-in quick presets across the Converter, Rounding Methods, and Arithmetic tabs for normal values, carries, ties, subnormals, overflows, underflows, hex operands, and special cases.
- **One-Click Copy:** Copy buttons for Decimal, Hexadecimal, and spaced 32-bit Binary outputs.
- **Unit Test Suite:** Automated tests with Vitest covering `decimal32` encoding, rounding demonstrations, and arithmetic operations.

---

## Running Locally

### Prerequisites
- [Node.js](https://nodejs.org/) (with `npm`)

### Setup & Run
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
   Open the local URL printed by Vite in your browser (typically `http://localhost:5173`).

### Other Scripts
- **Run unit tests:**
  ```bash
  npm test
  ```
- **Build for production:**
  ```bash
  npm run build
  ```
- **Preview production build:**
  ```bash
  npm run preview
  ```

---

## Contributors

- alliyah cristine dadula
- clarise sofia perez
- gavin rafielo garcia
- kim francis herrera
- thaeron sean conducto
