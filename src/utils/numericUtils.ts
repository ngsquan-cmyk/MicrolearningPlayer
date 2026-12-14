import {
  NumericAnswerState,
  NumericCardData,
  NumericToleranceType,
} from '../types/lesson';

export const COMMON_NUMERIC_UNITS = [
  'đ',
  '%',
  'cái',
  'kg',
  'g',
  'lít',
  'thùng',
  'hộp',
  'chai',
  'gói',
  'sản phẩm',
  'giờ',
  'phút',
] as const;

const ALWAYS_STRIPPED_TRAILING_UNITS = [
  'vnđ',
  'vnd',
  'đồng',
  'đ',
  '%',
] as const;

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Removes trailing unit text (card's unit, đ, VNĐ, VND, đồng, %) and surrounding whitespace.
 * Only strips a unit if preceded by a digit or whitespace so unrelated words stay invalid.
 */
export function stripTrailingNumericUnit(raw: string, unit?: string): string {
  if (typeof raw !== 'string') return '';
  let s = raw.trim();
  if (!s) return '';

  const candidates = new Set<string>();
  const trimmedUnit = unit?.trim();
  if (trimmedUnit) {
    candidates.add(trimmedUnit);
  }
  for (const u of ALWAYS_STRIPPED_TRAILING_UNITS) {
    candidates.add(u);
  }

  const sorted = Array.from(candidates).sort((a, b) => b.length - a.length);
  for (const candidate of sorted) {
    const escaped = escapeRegex(candidate);
    const pattern = new RegExp(`([\\d\\s\\u00A0])${escaped}$`, 'i');
    if (pattern.test(s)) {
      s = s.replace(new RegExp(`[\\s\\u00A0]*${escaped}$`, 'i'), '').trim();
      break;
    }
  }
  return s;
}

function hasFractionalPart(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value - Math.round(value)) > 1e-9;
}

/**
 * Determines whether a numeric card expects a decimal (số lẻ) or integer (số nguyên)
 * based on its answer and tolerance settings.
 */
export function isDecimalNumericCard(
  card: Pick<NumericCardData, 'answer' | 'tolerance' | 'toleranceType'>,
): boolean {
  const answer = Number(card.answer);
  if (hasFractionalPart(answer)) return true;

  const tol =
    typeof card.tolerance === 'number' &&
    Number.isFinite(card.tolerance) &&
    card.tolerance > 0
      ? card.tolerance
      : 0;
  if (tol === 0) return false;

  const tolType: NumericToleranceType = card.toleranceType ?? 'absolute';
  if (tolType === 'absolute') {
    return hasFractionalPart(tol);
  }
  const maxDiff = getNumericMaxDiff(answer, tol, 'percent');
  return hasFractionalPart(maxDiff);
}

/**
 * Generates a round example number of the same order of magnitude as `answer`,
 * guaranteed NOT to equal `answer`.
 */
export function getNumericExampleText(
  answer: number,
  isDecimal: boolean,
): string {
  const safeAnswer = Number.isFinite(answer) ? answer : 0;
  const isNeg = safeAnswer < 0;
  const abs = Math.abs(safeAnswer);
  const prefix = isNeg ? '-' : '';

  if (!isDecimal) {
    const absInt = Math.round(abs);
    if (absInt < 10) {
      const pick = absInt === 5 ? 8 : 5;
      return `${prefix}${pick}`;
    }
    const mag = Math.pow(10, Math.floor(Math.log10(absInt)));
    const multipliers = [2, 3, 5, 4, 1, 6, 8];
    for (const m of multipliers) {
      const candidate = m * mag;
      if (candidate !== absInt) {
        return `${prefix}${candidate}`;
      }
    }
    return `${prefix}${absInt + mag}`;
  }

  // Decimal examples using Vietnamese comma
  let candidates: Array<{ value: number; text: string }>;
  if (abs < 1) {
    candidates = [
      { value: 0.5, text: '0,5' },
      { value: 0.25, text: '0,25' },
      { value: 0.8, text: '0,8' },
    ];
  } else if (abs < 10) {
    candidates = [
      { value: 2.5, text: '2,5' },
      { value: 4.5, text: '4,5' },
      { value: 1.5, text: '1,5' },
    ];
  } else if (abs < 100) {
    candidates = [
      { value: 12.5, text: '12,5' },
      { value: 24.5, text: '24,5' },
      { value: 15.5, text: '15,5' },
    ];
  } else {
    const mag = Math.pow(10, Math.floor(Math.log10(abs)));
    const intA = 2 * mag;
    const intB = 3 * mag;
    candidates = [
      { value: intA + 0.5, text: `${intA},5` },
      { value: intB + 0.5, text: `${intB},5` },
    ];
  }

  for (const c of candidates) {
    if (Math.abs(c.value - abs) > 1e-6) {
      return `${prefix}${c.text}`;
    }
  }
  return `${prefix}12,5`;
}

export function getDefaultNumericInstruction(
  card: Pick<NumericCardData, 'answer' | 'tolerance' | 'toleranceType'>,
): string {
  const isDecimal = isDecimalNumericCard(card);
  const example = getNumericExampleText(card.answer, isDecimal);
  if (isDecimal) {
    return `Số lẻ dùng dấu phẩy, ví dụ: ${example}`;
  }
  return `Chỉ nhập chữ số, ví dụ: ${example}`;
}

export interface AmbiguousNumericMatch {
  thousandsValue: number;
  decimalValue: number;
  thousandsText: string;
  decimalText: string;
  questionText: string;
}

/**
 * Detects ambiguous inputs where a single separator is followed by exactly 3 digits:
 * - Single comma + 3 trailing digits (e.g. "45,000", "1,500") -> always ambiguous
 * - Single dot + 3 trailing digits (e.g. "45.000", "1.500") -> ambiguous when answer is decimal
 */
export function detectAmbiguousVietnameseNumber(
  raw: string,
  options?: { isDecimalAnswer?: boolean; unit?: string },
): AmbiguousNumericMatch | null {
  if (typeof raw !== 'string') return null;
  let s = stripTrailingNumericUnit(raw, options?.unit)
    .replace(/[\s\u00A0]+/g, '')
    .replace(/−/g, '-');
  if (!s) return null;

  let sign = 1;
  if (s.startsWith('-')) {
    sign = -1;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');

  let left = '';
  let right = '';
  let isMatch = false;

  if (hasComma && !hasDot) {
    const parts = s.split(',');
    if (
      parts.length === 2 &&
      /^[1-9]\d{0,2}$/.test(parts[0]) &&
      /^\d{3}$/.test(parts[1])
    ) {
      [left, right] = parts;
      isMatch = true;
    }
  } else if (hasDot && !hasComma && options?.isDecimalAnswer) {
    const parts = s.split('.');
    if (
      parts.length === 2 &&
      /^[1-9]\d{0,2}$/.test(parts[0]) &&
      /^\d{3}$/.test(parts[1])
    ) {
      [left, right] = parts;
      isMatch = true;
    }
  }

  if (!isMatch) return null;

  const thousandsValue = sign * Number(`${left}${right}`);
  const decimalValue = sign * Number(`${left}.${right}`);
  if (!Number.isFinite(thousandsValue) || !Number.isFinite(decimalValue)) {
    return null;
  }

  const thousandsText = formatVietnameseNumber(thousandsValue);
  const decimalText = formatVietnameseNumber(decimalValue);

  return {
    thousandsValue,
    decimalValue,
    thousandsText,
    decimalText,
    questionText: `Bạn nhập ${thousandsText} hay ${decimalText}?`,
  };
}

/**
 * Formats an integer digit string with Vietnamese dot thousand separators (45000 -> 45.000).
 * Keeps optional leading minus sign when `allowNegative` is true.
 */
export function formatIntegerDigitsWithDots(
  digits: string,
  isNegative = false,
): string {
  const clean = digits.replace(/\D/g, '');
  if (!clean) return isNegative ? '-' : '';
  const grouped = clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return isNegative ? `-${grouped}` : grouped;
}

/**
 * Computes caret index in `formatted` corresponding to `targetTokensBefore`
 * (number of digits + optional leading '-' before the caret prior to formatting).
 */
export function findCaretAfterIntegerTokens(
  formatted: string,
  targetTokensBefore: number,
): number {
  if (targetTokensBefore <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    const ch = formatted[i];
    if ((ch >= '0' && ch <= '9') || ch === '-') {
      seen++;
      if (seen >= targetTokensBefore) {
        return i + 1;
      }
    }
  }
  return formatted.length;
}

/**
 * Parses a number entered in Vietnamese format (and standard decimal fallback):
 * - Strips trailing units (đ, VNĐ, %, card unit) and spaces first
 * - "45.000" -> 45000
 * - "45 000" -> 45000
 * - "1.250.000" -> 1250000
 * - "45,5" -> 45.5
 * - "45.000,5" -> 45000.5
 * - "1.234.567,5" -> 1234567.5
 * - "45.5" -> 45.5
 * - "0.125" -> 0.125
 * - "-12,5" -> -12.5
 */
export function parseVietnameseNumber(
  raw: string,
  unit?: string,
): number | null {
  if (typeof raw !== 'string') return null;
  let s = stripTrailingNumericUnit(raw, unit)
    .replace(/[\s\u00A0]+/g, '')
    .replace(/−/g, '-');

  if (!s) return null;

  let sign = 1;
  if (s.startsWith('-')) {
    sign = -1;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }

  if (!s || !/^[0-9.,]+$/.test(s) || !/\d/.test(s)) {
    return null;
  }

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');
  let normalized = s;

  if (hasDot && hasComma) {
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Vietnamese: 45.000,5
      if (s.indexOf(',') !== lastComma) return null;
      const intPart = s.slice(0, lastComma);
      const fracPart = s.slice(lastComma + 1);
      const groups = intPart.split('.');
      if (
        groups.some((g) => g.length === 0) ||
        groups.slice(1).some((g) => g.length !== 3)
      ) {
        return null;
      }
      normalized = `${groups.join('')}.${fracPart}`;
    } else {
      // US: 45,000.5
      if (s.indexOf('.') !== lastDot) return null;
      const intPart = s.slice(0, lastDot);
      const fracPart = s.slice(lastDot + 1);
      const groups = intPart.split(',');
      if (
        groups.some((g) => g.length === 0) ||
        groups.slice(1).some((g) => g.length !== 3)
      ) {
        return null;
      }
      normalized = `${groups.join('')}.${fracPart}`;
    }
  } else if (hasComma) {
    const parts = s.split(',');
    if (parts.length === 2) {
      // Vietnamese decimal: 45,5 -> 45.5
      normalized = `${parts[0] || '0'}.${parts[1]}`;
    } else {
      // Multiple commas: only valid as thousand separators (1,250,000)
      if (
        parts[0].length === 0 ||
        parts[0].length > 3 ||
        parts.slice(1).some((g) => g.length !== 3)
      ) {
        return null;
      }
      normalized = parts.join('');
    }
  } else if (hasDot) {
    const parts = s.split('.');
    if (parts.length === 2) {
      const [left, right] = parts;
      if (left.length === 0 && right.length === 0) return null;
      // Single dot with 3 trailing digits and non-zero 1..3 leading digits -> VN thousands (45.000 -> 45000)
      if (/^[1-9]\d{0,2}$/.test(left) && /^\d{3}$/.test(right)) {
        normalized = `${left}${right}`;
      } else {
        normalized = `${left || '0'}.${right}`;
      }
    } else {
      // Multiple dots: VN thousand separators (1.250.000)
      if (
        parts[0].length === 0 ||
        parts[0].length > 3 ||
        parts.slice(1).some((g) => g.length !== 3)
      ) {
        return null;
      }
      normalized = parts.join('');
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  const result = sign * num;
  return Object.is(result, -0) ? 0 : result;
}

export function formatVietnameseNumber(value: number): string {
  if (!Number.isFinite(value)) return '';
  const rounded = Math.round(value * 1_000_000) / 1_000_000;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  return new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: 6,
  }).format(normalized);
}

export function formatNumericWithUnit(value: number, unit?: string): string {
  const numText = formatVietnameseNumber(value);
  const trimmedUnit = unit?.trim();
  if (!trimmedUnit) return numText;
  if (trimmedUnit === '%') return `${numText}%`;
  return `${numText} ${trimmedUnit}`;
}

export function getNumericMaxDiff(
  answer: number,
  tolerance?: number,
  toleranceType: NumericToleranceType = 'absolute',
): number {
  const safeTol =
    typeof tolerance === 'number' && Number.isFinite(tolerance) && tolerance > 0
      ? tolerance
      : 0;
  if (safeTol === 0) return 0;
  if (toleranceType === 'percent') {
    return Math.abs(answer) * (safeTol / 100);
  }
  return safeTol;
}

export function evaluateNumericAnswer(
  card: NumericCardData,
  rawInput: string,
  submitted: boolean,
): NumericAnswerState {
  const safeRaw = typeof rawInput === 'string' ? rawInput.slice(0, 64) : '';
  const numericValue = parseVietnameseNumber(safeRaw, card.unit);
  const expected = Number(card.answer);
  const tolType: NumericToleranceType = card.toleranceType ?? 'absolute';
  const maxDiff = getNumericMaxDiff(expected, card.tolerance, tolType);
  const maxPoints = card.points ?? 1;

  const isCorrect =
    numericValue !== null &&
    Number.isFinite(expected) &&
    Math.abs(numericValue - expected) <= maxDiff + 1e-9;

  return {
    rawInput: safeRaw,
    numericValue,
    submitted: Boolean(submitted),
    isCorrect,
    pointsEarned: submitted && isCorrect ? maxPoints : 0,
    maxPoints,
  };
}
