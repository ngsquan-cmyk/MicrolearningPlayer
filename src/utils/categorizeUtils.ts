import {
  CategorizeAnswerState,
  CategorizeCardData,
} from '../types/lesson';

export const MIN_CATEGORIZE_GROUPS = 2;
export const MAX_CATEGORIZE_GROUPS = 3;
export const MIN_CATEGORIZE_ITEMS = 4;
export const MAX_CATEGORIZE_ITEMS = 10;

export function createCategorizeItemId(): string {
  return `cat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function isCategorizeGroupHidden(
  card: Pick<CategorizeCardData, 'hiddenGroups'>,
  groupIndex: number,
): boolean {
  return Boolean(
    Array.isArray(card.hiddenGroups) && card.hiddenGroups[groupIndex],
  );
}

export function getVisibleCategorizeGroupCount(
  card: Pick<CategorizeCardData, 'groups' | 'hiddenGroups'>,
): number {
  const groups = Array.isArray(card.groups) ? card.groups : [];
  let count = 0;
  for (let i = 0; i < groups.length; i++) {
    if (!isCategorizeGroupHidden(card, i)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Single shared filter for learner-facing categorize cards (Player, preview, SCORM/HTML export).
 * Strips hidden groups, all items belonging to hidden groups (along with their answers & images),
 * remaps remaining items' groupIndex to dense 0..visibleGroups.length-1 indices, and omits hiddenGroups.
 */
export function filterVisibleCategorizeCard(
  card: CategorizeCardData,
): CategorizeCardData {
  const groups = Array.isArray(card.groups) ? card.groups : [];
  const items = Array.isArray(card.items) ? card.items : [];
  const hasAnyHidden =
    Array.isArray(card.hiddenGroups) &&
    groups.some((_, idx) => Boolean(card.hiddenGroups?.[idx]));

  const { hiddenGroups: _stripped, ...rest } = card;
  if (!hasAnyHidden) {
    return rest;
  }

  const oldToNewIndex = new Map<number, number>();
  const visibleGroups: string[] = [];
  for (let i = 0; i < groups.length; i++) {
    if (!isCategorizeGroupHidden(card, i)) {
      oldToNewIndex.set(i, visibleGroups.length);
      visibleGroups.push(groups[i]);
    }
  }

  const visibleItems = items
    .filter((item) => oldToNewIndex.has(item.groupIndex))
    .map((item) => ({
      ...item,
      groupIndex: oldToNewIndex.get(item.groupIndex)!,
    }));

  return {
    ...rest,
    groups: visibleGroups,
    items: visibleItems,
  };
}

export function normalizeCategorizeAssignments(
  itemCount: number,
  groupCount: number,
  raw?: number[],
): number[] {
  const result = Array.from({ length: Math.max(0, itemCount) }, () => -1);
  if (!Array.isArray(raw)) return result;
  for (let i = 0; i < result.length; i++) {
    const val = raw[i];
    if (
      typeof val === 'number' &&
      Number.isInteger(val) &&
      val >= 0 &&
      val < groupCount
    ) {
      result[i] = val;
    }
  }
  return result;
}

export function evaluateCategorizeAnswer(
  card: CategorizeCardData,
  rawAssignments: number[],
  submitted: boolean,
): CategorizeAnswerState {
  const items = Array.isArray(card.items) ? card.items : [];
  const groups = Array.isArray(card.groups) ? card.groups : [];
  const totalCount = items.length;
  const groupCount = groups.length;
  const assignments = normalizeCategorizeAssignments(
    totalCount,
    groupCount,
    rawAssignments,
  );

  let correctCount = 0;
  for (let i = 0; i < totalCount; i++) {
    const expected = items[i]?.groupIndex;
    if (
      assignments[i] >= 0 &&
      assignments[i] === expected &&
      expected >= 0 &&
      expected < groupCount
    ) {
      correctCount += 1;
    }
  }

  const isCorrect = totalCount > 0 && correctCount === totalCount;
  const maxPoints = card.points ?? 1;

  // Điểm = % mục đúng nhóm × điểm thẻ
  const pointsEarned =
    submitted && totalCount > 0
      ? Math.round((correctCount / totalCount) * maxPoints * 10000) / 10000
      : 0;

  return {
    assignments,
    submitted: Boolean(submitted),
    correctCount,
    totalCount,
    isCorrect,
    pointsEarned,
    maxPoints,
  };
}

export function areAllCategorizeItemsPlaced(
  assignments: number[],
  itemCount: number,
  groupCount: number,
): boolean {
  if (itemCount <= 0 || groupCount <= 0) return false;
  if (assignments.length !== itemCount) return false;
  return assignments.every(
    (g) => typeof g === 'number' && Number.isInteger(g) && g >= 0 && g < groupCount,
  );
}
