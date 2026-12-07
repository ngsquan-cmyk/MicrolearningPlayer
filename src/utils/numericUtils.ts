import {
  NumericAnswerState,
  NumericCardData,
  NumericToleranceType,
} from '../types/lesson';

export const DEFAULT_NUMERIC_INSTRUCTION =
  'Nhập kết quả bằng số (dấu chấm ngăn hàng nghìn, dấu phẩy cho số lẻ).';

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

/**
 * Parses a number entered in Vietnamese format (and standard decimal fallback):
 * - "45.000" -> 45000
 * - "1.250.000" -> 1250000
 * - "45,5" -> 45.5
 * - "45.000,5" -> 45000.5
 * - "45.5" -> 45.5
 * - "0.125" -> 0.125
 * - "-12,5" -> -12.5
 */
export function parseVietnameseNumber(raw: string): number | null {
  if (typeof raw !== 'string') return null;
  let s = raw
    .trim()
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
  const numericValue = parseVietnameseNumber(safeRaw);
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
