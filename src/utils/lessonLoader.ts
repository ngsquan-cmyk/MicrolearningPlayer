import { LessonCard, LessonContent, McqCardData } from '../types/lesson';

function shuffleArrayWithIndices(length: number): number[] {
  const indices = Array.from({ length }, (_, idx) => idx);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
}

export function applyOptionOrderToMcq(
  card: McqCardData,
  order: number[],
): McqCardData {
  if (
    order.length !== card.options.length ||
    order.some((idx) => idx < 0 || idx >= card.options.length)
  ) {
    return {
      ...card,
      optionOrder: Array.from({ length: card.options.length }, (_, i) => i),
    };
  }

  const orderedOptions = order.map((origIdx) => card.options[origIdx]);
  const newAnswerIndex = order.indexOf(card.answer);

  return {
    ...card,
    options: orderedOptions,
    answer: newAnswerIndex >= 0 ? newAnswerIndex : 0,
    optionOrder: [...order],
  };
}

export function prepareLessonCards(
  lesson: LessonContent,
  savedOrders?: Record<number, number[]>,
): { cards: LessonCard[]; mcqOrders: Record<number, number[]> } {
  const globalShuffle = Boolean(lesson.settings?.shuffle);
  const mcqOrders: Record<number, number[]> = {};

  const cards = lesson.cards.map((card, cardIndex) => {
    if (card.type !== 'mcq') {
      return card;
    }

    const identityOrder = Array.from(
      { length: card.options.length },
      (_, idx) => idx,
    );

    const saved = savedOrders?.[cardIndex];
    if (saved && saved.length === card.options.length) {
      mcqOrders[cardIndex] = [...saved];
      return applyOptionOrderToMcq(card, saved);
    }

    const shouldShuffle =
      card.shuffle !== undefined ? card.shuffle : globalShuffle;

    if (!shouldShuffle || card.options.length < 2) {
      mcqOrders[cardIndex] = identityOrder;
      return {
        ...card,
        optionOrder: identityOrder,
      };
    }

    const permutation = shuffleArrayWithIndices(card.options.length);
    mcqOrders[cardIndex] = permutation;
    return applyOptionOrderToMcq(card, permutation);
  });

  return { cards, mcqOrders };
}

function validateLessonContent(data: unknown): LessonContent {
  if (
    !data ||
    typeof data !== 'object' ||
    !Array.isArray((data as LessonContent).cards) ||
    (data as LessonContent).cards.length === 0
  ) {
    throw new Error('Nội dung bài học chưa đầy đủ hoặc chưa có thẻ học nào.');
  }
  return data as LessonContent;
}

export async function loadLessonContent(url = './content.json'): Promise<LessonContent> {
  let rawText: string | null = null;
  let fetchFailed = false;

  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (response.ok) {
      rawText = await response.text();
    } else {
      fetchFailed = true;
    }
  } catch {
    fetchFailed = true;
  }

  if (rawText !== null) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error(
        'Tệp nội dung bài học chưa đúng định dạng. Vui lòng kiểm tra lại tệp content.json.',
      );
    }
    return validateLessonContent(parsed);
  }

  // Fallback to window.COURSE from content.js (for direct file:// opening)
  if (typeof window !== 'undefined' && window.COURSE) {
    return validateLessonContent(window.COURSE);
  }

  if (fetchFailed) {
    throw new Error(
      'Không thể mở bài học. Vui lòng kiểm tra tệp content.json hoặc content.js nằm cùng thư mục với index.html.',
    );
  }

  throw new Error('Không tìm thấy dữ liệu bài học để hiển thị.');
}

export function resolveRelativeAsset(path?: string): string | undefined {
  if (!path) return undefined;
  if (path.startsWith('./') || path.startsWith('/')) return path;
  return `./${path}`;
}
