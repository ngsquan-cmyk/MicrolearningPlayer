import {
  LessonContent,
  RoleplayCardData,
  ScenarioAnswerState,
  ScenarioCardData,
  ScenarioChoiceLevel,
  ScenarioPathEntry,
} from '../types/lesson';
import { stripRichTextMarkers } from './richText';

export const MAX_SCENARIO_STEPS = 5;
export const MIN_SCENARIO_CHOICES = 2;
export const MAX_SCENARIO_CHOICES = 4;

export const MAX_ROLEPLAY_STEPS = 5;
export const MIN_ROLEPLAY_CHOICES = 2;
export const MAX_ROLEPLAY_CHOICES = 3;

export const ROLEPLAY_AVATAR_COLORS = [
  '#0068B8',
  '#C8102E',
  '#53833A',
  '#D97706',
  '#6D28D9',
  '#0F766E',
] as const;

export interface BranchingChoiceLike {
  level: ScenarioChoiceLevel;
  nextStep: number | 'end';
}

export interface BranchingStepLike<
  C extends BranchingChoiceLike = BranchingChoiceLike,
> {
  choices: C[];
}

export function normalizeScenarioChoiceLevel(raw: unknown): ScenarioChoiceLevel {
  if (raw === 'correct' || raw === 'best') return 'correct';
  return 'wrong';
}

export function isStepSpeakAloudEnabled(
  cardType: 'scenario' | 'roleplay',
  step?: { speakAloud?: boolean },
): boolean {
  if (typeof step?.speakAloud === 'boolean') return step.speakAloud;
  return cardType === 'roleplay';
}

/**
 * Migrates legacy 3-level scenario/roleplay choices to 2 levels:
 * - 'best' -> 'correct'
 * - 'acceptable' -> 'wrong' (counted for trainer notice)
 * - any other non-'correct' value -> 'wrong'
 */
export function normalizeLessonScenarioLevels(lesson: LessonContent): {
  lesson: LessonContent;
  changed: boolean;
  acceptableConvertedCount: number;
} {
  let changed = false;
  let acceptableConvertedCount = 0;

  const nextCards = lesson.cards.map((card) => {
    if (card.type !== 'scenario' && card.type !== 'roleplay') return card;

    let cardChanged = false;
    const nextSteps = (card.steps ?? []).map((step) => {
      let stepChanged = false;
      const nextChoices = (step.choices ?? []).map((choice) => {
        const rawLevel = choice.level as unknown as string;
        if (rawLevel === 'correct' || rawLevel === 'wrong') {
          return choice;
        }
        stepChanged = true;
        cardChanged = true;
        changed = true;
        if (rawLevel === 'acceptable') {
          acceptableConvertedCount += 1;
          return { ...choice, level: 'wrong' as ScenarioChoiceLevel };
        }
        return {
          ...choice,
          level: normalizeScenarioChoiceLevel(rawLevel),
        };
      });
      return stepChanged ? { ...step, choices: nextChoices } : step;
    });

    if (!cardChanged) return card;
    return { ...card, steps: nextSteps } as typeof card;
  });

  return {
    lesson: changed ? { ...lesson, cards: nextCards } : lesson,
    changed,
    acceptableConvertedCount,
  };
}

/** Validates that `order` is a permutation of 0..choiceCount-1; otherwise returns identity order. */
export function getValidChoiceOrder(
  choiceCount: number,
  order?: readonly number[],
): number[] {
  const identity = Array.from({ length: choiceCount }, (_, i) => i);
  if (!Array.isArray(order) || order.length !== choiceCount) return identity;
  const seen = new Set<number>();
  for (const idx of order) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= choiceCount || seen.has(idx)) {
      return identity;
    }
    seen.add(idx);
  }
  return [...order];
}

function normalizeForSimilarity(raw: string): string {
  return stripRichTextMarkers(raw)
    .toLocaleLowerCase('vi-VN')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns true if `sampleAnswer` is identical or nearly identical in wording
 * to any 'correct' choice in the step (warns trainer in Editor to avoid spoiling/duplicating).
 */
export function isSampleAnswerTooSimilarToCorrect(
  sampleAnswer: string | undefined,
  choices: ReadonlyArray<{ text: string; level: ScenarioChoiceLevel }>,
): boolean {
  const normSample = normalizeForSimilarity(sampleAnswer ?? '');
  if (normSample.length < 6) return false;
  const sampleTokens = normSample.split(' ').filter(Boolean);

  for (const ch of choices) {
    if (normalizeScenarioChoiceLevel(ch.level) !== 'correct') continue;
    const normChoice = normalizeForSimilarity(ch.text ?? '');
    if (normChoice.length < 6) continue;

    if (normSample === normChoice) return true;

    const minLen = Math.min(normSample.length, normChoice.length);
    const maxLen = Math.max(normSample.length, normChoice.length);
    if (
      (normSample.includes(normChoice) || normChoice.includes(normSample)) &&
      minLen / maxLen >= 0.72
    ) {
      return true;
    }

    const choiceTokens = normChoice.split(' ').filter(Boolean);
    if (sampleTokens.length >= 4 && choiceTokens.length >= 4) {
      const counts = new Map<string, number>();
      for (const t of sampleTokens) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
      let overlap = 0;
      for (const t of choiceTokens) {
        const c = counts.get(t) ?? 0;
        if (c > 0) {
          overlap += 1;
          counts.set(t, c - 1);
        }
      }
      const dice = (2 * overlap) / (sampleTokens.length + choiceTokens.length);
      if (dice >= 0.78) return true;
    }
  }

  return false;
}

export function getRoleplayInitials(name: string): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'NV';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toLocaleUpperCase('vi-VN');
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase('vi-VN');
}

export function getScenarioLevelRatio(level: ScenarioChoiceLevel): number {
  return normalizeScenarioChoiceLevel(level) === 'correct' ? 1 : 0;
}

export function getScenarioLevelLabel(level: ScenarioChoiceLevel): string {
  return normalizeScenarioChoiceLevel(level) === 'correct' ? 'Đúng' : 'Sai';
}

export function getScenarioLevelShortLabel(level: ScenarioChoiceLevel): string {
  return normalizeScenarioChoiceLevel(level) === 'correct' ? 'Đúng' : 'Sai';
}

export function computeBranchingCorrectStats(
  card: ScenarioCardData | RoleplayCardData,
  path: ScenarioPathEntry[],
): { correctCount: number; visitedCount: number; rawPercent: number } {
  let correctCount = 0;
  let visitedCount = 0;

  for (const entry of path) {
    const choice = card.steps[entry.stepIndex]?.choices[entry.choiceIndex];
    if (choice) {
      visitedCount += 1;
      if (normalizeScenarioChoiceLevel(choice.level) === 'correct') {
        correctCount += 1;
      }
    }
  }

  const rawPercent =
    visitedCount > 0 ? Math.round((correctCount / visitedCount) * 100) : 0;
  return { correctCount, visitedCount, rawPercent };
}

/**
 * Scoring formula:
 * scorePercent = Math.round((số bước chọn Đúng / số bước đã đi) * 100)
 * Legacy satisfaction fields on roleplay cards are ignored.
 */
export function computeScenarioScore(
  card: ScenarioCardData | RoleplayCardData,
  path: ScenarioPathEntry[],
): { scoreRatio: number; pointsEarned: number; maxPoints: number } {
  const maxPoints = card.points ?? 1;
  const { visitedCount, rawPercent } = computeBranchingCorrectStats(card, path);

  if (visitedCount === 0) {
    return { scoreRatio: 0, pointsEarned: 0, maxPoints };
  }

  const scoreRatio = rawPercent / 100;
  const pointsEarned = Math.round(maxPoints * scoreRatio * 100) / 100;
  return { scoreRatio, pointsEarned, maxPoints };
}

export function buildScenarioAnswerState(
  card: ScenarioCardData | RoleplayCardData,
  path: ScenarioPathEntry[],
  completed: boolean,
): ScenarioAnswerState {
  const enrichedPath: ScenarioPathEntry[] = path.map((entry) => {
    const choice = card.steps[entry.stepIndex]?.choices[entry.choiceIndex];
    const result: ScenarioChoiceLevel = choice
      ? normalizeScenarioChoiceLevel(choice.level)
      : entry.result === 'correct'
        ? 'correct'
        : 'wrong';
    return {
      stepIndex: entry.stepIndex,
      choiceIndex: entry.choiceIndex,
      result,
    };
  });
  const { scoreRatio, pointsEarned, maxPoints } = computeScenarioScore(
    card,
    enrichedPath,
  );
  return {
    path: enrichedPath,
    completed,
    scoreRatio,
    pointsEarned,
    maxPoints,
  };
}

export function resolveNextScenarioStep(
  steps: readonly BranchingStepLike[],
  nextStep: number | 'end',
  visitedStepIndices: Set<number>,
): number | 'end' {
  if (nextStep === 'end') return 'end';
  if (
    !Number.isInteger(nextStep) ||
    nextStep < 0 ||
    nextStep >= steps.length ||
    visitedStepIndices.has(nextStep)
  ) {
    return 'end';
  }
  return nextStep;
}

export interface ScenarioGraphAnalysis {
  unreachableSteps: number[]; // 0-based indices unreachable from step 0
  hasCycle: boolean;
  cycleSteps: number[]; // sorted 0-based indices involved in a cycle
  invalidTargets: Array<{ stepIndex: number; choiceIndex: number }>;
  invalidCorrectCountSteps: Array<{ stepIndex: number; correctCount: number }>;
}

export function analyzeScenarioGraph(
  steps: readonly BranchingStepLike[],
): ScenarioGraphAnalysis {
  const n = steps.length;
  const invalidTargets: Array<{ stepIndex: number; choiceIndex: number }> = [];
  const invalidCorrectCountSteps: Array<{
    stepIndex: number;
    correctCount: number;
  }> = [];

  if (n === 0) {
    return {
      unreachableSteps: [],
      hasCycle: false,
      cycleSteps: [],
      invalidTargets,
      invalidCorrectCountSteps,
    };
  }

  // Adjacency list + validate targets & correct choice counts
  const adj: number[][] = Array.from({ length: n }, () => []);
  steps.forEach((step, sIdx) => {
    const seenEdge = new Set<number>();
    let correctCount = 0;
    step.choices.forEach((choice, cIdx) => {
      if (normalizeScenarioChoiceLevel(choice.level) === 'correct') {
        correctCount += 1;
      }
      if (choice.nextStep === 'end') return;
      if (
        !Number.isInteger(choice.nextStep) ||
        choice.nextStep < 0 ||
        choice.nextStep >= n
      ) {
        invalidTargets.push({ stepIndex: sIdx, choiceIndex: cIdx });
        return;
      }
      if (!seenEdge.has(choice.nextStep)) {
        seenEdge.add(choice.nextStep);
        adj[sIdx].push(choice.nextStep);
      }
    });
    if (correctCount !== 1) {
      invalidCorrectCountSteps.push({ stepIndex: sIdx, correctCount });
    }
  });

  // BFS from step 0 for reachability
  const reachable = new Set<number>([0]);
  const queue: number[] = [0];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nxt of adj[cur]) {
      if (!reachable.has(nxt)) {
        reachable.add(nxt);
        queue.push(nxt);
      }
    }
  }
  const unreachableSteps: number[] = [];
  for (let i = 1; i < n; i++) {
    if (!reachable.has(i)) unreachableSteps.push(i);
  }

  // 3-color DFS for cycle detection (includes self-loops)
  const color = new Array<number>(n).fill(0); // 0=unvisited, 1=visiting, 2=done
  const stack: number[] = [];
  const cycleSet = new Set<number>();

  const dfs = (u: number) => {
    color[u] = 1;
    stack.push(u);
    for (const v of adj[u]) {
      if (color[v] === 1) {
        const startIdx = stack.indexOf(v);
        if (startIdx >= 0) {
          for (let k = startIdx; k < stack.length; k++) {
            cycleSet.add(stack[k]);
          }
        }
      } else if (color[v] === 0) {
        dfs(v);
      }
    }
    stack.pop();
    color[u] = 2;
  };

  for (let i = 0; i < n; i++) {
    if (color[i] === 0) dfs(i);
  }

  const cycleSteps = Array.from(cycleSet).sort((a, b) => a - b);

  return {
    unreachableSteps,
    hasCycle: cycleSteps.length > 0,
    cycleSteps,
    invalidTargets,
    invalidCorrectCountSteps,
  };
}

/**
 * Finds the highest-correct-rate acyclic path starting from step 0.
 * Since a scenario/roleplay has at most 5 steps, bounded DFS is instant and exact.
 */
export function findBestScenarioPath(
  steps: readonly BranchingStepLike[],
): ScenarioPathEntry[] {
  if (steps.length === 0) return [];

  let bestPath: ScenarioPathEntry[] = [];
  let bestAvg = -1;

  const dfs = (
    stepIdx: number,
    visited: Set<number>,
    accPath: ScenarioPathEntry[],
    accSum: number,
  ) => {
    const step = steps[stepIdx];
    if (!step || step.choices.length === 0) return;

    step.choices.forEach((choice, cIdx) => {
      const normalized = normalizeScenarioChoiceLevel(choice.level);
      const ratio = normalized === 'correct' ? 1 : 0;
      const nextPath: ScenarioPathEntry[] = [
        ...accPath,
        { stepIndex: stepIdx, choiceIndex: cIdx, result: normalized },
      ];
      const nextSum = accSum + ratio;
      const nextVisited = new Set(visited);
      nextVisited.add(stepIdx);

      const resolved = resolveNextScenarioStep(steps, choice.nextStep, nextVisited);
      if (resolved === 'end') {
        const avg = nextSum / nextPath.length;
        if (
          avg > bestAvg ||
          (avg === bestAvg && nextPath.length > bestPath.length)
        ) {
          bestAvg = avg;
          bestPath = nextPath;
        }
      } else {
        dfs(resolved, nextVisited, nextPath, nextSum);
      }
    });
  };

  dfs(0, new Set(), [], 0);
  return bestPath;
}

/** Remap nextStep references when swapping steps i and j in Editor */
export function swapScenarioSteps<
  C extends BranchingChoiceLike,
  S extends BranchingStepLike<C>,
>(steps: S[], i: number, j: number): S[] {
  if (i === j || i < 0 || j < 0 || i >= steps.length || j >= steps.length) {
    return steps;
  }
  const swapped = [...steps];
  [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
  return swapped.map((step) => ({
    ...step,
    choices: step.choices.map((choice) => {
      if (choice.nextStep === 'end') return choice;
      if (choice.nextStep === i) return { ...choice, nextStep: j };
      if (choice.nextStep === j) return { ...choice, nextStep: i };
      return choice;
    }),
  }));
}

/** Remap nextStep references when deleting step at removeIdx in Editor */
export function removeScenarioStep<
  C extends BranchingChoiceLike,
  S extends BranchingStepLike<C>,
>(steps: S[], removeIdx: number): S[] {
  if (steps.length <= 1 || removeIdx < 0 || removeIdx >= steps.length) {
    return steps;
  }
  return steps
    .filter((_, idx) => idx !== removeIdx)
    .map((step) => ({
      ...step,
      choices: step.choices.map((choice) => {
        if (choice.nextStep === 'end') return choice;
        if (choice.nextStep === removeIdx) return { ...choice, nextStep: 'end' };
        if (choice.nextStep > removeIdx) {
          return { ...choice, nextStep: choice.nextStep - 1 };
        }
        return choice;
      }),
    }));
}
