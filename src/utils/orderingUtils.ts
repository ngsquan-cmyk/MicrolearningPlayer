import { OrderingAnswerState, OrderingCardData } from '../types/lesson';

export const MIN_ORDERING_ITEMS = 3;
export const MAX_ORDERING_ITEMS = 8;

export function isIdentityOrder(order: number[]): boolean {
  return order.every((val, idx) => val === idx);
}

export function isValidOrderingPermutation(
  count: number,
  order: unknown,
): order is number[] {
  if (!Array.isArray(order) || order.length !== count) return false;
  const seen = new Set<number>();
  for (const val of order) {
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val >= count) {
      return false;
    }
    if (seen.has(val)) return false;
    seen.add(val);
  }
  return seen.size === count;
}

/**
 * Generates a shuffled permutation of [0, 1, ..., count - 1]
 * guaranteed NOT to equal the identity (correct) order when count >= 2.
 */
export function shuffleNonIdentityOrder(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];

  const indices = Array.from({ length: count }, (_, i) => i);
  for (let attempt = 0; attempt < 16; attempt++) {
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    if (!isIdentityOrder(indices)) {
      return [...indices];
    }
  }

  // Deterministic fallback if all random shuffles happened to hit identity
  const fallback = Array.from({ length: count }, (_, i) => i);
  [fallback[0], fallback[1]] = [fallback[1], fallback[0]];
  return fallback;
}

export function getValidOrderingOrder(
  count: number,
  order?: number[],
): number[] {
  if (isValidOrderingPermutation(count, order)) {
    return [...order];
  }
  return shuffleNonIdentityOrder(count);
}

export function formatOrderingPoints(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace('.', ',');
}

export function evaluateOrderingAnswer(
  card: OrderingCardData,
  currentOrder: number[],
  submitted: boolean,
  initialOrder?: number[],
): OrderingAnswerState {
  const totalCount = card.items.length;
  const safeOrder = getValidOrderingOrder(totalCount, currentOrder);
  const safeInitial = isValidOrderingPermutation(totalCount, initialOrder)
    ? [...initialOrder]
    : isValidOrderingPermutation(totalCount, card.itemOrder)
      ? [...card.itemOrder]
      : undefined;

  let correctCount = 0;
  for (let pos = 0; pos < totalCount; pos++) {
    if (safeOrder[pos] === pos) {
      correctCount += 1;
    }
  }

  const isCorrect = totalCount > 0 && correctCount === totalCount;
  const maxPoints = card.points ?? 1;

  let pointsEarned = 0;
  if (submitted) {
    if (isCorrect) {
      pointsEarned = maxPoints;
    } else if (card.partialCredit && totalCount > 0) {
      pointsEarned = Math.round((correctCount / totalCount) * maxPoints * 10000) / 10000;
    }
  }

  return {
    currentOrder: safeOrder,
    submitted,
    correctCount,
    totalCount,
    isCorrect,
    pointsEarned,
    maxPoints,
    ...(safeInitial ? { initialOrder: safeInitial } : {}),
  };
}
