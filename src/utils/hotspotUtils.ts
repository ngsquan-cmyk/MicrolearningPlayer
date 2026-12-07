import {
  HotspotAnswerState,
  HotspotCardData,
  HotspotWrongTap,
  HotspotZone,
} from '../types/lesson';

export const MIN_HOTSPOT_ZONES = 1;
export const MAX_HOTSPOT_ZONES = 6;
export const DEFAULT_HOTSPOT_MAX_WRONG_TAPS = 3;
export const MIN_HOTSPOT_WRONG_TAPS = 1;
export const MAX_HOTSPOT_WRONG_TAPS = 10;
export const DEFAULT_HOTSPOT_RADIUS = 9; // % chiều rộng ảnh
export const MIN_HOTSPOT_RADIUS = 3;
export const MAX_HOTSPOT_RADIUS = 35;

export function roundPercent(value: number): number {
  return Math.round(value * 10) / 10;
}

export function clampHotspotCoord(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return roundPercent(Math.max(0, Math.min(100, value)));
}

export function clampHotspotRadius(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_HOTSPOT_RADIUS;
  return roundPercent(
    Math.max(MIN_HOTSPOT_RADIUS, Math.min(MAX_HOTSPOT_RADIUS, value)),
  );
}

export function getHotspotMaxWrongTaps(card: HotspotCardData): number {
  const raw = card.maxWrongTaps;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_HOTSPOT_MAX_WRONG_TAPS;
  }
  return Math.max(
    MIN_HOTSPOT_WRONG_TAPS,
    Math.min(MAX_HOTSPOT_WRONG_TAPS, Math.round(raw)),
  );
}

export function createHotspotZoneId(): string {
  return `hz_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Hit-tests a tap point (in % of image width & height) against circular hotspot zones.
 * `radius` is stored as % of image width so circles stay perfectly round on all viewports.
 * `aspectRatio` = renderedWidth / renderedHeight.
 *
 * Returns:
 * - `{ kind: 'hit', index }` if an unfound zone was hit (closest center if overlapping)
 * - `{ kind: 'already_found', index }` if only an already-found zone was hit
 * - `{ kind: 'miss' }` if outside all zones
 */
export function hitTestHotspotZones(
  tapXPercent: number,
  tapYPercent: number,
  aspectRatio: number,
  zones: HotspotZone[],
  foundIndices: number[],
):
  | { kind: 'hit'; index: number }
  | { kind: 'already_found'; index: number }
  | { kind: 'miss' } {
  const safeAspect =
    Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1;
  const foundSet = new Set(foundIndices);

  let bestUnfoundIdx = -1;
  let bestUnfoundDist = Infinity;
  let bestFoundIdx = -1;
  let bestFoundDist = Infinity;

  zones.forEach((zone, idx) => {
    const dx = tapXPercent - zone.x;
    const dy = (tapYPercent - zone.y) / safeAspect;
    const dist = Math.hypot(dx, dy);
    const radius = clampHotspotRadius(zone.radius);
    if (dist <= radius) {
      if (foundSet.has(idx)) {
        if (dist < bestFoundDist) {
          bestFoundDist = dist;
          bestFoundIdx = idx;
        }
      } else if (dist < bestUnfoundDist) {
        bestUnfoundDist = dist;
        bestUnfoundIdx = idx;
      }
    }
  });

  if (bestUnfoundIdx >= 0) {
    return { kind: 'hit', index: bestUnfoundIdx };
  }
  if (bestFoundIdx >= 0) {
    return { kind: 'already_found', index: bestFoundIdx };
  }
  return { kind: 'miss' };
}

export function evaluateHotspotAnswer(
  card: HotspotCardData,
  params: {
    foundIndices: number[];
    wrongTaps: number;
    wrongTapPoints?: HotspotWrongTap[];
    gaveUp?: boolean;
    completed?: boolean;
  },
): HotspotAnswerState {
  const totalCount = Array.isArray(card.zones) ? card.zones.length : 0;
  const maxWrong = getHotspotMaxWrongTaps(card);
  const maxPoints = card.points ?? 1;

  const uniqueFound: number[] = [];
  const seen = new Set<number>();
  for (const idx of params.foundIndices ?? []) {
    if (
      typeof idx === 'number' &&
      Number.isInteger(idx) &&
      idx >= 0 &&
      idx < totalCount &&
      !seen.has(idx)
    ) {
      seen.add(idx);
      uniqueFound.push(idx);
    }
  }

  const wrongTaps = Math.max(
    0,
    Math.min(maxWrong, Math.floor(Number(params.wrongTaps) || 0)),
  );
  const gaveUp = Boolean(params.gaveUp);
  const foundCount = uniqueFound.length;
  const allFound = totalCount > 0 && foundCount === totalCount;
  const outOfAttempts = wrongTaps >= maxWrong;
  const completed = Boolean(
    params.completed || allFound || outOfAttempts || gaveUp,
  );
  const isCorrect = allFound;

  // Điểm = số lỗi tìm được / tổng số lỗi × điểm thẻ
  const pointsEarned =
    completed && totalCount > 0
      ? Math.round((foundCount / totalCount) * maxPoints * 10000) / 10000
      : 0;

  return {
    foundIndices: uniqueFound,
    wrongTaps,
    ...(params.wrongTapPoints && params.wrongTapPoints.length > 0
      ? { wrongTapPoints: params.wrongTapPoints }
      : {}),
    ...(gaveUp ? { gaveUp: true } : {}),
    completed,
    foundCount,
    totalCount,
    isCorrect,
    pointsEarned,
    maxPoints,
  };
}
