import { FontSizePreset } from '../types/lesson';

export const FONT_SIZE_OPTIONS: Array<{
  value: FontSizePreset;
  label: string;
  px: number;
}> = [
  { value: 'sm', label: 'Nhỏ', px: 15 },
  { value: 'md', label: 'Vừa', px: 17 },
  { value: 'lg', label: 'Lớn', px: 19 },
  { value: 'xl', label: 'Rất lớn', px: 22 },
];

export const FONT_SIZE_BASE_PX: Record<FontSizePreset, number> = {
  sm: 15,
  md: 17,
  lg: 19,
  xl: 22,
};

// 3 learner zoom levels in Player top bar: 0 (A−), 1 (Chuẩn), 2 (A+)
export type PlayerZoomLevel = 0 | 1 | 2;

export const PLAYER_ZOOM_MULTIPLIERS: Record<PlayerZoomLevel, number> = {
  0: 0.88,
  1: 1,
  2: 1.15,
};

export const PLAYER_ZOOM_LABELS: Record<PlayerZoomLevel, string> = {
  0: 'Nhỏ hơn',
  1: 'Mặc định',
  2: 'Lớn hơn',
};

const PLAYER_ZOOM_STORAGE_KEY = 'mm_player_font_zoom';

export function isValidFontSizePreset(value: unknown): value is FontSizePreset {
  return value === 'sm' || value === 'md' || value === 'lg' || value === 'xl';
}

export function loadPlayerZoomLevel(): PlayerZoomLevel {
  try {
    const raw = window.localStorage.getItem(PLAYER_ZOOM_STORAGE_KEY);
    if (raw === '0') return 0;
    if (raw === '2') return 2;
    return 1;
  } catch {
    return 1;
  }
}

export function savePlayerZoomLevel(level: PlayerZoomLevel): void {
  try {
    window.localStorage.setItem(PLAYER_ZOOM_STORAGE_KEY, String(level));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export const MIN_BODY_FONT_SIZE_PX = 15;

export function resolveCardBodyFontSizePx(
  lessonDefault?: FontSizePreset,
  cardOverride?: FontSizePreset,
  zoomLevel: PlayerZoomLevel = 1,
): number {
  const preset: FontSizePreset = isValidFontSizePreset(cardOverride)
    ? cardOverride
    : isValidFontSizePreset(lessonDefault)
      ? lessonDefault
      : 'md';
  const basePx = FONT_SIZE_BASE_PX[preset];
  const multiplier = PLAYER_ZOOM_MULTIPLIERS[zoomLevel] ?? 1;
  const scaled = Math.round(basePx * multiplier * 100) / 100;
  return Math.max(MIN_BODY_FONT_SIZE_PX, scaled);
}
