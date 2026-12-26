import React, { useEffect, useMemo, useRef } from 'react';
import katex from 'katex';
import { normalizeLatexSource, normalizeMathExpression, readBalancedBraces } from '../../utils/mathVerification';

export interface MathSegment {
  type: 'text' | 'inline' | 'block';
  value: string;
}

const DELIMITED_MATH_COMMANDS = [
  '\\dfrac',
  '\\tfrac',
  '\\frac',
  '\\sqrt',
  '\\widehat',
  '\\overline',
  '\\underline',
  '\\vec',
  '\\text',
  '\\mathrm',
  '\\mathbb',
];

const STANDALONE_MATH_COMMANDS = [
  '\\times',
  '\\div',
  '\\cdot',
  '\\le',
  '\\leq',
  '\\ge',
  '\\geq',
  '\\ne',
  '\\neq',
  '\\approx',
  '\\pm',
  '\\mp',
  '\\infty',
  '\\pi',
  '\\perp',
  '\\parallel',
  '\\triangle',
  '\\angle',
  '\\circ',
  '\\Rightarrow',
  '\\Leftrightarrow',
  '\\in',
  '\\notin',
  '\\subset',
  '\\cup',
  '\\cap',
  '\\emptyset',
  '\\forall',
  '\\exists',
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Checks if a position starts a LaTeX math command.
 */
function matchLatexCommandAt(text: string, index: number): number {
  if (text[index] !== '\\') return 0;

  for (const cmd of DELIMITED_MATH_COMMANDS) {
    if (text.startsWith(cmd, index)) {
      const nextCh = text[index + cmd.length];
      if (!nextCh || !/[a-zA-Z]/.test(nextCh)) {
        let pos = index + cmd.length;
        // Optional [n] for \sqrt[n]{...}
        if (cmd === '\\sqrt' && text[pos] === '[') {
          const closeBracket = text.indexOf(']', pos);
          if (closeBracket !== -1) pos = closeBracket + 1;
        }
        // Skip whitespace before braces
        while (pos < text.length && /\s/.test(text[pos])) pos++;
        const arg1 = readBalancedBraces(text, pos);
        if (!arg1) return 0;
        pos = arg1.endIndex;
        if (cmd === '\\frac' || cmd === '\\dfrac' || cmd === '\\tfrac') {
          while (pos < text.length && /\s/.test(text[pos])) pos++;
          const arg2 = readBalancedBraces(text, pos);
          if (!arg2) return 0;
          pos = arg2.endIndex;
        }
        return pos - index;
      }
    }
  }

  for (const cmd of STANDALONE_MATH_COMMANDS) {
    if (text.startsWith(cmd, index)) {
      const nextCh = text[index + cmd.length];
      if (!nextCh || !/[a-zA-Z]/.test(nextCh)) {
        return cmd.length;
      }
    }
  }

  return 0;
}

/**
 * Scans plain text (without explicit $...$ delimiters) for embedded LaTeX expressions
 * and common geometric/algebraic notation while preserving Vietnamese prose accurately.
 */
function tokenizeBareMath(plain: string): MathSegment[] {
  if (!plain) return [];
  const hasPotentialMath =
    /\\(?:d|t)?frac|\\sqrt|\\times|\\div|\\cdot|\\widehat|\\triangle|\\angle|\\perp|\\parallel|\\le|\\ge|\\ne|\\approx|\\circ|\\pm|\\vec|\\overline|\^|°|△|∠|⊥|∥|×|÷|≤|≥|≠/.test(
      plain
    );

  if (!hasPotentialMath) {
    return [{ type: 'text', value: plain }];
  }

  const segments: MathSegment[] = [];
  let cursor = 0;
  let textStart = 0;

  const isMathGlueChar = (ch: string) => /[0-9a-zA-Z+\-*/:^_=<>().,\[\]{}°×÷≤≥≠≈±⊥∥△∠\s]/.test(ch);

  while (cursor < plain.length) {
    const cmdLen = matchLatexCommandAt(plain, cursor);
    if (cmdLen > 0) {
      // Expand LEFT to capture connected numbers, variables, signs, parens (e.g., "-2\frac{1}{3}" or "A = \frac{1}{2}")
      let exprStart = cursor;
      while (exprStart > textStart) {
        const ch = plain[exprStart - 1];
        if (/\s/.test(ch)) {
          // Only keep space if there is math token before it (not a Vietnamese prose word)
          const beforeSpaces = plain.slice(textStart, exprStart).trimEnd();
          const lastWordMatch = beforeSpaces.match(/([^\s]+)$/);
          const lastToken = lastWordMatch ? lastWordMatch[1] : '';
          if (
            lastToken &&
            (/^[-+(]?[\d]+(?:[.,]\d+)?$/.test(lastToken) ||
              /^[A-Za-z]$/.test(lastToken) ||
              /^[A-Za-z0-9()^_+\-]+$/.test(lastToken) && /[0-9^_+\-*/=<>]/.test(lastToken) && !/[À-ỹ]/u.test(lastToken) ||
              /^[+\-*/:=<>()]+$/.test(lastToken))
          ) {
            exprStart = textStart + beforeSpaces.length - lastToken.length;
            continue;
          }
          break;
        }
        if (/[0-9+\-*/:=<>()^.,\[\]]/.test(ch) || (/[a-zA-Z]/.test(ch) && (exprStart - 1 === textStart || !/[\p{L}]/u.test(plain[exprStart - 2] || '')))) {
          exprStart--;
        } else {
          break;
        }
      }

      // Expand RIGHT to capture chained LaTeX commands, numbers, operators, powers, units
      let exprEnd = cursor + cmdLen;
      while (exprEnd < plain.length) {
        const nextCmdLen = matchLatexCommandAt(plain, exprEnd);
        if (nextCmdLen > 0) {
          exprEnd += nextCmdLen;
          continue;
        }
        const ch = plain[exprEnd];
        if (ch === '^' || ch === '_') {
          const nextPos = exprEnd + 1;
          if (plain[nextPos] === '{') {
            const grp = readBalancedBraces(plain, nextPos);
            if (grp) {
              exprEnd = grp.endIndex;
              continue;
            }
          } else if (plain[nextPos] === '\\') {
            const subCmdLen = matchLatexCommandAt(plain, nextPos);
            if (subCmdLen > 0) {
              exprEnd = nextPos + subCmdLen;
              continue;
            }
          } else if (nextPos < plain.length && /[0-9a-zA-Z+\-]/.test(plain[nextPos])) {
            exprEnd = nextPos + 1;
            continue;
          }
          break;
        }
        if (/\s/.test(ch)) {
          // Peek past whitespace to see if math continues
          let look = exprEnd;
          while (look < plain.length && /\s/.test(plain[look])) look++;
          if (look < plain.length) {
            if (matchLatexCommandAt(plain, look) > 0) {
              exprEnd = look;
              continue;
            }
            if (/^[+\-*/:=<>()^×÷≤≥≠≈±]/.test(plain[look])) {
              exprEnd = look;
              continue;
            }
            // Capture short numeric/variable continuation after operator or LaTeX relation/binary command
            const prevTrim = plain.slice(exprStart, exprEnd).trimEnd();
            if (
              /(?:[+\-*/:=<>×÷≤≥≠≈±^]|\\(?:le|leq|ge|geq|ne|neq|approx|times|div|cdot|pm|mp|perp|parallel|in|notin|subset))$/.test(
                prevTrim
              ) &&
              /^[-+]?(?:[\d]+(?:[.,]\d+)?|[a-zA-Z](?![\p{L}]))/u.test(plain.slice(look))
            ) {
              exprEnd = look;
              continue;
            }
            // Geometry letters after \triangle or \angle (e.g., "\triangle ABC")
            if (/\\(?:triangle|angle)$/.test(prevTrim) && /^[A-Z]{1,4}\b/.test(plain.slice(look))) {
              const geoMatch = plain.slice(look).match(/^[A-Z]{1,4}\b/);
              if (geoMatch) {
                exprEnd = look + geoMatch[0].length;
                continue;
              }
            }
          }
          break;
        }
        if (isMathGlueChar(ch) && !/[.,;!?]$/.test(plain.slice(exprEnd, exprEnd + 1) + (plain[exprEnd + 1] === ' ' || exprEnd + 1 === plain.length ? '' : 'x'))) {
          // Avoid consuming trailing Vietnamese word letters
          if (/[a-zA-Z]/.test(ch)) {
            const wordMatch = plain.slice(exprEnd).match(/^[a-zA-ZÀ-ỹ]+/u);
            const word = wordMatch ? wordMatch[0] : '';
            if (word.length > 3 || /[À-ỹ]/u.test(word)) break;
            if (/^(?:cm|mm|dm|km|m|kg|g)$/i.test(word) && (exprEnd + word.length === plain.length || /[\s.,;:!?)]/.test(plain[exprEnd + word.length]))) {
              exprEnd += word.length;
              continue;
            }
            if (/^[A-Z]{1,4}$/.test(word)) {
              exprEnd += word.length;
              continue;
            }
            if (word.length > 1) break;
          }
          exprEnd++;
          continue;
        }
        break;
      }

      // Trim trailing whitespace/punctuation from captured formula
      let formula = plain.slice(exprStart, exprEnd);
      const trailingTrim = formula.match(/[\s.,;:!?]+$/);
      if (trailingTrim) {
        formula = formula.slice(0, -trailingTrim[0].length);
        exprEnd -= trailingTrim[0].length;
      }

      if (exprStart > textStart) {
        segments.push({ type: 'text', value: plain.slice(textStart, exprStart) });
      }
      if (formula.trim()) {
        segments.push({ type: 'inline', value: formula.trim() });
      }
      cursor = exprEnd;
      textStart = exprEnd;
      continue;
    }

    // Handle standalone degree/power/geometry expressions without backslash (e.g., "90°", "x^2", "△ABC", "∠ABC")
    const simpleMatch = plain
      .slice(cursor)
      .match(/^(?:(?:△|∠)[A-Z]{1,4}|\d+(?:[.,]\d+)?°|[a-zA-Z]\^\d+|\d+\^\d+|\([0-9a-zA-Z+\-*/.\s]+\)\^\d+)/);
    if (simpleMatch && (cursor === 0 || !/[\p{L}]/u.test(plain[cursor - 1] || ''))) {
      let endIdx = cursor + simpleMatch[0].length;
      // Don't split a simple power like "x^2" away from a trailing bare LaTeX command (e.g., "x^2 + 2x + 1 \ge 0")
      const rest = plain.slice(endIdx);
      const trailingMath = rest.match(/^(?:\s*[+\-*/:=<>]\s*(?:[\d]+(?:[.,]\d+)?|[a-zA-Z]\^\d+|\d*[a-zA-Z](?![\p{L}]))+)+/u);
      if (trailingMath) {
        const afterTrailing = plain.slice(endIdx + trailingMath[0].length);
        if (/^\s*\\/.test(afterTrailing)) {
          // Skip emitting simpleMatch alone; let the upcoming LaTeX command expand left cleanly
          cursor++;
          continue;
        }
      }
      if (cursor > textStart) {
        segments.push({ type: 'text', value: plain.slice(textStart, cursor) });
      }
      segments.push({ type: 'inline', value: simpleMatch[0] });
      cursor = endIdx;
      textStart = cursor;
      continue;
    }

    cursor++;
  }

  if (textStart < plain.length) {
    segments.push({ type: 'text', value: plain.slice(textStart) });
  }
  return segments;
}

/**
 * Full tokenizer: handles explicit LaTeX delimiters ($$...$$, \[...\], \(...\), $...$)
 * AND falls back to balanced-brace bare LaTeX detection inside plain text segments.
 */
export function parseMathSegments(rawInput: string): MathSegment[] {
  if (!rawInput) return [];
  const input = normalizeLatexSource(rawInput);
  const segments: MathSegment[] = [];
  const delimitedPattern =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = delimitedPattern.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const plainBefore = input.slice(lastIndex, match.index);
      segments.push(...tokenizeBareMath(plainBefore));
    }
    const raw = match[0];
    if (raw.startsWith('$$') && raw.endsWith('$$')) {
      segments.push({ type: 'block', value: raw.slice(2, -2).trim() });
    } else if (raw.startsWith('\\[') && raw.endsWith('\\]')) {
      segments.push({ type: 'block', value: raw.slice(2, -2).trim() });
    } else if (raw.startsWith('\\(') && raw.endsWith('\\)')) {
      segments.push({ type: 'inline', value: raw.slice(2, -2).trim() });
    } else if (raw.startsWith('$') && raw.endsWith('$')) {
      segments.push({ type: 'inline', value: raw.slice(1, -1).trim() });
    } else {
      segments.push({ type: 'text', value: raw });
    }
    lastIndex = delimitedPattern.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push(...tokenizeBareMath(input.slice(lastIndex)));
  }

  return segments;
}

/**
 * Produces safe HTML with rendered KaTeX formulas for print/PDF/export windows.
 * Plain text segments are strictly HTML-escaped; KaTeX runs with trust: false.
 */
export function renderMathHtmlForPrint(rawInput: string): string {
  const segments = parseMathSegments(rawInput);
  return segments
    .map((seg) => {
      if (seg.type === 'text') {
        return escapeHtml(seg.value).replace(/\n/g, '<br/>');
      }
      const normalized = normalizeMathExpression(seg.value);
      try {
        return katex.renderToString(normalized, {
          displayMode: seg.type === 'block',
          throwOnError: false,
          trust: false,
          strict: 'ignore',
        });
      } catch {
        return escapeHtml(seg.value);
      }
    })
    .join('');
}

const KatexNode: React.FC<{ latex: string; displayMode: boolean }> = ({ latex, displayMode }) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const normalized = useMemo(() => normalizeMathExpression(latex), [latex]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      katex.render(normalized, el, {
        displayMode,
        throwOnError: false,
        trust: false,
        strict: 'ignore',
      });
    } catch {
      el.textContent = latex;
    }
  }, [normalized, latex, displayMode]);

  return (
    <span
      ref={ref}
      className={
        displayMode
          ? 'block my-2 overflow-x-auto max-w-full py-0.5 text-center'
          : 'inline-block align-middle mx-0.5 max-w-full overflow-x-auto'
      }
    />
  );
};

export interface MathRendererProps {
  text?: string | number | null;
  className?: string;
}

/**
 * Shared KaTeX math & Vietnamese text renderer.
 * Supports delimited LaTeX ($...$, $$...$$, \(...\), \[...\]) AND bare LaTeX
 * (nested fractions, mixed numbers, roots, exponents, equations, geometry symbols, units).
 */
export const MathRenderer: React.FC<MathRendererProps> = ({ text, className }) => {
  const str = text === null || text === undefined ? '' : String(text);
  const segments = useMemo(() => parseMathSegments(str), [str]);

  if (!str) return null;
  const hasMath = segments.some((s) => s.type !== 'text');

  if (!hasMath) {
    return <span className={className}>{str}</span>;
  }

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
        }
        return <KatexNode key={idx} latex={seg.value} displayMode={seg.type === 'block'} />;
      })}
    </span>
  );
};

export const MathText = MathRenderer;
