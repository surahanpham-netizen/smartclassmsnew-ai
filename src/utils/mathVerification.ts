export interface Rational {
  num: bigint;
  den: bigint; // Always strictly > 0n
}

export function bigAbs(n: bigint): bigint {
  return n < 0n ? -n : n;
}

/**
 * Euclidean algorithm for Greatest Common Divisor (non-negative BigInt).
 */
export function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = bigAbs(a);
  let y = bigAbs(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

/**
 * Creates a normalized, reduced Rational with strictly positive denominator.
 * Throws a Vietnamese error if denominator is 0.
 */
export function createRational(num: bigint | number, den: bigint | number = 1n): Rational {
  let n = typeof num === 'bigint' ? num : BigInt(Math.trunc(num));
  let d = typeof den === 'bigint' ? den : BigInt(Math.trunc(den));
  if (d === 0n) {
    throw new Error('Mẫu số không được bằng 0.');
  }
  if (n === 0n) {
    return { num: 0n, den: 1n };
  }
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcdBigInt(n, d);
  return { num: n / g, den: d / g };
}

export function addR(a: Rational, b: Rational): Rational {
  return createRational(a.num * b.den + b.num * a.den, a.den * b.den);
}

export function subR(a: Rational, b: Rational): Rational {
  return createRational(a.num * b.den - b.num * a.den, a.den * b.den);
}

export function mulR(a: Rational, b: Rational): Rational {
  return createRational(a.num * b.num, a.den * b.den);
}

export function divR(a: Rational, b: Rational): Rational {
  if (b.num === 0n) {
    throw new Error('Không thể chia cho 0.');
  }
  return createRational(a.num * b.den, a.den * b.num);
}

export function powR(a: Rational, exp: number): Rational {
  if (!Number.isInteger(exp) || Math.abs(exp) > 20) {
    throw new Error('Số mũ không được hỗ trợ để tính toán chính xác.');
  }
  if (exp === 0) return { num: 1n, den: 1n };
  const absExp = BigInt(Math.abs(exp));
  if (exp > 0) {
    return createRational(a.num ** absExp, a.den ** absExp);
  }
  if (a.num === 0n) {
    throw new Error('Không thể lũy thừa âm của 0.');
  }
  return createRational(a.den ** absExp, a.num ** absExp);
}

export function areRationalsEqual(a: Rational, b: Rational): boolean {
  return a.num === b.num && a.den === b.den;
}

export function formatRationalLatex(r: Rational): string {
  if (r.den === 1n) return r.num.toString();
  if (r.num < 0n) return `-\\frac{${(-r.num).toString()}}{${r.den.toString()}}`;
  return `\\frac{${r.num.toString()}}{${r.den.toString()}}`;
}

export function formatRationalPlain(r: Rational): string {
  if (r.den === 1n) return r.num.toString();
  return `${r.num.toString()}/${r.den.toString()}`;
}

/**
 * Normalizes escaped LaTeX commands (e.g. \\frac -> \frac) and common Unicode math symbols.
 * Preserves semantic meaning without corrupting Vietnamese prose.
 */
export function normalizeLatexSource(raw: string): string {
  if (!raw) return '';
  let s = raw;

  // Unescape double-escaped LaTeX delimiters and commands produced by double-JSON serialization
  s = s.replace(/\\\\(?=[()\[\]{}a-zA-Z])/g, '\\');

  // Normalize non-breaking spaces and unicode minus
  s = s.replace(/\u00a0/g, ' ').replace(/−/g, '-');

  return s;
}

/**
 * Normalizes an expression string inside math mode for KaTeX rendering.
 */
export function normalizeMathExpression(raw: string): string {
  let s = normalizeLatexSource(raw).trim();
  // Convert unicode operators to standard LaTeX commands inside math mode
  s = s
    .replace(/×/g, ' \\times ')
    .replace(/÷/g, ' \\div ')
    .replace(/≤/g, ' \\le ')
    .replace(/≥/g, ' \\ge ')
    .replace(/≠/g, ' \\ne ')
    .replace(/≈/g, ' \\approx ')
    .replace(/±/g, ' \\pm ')
    .replace(/∞/g, ' \\infty ')
    .replace(/⊥/g, ' \\perp ')
    .replace(/∥/g, ' \\parallel ')
    .replace(/△/g, ' \\triangle ')
    .replace(/∠/g, ' \\angle ')
    .replace(/°/g, '^\\circ ')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

/**
 * Reads a balanced {...} group starting at `startIndex` (which must point to '{').
 * Returns `{ content, endIndex }` where `endIndex` is the index immediately after '}'.
 */
export function readBalancedBraces(
  str: string,
  startIndex: number
): { content: string; endIndex: number } | null {
  if (str[startIndex] !== '{') return null;
  let depth = 0;
  for (let i = startIndex; i < str.length; i++) {
    const ch = str[i];
    if (ch === '\\') {
      i++; // skip escaped character
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return {
          content: str.slice(startIndex + 1, i),
          endIndex: i + 1,
        };
      }
    }
  }
  return null;
}

// ----- Recursive-Descent Exact Rational Parser -----

type TokenType = 'num' | 'frac' | 'op' | 'lparen' | 'rparen' | 'eof';

interface MathToken {
  type: TokenType;
  value?: string;
  rational?: Rational;
}

function stripOuterDelimitersAndUnits(raw: string): string {
  let s = normalizeLatexSource(raw).trim();
  // Remove outer $$...$$, $...$, \[...\], \(...\)
  s = s
    .replace(/^\$\$([\s\S]*)\$\$$/, '$1')
    .replace(/^\$([\s\S]*)\$$/, '$1')
    .replace(/^\\\[([\s\S]*)\\\]$/, '$1')
    .replace(/^\\\(([\s\S]*)\\\)$/, '$1')
    .trim();

  // Remove \left and \right sizing directives
  s = s.replace(/\\left\s*/g, '').replace(/\\right\s*/g, '');

  // Strip trailing punctuation
  s = s.replace(/[.,;!?]+$/g, '').trim();

  // Strip common unit annotations like \text{ m}^2, \text{cm}, m^2, kg, cm, dm, giờ, phút...
  s = s.replace(/\\text\s*\{[^}]*\}(?:\s*\^\s*\{?\d+\}?)?/g, '').trim();
  s = s.replace(/\\mathrm\s*\{[^}]*\}(?:\s*\^\s*\{?\d+\}?)?/g, '').trim();
  s = s.replace(/\s+(?:cm|mm|dm|km|m|kg|g|l|lít|giờ|phút|giây|đồng|độ|học sinh|bạn|cái|quyển|quả)(?:\s*\^\s*\d+)?$/iu, '').trim();

  // Normalize operators to ASCII
  s = s
    .replace(/\\times|\\cdot|×|·/g, '*')
    .replace(/\\div|÷/g, '/')
    .replace(/:/g, '/')
    .replace(/−|–/g, '-')
    .replace(/\\dfrac|\\tfrac/g, '\\frac')
    .replace(/\[/g, '(')
    .replace(/\]/g, ')');

  // Remove leading "x = " or "A = " if present
  s = s.replace(/^[a-zA-Z]\s*=\s*/, '').trim();

  // Convert comma decimal inside numbers (e.g. 1,5 -> 1.5)
  s = s.replace(/(\d),(\d)/g, '$1.$2');

  return s.trim();
}

function parseDecimalToRational(numStr: string): Rational {
  if (!/^\d+(?:\.\d+)?$/.test(numStr)) {
    throw new Error(`Số không hợp lệ: ${numStr}`);
  }
  if (!numStr.includes('.')) {
    return createRational(BigInt(numStr), 1n);
  }
  const [intPart, decPart] = numStr.split('.');
  const scale = 10n ** BigInt(decPart.length);
  return createRational(BigInt(intPart + decPart), scale);
}

function tokenizeRationalExpr(src: string): MathToken[] | null {
  const tokens: MathToken[] = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // \frac{num}{den}
    if (src.startsWith('\\frac', i)) {
      let pos = i + 5;
      while (pos < src.length && /\s/.test(src[pos])) pos++;
      const numGrp = readBalancedBraces(src, pos);
      if (!numGrp) return null;
      pos = numGrp.endIndex;
      while (pos < src.length && /\s/.test(src[pos])) pos++;
      const denGrp = readBalancedBraces(src, pos);
      if (!denGrp) return null;
      const numVal = evaluateRationalExpression(numGrp.content);
      const denVal = evaluateRationalExpression(denGrp.content);
      if (!numVal || !denVal || denVal.num === 0n) return null;
      const fracVal = divR(numVal, denVal);

      // Handle mixed number: integer immediately followed by \frac{a}{b} (e.g. 2\frac{1}{3})
      const prev = tokens[tokens.length - 1];
      if (prev && prev.type === 'num' && prev.rational && prev.rational.den === 1n) {
        const whole = prev.rational;
        const mixed = whole.num < 0n ? subR(whole, fracVal) : addR(whole, fracVal);
        tokens[tokens.length - 1] = { type: 'frac', rational: mixed };
      } else {
        tokens.push({ type: 'frac', rational: fracVal });
      }
      i = denGrp.endIndex;
      continue;
    }

    // Number (integer or decimal)
    if (/\d/.test(ch)) {
      let end = i + 1;
      while (end < src.length && /[\d.]/.test(src[end])) end++;
      try {
        const r = parseDecimalToRational(src.slice(i, end));
        tokens.push({ type: 'num', rational: r });
      } catch {
        return null;
      }
      i = end;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    // Unsupported character / variable / sqrt etc.
    return null;
  }

  tokens.push({ type: 'eof' });
  return tokens;
}

/**
 * Evaluates a LaTeX or plain arithmetic fraction expression into an exact reduced Rational.
 * Supports: integers, decimals, nested \frac{a}{b}, mixed numbers (2\frac{1}{3}),
 * +, -, *, /, :, \times, \cdot, \div, parentheses, unary minus, integer exponents ^.
 * Returns null if the expression contains unsupported symbols or division by zero.
 */
export function evaluateRationalExpression(raw: string): Rational | null {
  const cleaned = stripOuterDelimitersAndUnits(raw);
  if (!cleaned) return null;
  const tokens = tokenizeRationalExpr(cleaned);
  if (!tokens || tokens.length <= 1) return null;

  let pos = 0;
  const peek = () => tokens[pos] || { type: 'eof' as const };
  const consume = () => tokens[pos++];

  const parseAddSub = (): Rational => {
    let left = parseMulDiv();
    while (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseMulDiv();
      left = op === '+' ? addR(left, right) : subR(left, right);
    }
    return left;
  };

  const parseMulDiv = (): Rational => {
    let left = parseUnary();
    while (peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parseUnary();
      left = op === '*' ? mulR(left, right) : divR(left, right);
    }
    return left;
  };

  const parseUnary = (): Rational => {
    if (peek().type === 'op' && peek().value === '-') {
      consume();
      const val = parseUnary();
      return { num: -val.num, den: val.den };
    }
    if (peek().type === 'op' && peek().value === '+') {
      consume();
      return parseUnary();
    }
    return parsePow();
  };

  const parsePow = (): Rational => {
    const base = parseAtom();
    if (peek().type === 'op' && peek().value === '^') {
      consume();
      const exp = parseUnary();
      if (exp.den !== 1n) {
        throw new Error('Số mũ phân số không hỗ trợ.');
      }
      return powR(base, Number(exp.num));
    }
    return base;
  };

  const parseAtom = (): Rational => {
    const tok = peek();
    if ((tok.type === 'num' || tok.type === 'frac') && tok.rational) {
      consume();
      return tok.rational;
    }
    if (tok.type === 'lparen') {
      consume();
      const inner = parseAddSub();
      if (peek().type !== 'rparen') {
        throw new Error('Thiếu dấu ngoặc đóng.');
      }
      consume();
      return inner;
    }
    throw new Error('Cú pháp biểu thức không hợp lệ.');
  };

  try {
    const value = parseAddSub();
    if (peek().type !== 'eof') return null;
    return value;
  } catch {
    return null;
  }
}

/**
 * Checks whether two mathematical answers are strictly equivalent as rational numbers.
 */
export function areMathExpressionsEquivalent(a: string, b: string): boolean {
  const ra = evaluateRationalExpression(a);
  const rb = evaluateRationalExpression(b);
  if (ra && rb) {
    return areRationalsEqual(ra, rb);
  }
  return false;
}

export interface MathVerificationResult {
  checked: boolean;
  isCorrect?: boolean;
  hasZeroDenominator?: boolean;
  expected?: Rational;
  expectedLatex?: string;
  actual?: Rational;
  message?: string;
}

function extractMathSnippetFromPrompt(prompt: string): string | null {
  const norm = normalizeLatexSource(prompt);
  // Check explicit LaTeX delimiters first
  const delimited = norm.match(/\$\$([\s\S]+?)\$\$|\$([^$]+?)\$|\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/);
  if (delimited) {
    return (delimited[1] || delimited[2] || delimited[3] || delimited[4] || '').trim();
  }
  // Check after colon: "Tính: ..."
  const colonIdx = norm.lastIndexOf(':');
  if (colonIdx !== -1 && colonIdx < norm.length - 1) {
    const after = norm.slice(colonIdx + 1).trim();
    if (/\\frac|\d+\s*[+\-*/:×÷]\s*\d+/.test(after)) {
      return after.replace(/[.?]+$/, '').trim();
    }
  }
  return null;
}

/**
 * Verifies AI-generated or bank math answers against exact Rational arithmetic for:
 * - Direct fraction/decimal/mixed-number calculations
 * - Simple linear equations in x (x + a = b, x - a = b, a - x = b, x * a = b, x : a = b, a : x = b)
 * - Zero denominator detection
 */
export function verifyMathQuestionAnswer(
  prompt: string,
  correctAnswer: string
): MathVerificationResult {
  const rawPrompt = String(prompt || '');
  const rawAns = String(correctAnswer || '');

  // Detect explicit zero denominator inside fractions like \frac{3}{0}
  if (/\\(?:d|t)?frac\s*\{[^}]*\}\s*\{\s*0\s*\}/.test(normalizeLatexSource(rawPrompt + ' ' + rawAns))) {
    return {
      checked: true,
      hasZeroDenominator: true,
      isCorrect: false,
      message: 'Phát hiện phân số có mẫu số bằng 0.',
    };
  }

  const snippet = extractMathSnippetFromPrompt(rawPrompt);
  if (!snippet) {
    return { checked: false };
  }

  const actual = evaluateRationalExpression(rawAns);
  if (!actual) {
    return { checked: false };
  }

  const cleanSnippet = snippet
    .replace(/\\left\s*/g, '')
    .replace(/\\right\s*/g, '')
    .replace(/^[A-Za-z]\s*=\s*/, (m) => (/^x\s*=/i.test(m) ? m : ''))
    .trim();

  // Case 1: Single-variable equation containing x and '='
  if (cleanSnippet.includes('=') && /\bx\b/i.test(cleanSnippet)) {
    const parts = cleanSnippet.split('=');
    if (parts.length === 2) {
      const lhs = parts[0].trim();
      const rhsVal = evaluateRationalExpression(parts[1].trim());
      if (rhsVal) {
        let expected: Rational | null = null;
        try {
          const matchOp =
            lhs.match(/^x\s*([+\-*:×÷/]|\\times|\\cdot|\\div)\s*(.+)$/i);
          const matchLeftOp =
            lhs.match(/^(.+?)\s*([+\-*:×÷/]|\\times|\\cdot|\\div)\s*x$/i);

          if (matchOp) {
            const op = matchOp[1].replace(/\\times|\\cdot|×/g, '*').replace(/\\div|÷|:/g, '/');
            const a = evaluateRationalExpression(matchOp[2]);
            if (a) {
              if (op === '+') expected = subR(rhsVal, a);
              else if (op === '-') expected = addR(rhsVal, a);
              else if (op === '*') expected = a.num !== 0n ? divR(rhsVal, a) : null;
              else if (op === '/') expected = mulR(rhsVal, a);
            }
          } else if (matchLeftOp) {
            const op = matchLeftOp[2].replace(/\\times|\\cdot|×/g, '*').replace(/\\div|÷|:/g, '/');
            const a = evaluateRationalExpression(matchLeftOp[1]);
            if (a) {
              if (op === '+') expected = subR(rhsVal, a);
              else if (op === '-') expected = subR(a, rhsVal);
              else if (op === '*') expected = a.num !== 0n ? divR(rhsVal, a) : null;
              else if (op === '/') expected = rhsVal.num !== 0n ? divR(a, rhsVal) : null;
            }
          }
        } catch {
          expected = null;
        }

        if (expected) {
          const isCorrect = areRationalsEqual(expected, actual);
          return {
            checked: true,
            isCorrect,
            expected,
            expectedLatex: formatRationalLatex(expected),
            actual,
            message: isCorrect
              ? undefined
              : `Đáp án thuật toán cho "${snippet}" là $${formatRationalLatex(expected)}$, khác với đáp án AI ($${formatRationalLatex(actual)}$).`,
          };
        }
      }
    }
    return { checked: false };
  }

  // Case 2: Direct arithmetic expression (e.g. \frac{3}{4} \times \frac{8}{9})
  if (!cleanSnippet.includes('=') && !/[a-zA-Z]/.test(cleanSnippet.replace(/\\(?:d|t)?frac|\\times|\\div|\\cdot|\\left|\\right|\\text\{[^}]*\}/g, ''))) {
    const expected = evaluateRationalExpression(cleanSnippet);
    if (expected) {
      const isCorrect = areRationalsEqual(expected, actual);
      return {
        checked: true,
        isCorrect,
        expected,
        expectedLatex: formatRationalLatex(expected),
        actual,
        message: isCorrect
          ? undefined
          : `Kết quả tính toán chính xác của "${snippet}" là $${formatRationalLatex(expected)}$, khác với đáp án AI ($${formatRationalLatex(actual)}$).`,
      };
    }
  }

  return { checked: false };
}
