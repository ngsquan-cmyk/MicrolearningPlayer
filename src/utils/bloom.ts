import { LessonCard, LessonContent } from '../types/lesson';

export const BLOOM_LEVELS = [
  'NHỚ',
  'HIỂU',
  'ÁP DỤNG',
  'PHÂN TÍCH',
  'ĐÁNH GIÁ',
  'SÁNG TẠO',
] as const;

export type BloomLevel = (typeof BLOOM_LEVELS)[number];

const VALID_BLOOM_SET = new Set<string>(BLOOM_LEVELS);

export interface UnknownBloomIssue {
  cardIndex: number;
  value: string;
  message: string;
}

export function isValidBloomLevel(value: string | undefined): boolean {
  if (!value || !value.trim()) return true;
  return VALID_BLOOM_SET.has(value.trim());
}

function cardSupportsBloom(
  card: LessonCard,
): card is Extract<
  LessonCard,
  {
    type:
      | 'mcq'
      | 'mcq_multi'
      | 'open_question'
      | 'ordering'
      | 'hotspot'
      | 'categorize'
      | 'numeric'
      | 'scenario'
      | 'roleplay';
  }
> {
  return (
    card.type === 'mcq' ||
    card.type === 'mcq_multi' ||
    card.type === 'open_question' ||
    card.type === 'ordering' ||
    card.type === 'hotspot' ||
    card.type === 'categorize' ||
    card.type === 'numeric' ||
    card.type === 'scenario' ||
    card.type === 'roleplay'
  );
}

/**
 * Normalizes legacy Bloom values in a lesson:
 * - "VẬN DỤNG" (any case/extra spaces) -> "ÁP DỤNG"
 * - Any of the 6 valid levels with different casing/whitespace -> canonical uppercase
 * - Any other unknown value is left untouched so the Editor can warn the trainer
 */
export function normalizeLessonBloomLevels(lesson: LessonContent): {
  lesson: LessonContent;
  changed: boolean;
  unknownIssues: UnknownBloomIssue[];
} {
  let changed = false;
  const unknownIssues: UnknownBloomIssue[] = [];

  const nextCards = lesson.cards.map((card, idx) => {
    if (!cardSupportsBloom(card)) return card;
    const raw = card.bloom;
    if (typeof raw !== 'string') return card;
    const trimmed = raw.trim();
    if (!trimmed) return card;

    const upper = trimmed.toLocaleUpperCase('vi-VN');
    if (upper === 'VẬN DỤNG') {
      changed = true;
      return { ...card, bloom: 'ÁP DỤNG' };
    }
    if (VALID_BLOOM_SET.has(upper)) {
      if (raw !== upper) {
        changed = true;
        return { ...card, bloom: upper };
      }
      return card;
    }

    unknownIssues.push({
      cardIndex: idx,
      value: trimmed,
      message: `Thẻ ${idx + 1}: Mức độ Bloom "${trimmed}" không nằm trong 6 mức chuẩn (${BLOOM_LEVELS.join(', ')}).`,
    });
    return card;
  });

  return {
    lesson: changed ? { ...lesson, cards: nextCards } : lesson,
    changed,
    unknownIssues,
  };
}

export function findUnknownBloomIssues(cards: LessonCard[]): UnknownBloomIssue[] {
  const issues: UnknownBloomIssue[] = [];
  cards.forEach((card, idx) => {
    if (!cardSupportsBloom(card)) return;
    const raw = card.bloom;
    if (typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (!VALID_BLOOM_SET.has(trimmed)) {
      issues.push({
        cardIndex: idx,
        value: trimmed,
        message: `Thẻ ${idx + 1}: Mức độ Bloom "${trimmed}" không nằm trong 6 mức chuẩn (${BLOOM_LEVELS.join(', ')}).`,
      });
    }
  });
  return issues;
}
