import { LessonCard, LessonContent, MediaAssetMeta } from '../types/lesson';
import { StoredAssetRecord } from './editorStorage';
import { filterVisibleCategorizeCard } from './categorizeUtils';

export interface ExportFileNames {
  scormZip: string;
  offlineHtml: string;
  combinedZip: string;
}

export interface ExportVersionInfo {
  version: number;
  isUnchanged: boolean;
  currentHash: string;
  label: string;
}

export interface PreparedExportBundle {
  version: number;
  exportedAt: string;
  exportHash: string;
  versionUnchanged: boolean;
  /** Full lesson (including hidden cards) stamped with version & export date for saving back to the project. */
  versionedLesson: LessonContent;
  /** Visible-cards-only lesson stamped with version & export date, ready to be packaged. */
  exportLesson: LessonContent;
  contentJsonStr: string;
  contentJsStr: string;
  playerHtml: string;
  referencedMedia: string[];
  mediaBlobs: Record<string, Blob>;
  fileNames: ExportFileNames;
}

export interface ExportValidationIssueLike {
  severity: 'error' | 'warning';
  message: string;
}

export function collectReferencedMediaPaths(cards: LessonCard[]): string[] {
  const paths = new Set<string>();
  for (const card of cards) {
    if (card.hidden) continue;
    if (card.type === 'title' && card.image) paths.add(card.image);
    if (card.type === 'text_image' && card.image) paths.add(card.image);
    if (card.type === 'hotspot' && card.image) paths.add(card.image);
    if (card.type === 'categorize') {
      const visibleCard = filterVisibleCategorizeCard(card);
      for (const item of visibleCard.items) {
        if (item.image) paths.add(item.image);
      }
    }
    if (card.type === 'video') {
      if (card.src) paths.add(card.src);
      if (card.poster) paths.add(card.poster);
    }
    if (card.type === 'scenario') {
      for (const step of card.steps) {
        if (step.image) paths.add(step.image);
      }
    }
    if (card.type === 'roleplay' && card.character?.avatar) {
      paths.add(card.character.avatar);
    }
  }
  return Array.from(paths);
}

function collectAllMediaPaths(cards: LessonCard[]): string[] {
  const paths = new Set<string>();
  for (const card of cards) {
    if (card.type === 'title' && card.image) paths.add(card.image);
    if (card.type === 'text_image' && card.image) paths.add(card.image);
    if (card.type === 'hotspot' && card.image) paths.add(card.image);
    if (card.type === 'categorize') {
      for (const item of card.items ?? []) {
        if (item.image) paths.add(item.image);
      }
    }
    if (card.type === 'video') {
      if (card.src) paths.add(card.src);
      if (card.poster) paths.add(card.poster);
    }
    if (card.type === 'scenario') {
      for (const step of card.steps) {
        if (step.image) paths.add(step.image);
      }
    }
    if (card.type === 'roleplay' && card.character?.avatar) {
      paths.add(card.character.avatar);
    }
  }
  return Array.from(paths).sort();
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalStringify(item))).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`).join(',')}}`;
}

function hashString64Hex(input: string): string {
  // Dual independent 32-bit FNV-1a / Murmur-style mixers -> deterministic 16-char hex fingerprint
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i & 0xff) << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  h1 ^= h1 >>> 16;
  h1 = Math.imul(h1, 0x7feb352d);
  h1 ^= h1 >>> 15;
  h2 ^= h2 >>> 13;
  h2 = Math.imul(h2, 0xc2b2ae35);
  h2 ^= h2 >>> 16;
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Computes a deterministic content fingerprint covering lesson metadata,
 * settings, cards, and referenced media assets (excluding version & exportedAt).
 */
export function computeLessonExportHash(
  lesson: LessonContent,
  assetMetas: Record<string, MediaAssetMeta>,
  assets?: Record<string, StoredAssetRecord>,
): string {
  const mediaPaths = collectAllMediaPaths(lesson.cards);
  const mediaSignature = mediaPaths.map((relPath) => {
    const meta = assetMetas[relPath];
    const rec = assets?.[relPath];
    return {
      relPath,
      name: rec?.name ?? meta?.name ?? '',
      mimeType: rec?.blob?.type ?? rec?.mimeType ?? meta?.mimeType ?? '',
      sizeBytes: rec?.blob?.size ?? rec?.sizeBytes ?? meta?.sizeBytes ?? 0,
      width: rec?.width ?? meta?.width ?? null,
      height: rec?.height ?? meta?.height ?? null,
      durationSeconds: rec?.durationSeconds ?? meta?.durationSeconds ?? null,
      editParams: rec?.editParams ?? meta?.editParams ?? null,
    };
  });

  const payload = {
    id: lesson.id,
    title: lesson.title,
    description: lesson.description ?? '',
    estimatedMinutes: lesson.estimatedMinutes ?? null,
    settings: lesson.settings ?? {},
    theme: lesson.theme ?? {},
    cards: lesson.cards,
    media: mediaSignature,
  };

  return hashString64Hex(canonicalStringify(payload));
}

export function formatExportDate(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function getNextExportVersion(lesson: LessonContent): number {
  const current =
    typeof lesson.version === 'number' &&
    Number.isFinite(lesson.version) &&
    lesson.version >= 1
      ? Math.floor(lesson.version)
      : 0;
  return current + 1;
}

export function resolveExportVersionInfo(
  lesson: LessonContent,
  assetMetas: Record<string, MediaAssetMeta>,
  assets?: Record<string, StoredAssetRecord>,
  lastExportHash?: string,
): ExportVersionInfo {
  const currentHash = computeLessonExportHash(lesson, assetMetas, assets);
  const existingVersion =
    typeof lesson.version === 'number' &&
    Number.isFinite(lesson.version) &&
    lesson.version >= 1
      ? Math.floor(lesson.version)
      : 0;

  const isUnchanged =
    existingVersion >= 1 &&
    Boolean(lastExportHash) &&
    lastExportHash === currentHash;

  if (isUnchanged) {
    return {
      version: existingVersion,
      isUnchanged: true,
      currentHash,
      label: `Phiên bản v${existingVersion} (nội dung không đổi so với lần xuất trước)`,
    };
  }

  const nextVersion = existingVersion + 1;
  return {
    version: nextVersion,
    isUnchanged: false,
    currentHash,
    label: `Phiên bản mới v${nextVersion}`,
  };
}

export function buildExportFileNames(
  lessonId: string,
  version: number,
): ExportFileNames {
  const safeId = lessonId.trim() || 'course';
  return {
    scormZip: `${safeId}_v${version}_SCORM12.zip`,
    offlineHtml: `${safeId}_v${version}_offline.html`,
    combinedZip: `${safeId}_v${version}_SCORM_HTML.zip`,
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Shared preparation step used by SCORM export, Offline HTML export, and Export Both:
 * 1. Block export from dev/preview server.
 * 2. Run lesson validation (blocking on any error).
 * 3. Compare content hash against lastExportHash: keep v[n] if unchanged, else increment to v[n+1].
 * 4. Fetch standalone single-file player.html.
 * 5. Collect and validate all referenced media blobs from IndexedDB (fallback only for MM-KM-001 sample).
 */
export async function prepareLessonForExport(
  lesson: LessonContent,
  assetMetas: Record<string, MediaAssetMeta>,
  assets: Record<string, StoredAssetRecord>,
  validateFn: (
    lesson: LessonContent,
    assetMetas: Record<string, MediaAssetMeta>,
    assets: Record<string, StoredAssetRecord>,
  ) => ExportValidationIssueLike[],
  lastExportHash?: string,
): Promise<PreparedExportBundle> {
  if (import.meta.env.DEV) {
    throw new Error(
      'Không thể xuất từ bản xem thử. Hãy mở app bằng link Vercel (bản đã build), dùng Mở dự án để nạp bài, rồi xuất lại.',
    );
  }

  const blockingErrors = validateFn(lesson, assetMetas, assets).filter(
    (issue) => issue.severity === 'error',
  );
  if (blockingErrors.length > 0) {
    throw new Error(blockingErrors[0].message);
  }

  const playerRes = await fetch('./player.html', { cache: 'no-store' });
  if (!playerRes.ok) {
    throw new Error('Không thể đọc tệp Player riêng (player.html) để đóng gói.');
  }
  const playerHtml = await playerRes.text();

  const versionInfo = resolveExportVersionInfo(
    lesson,
    assetMetas,
    assets,
    lastExportHash,
  );
  const version = versionInfo.version;
  const exportedAt =
    versionInfo.isUnchanged && lesson.exportedAt
      ? lesson.exportedAt
      : formatExportDate();

  const versionedLesson: LessonContent = {
    ...lesson,
    version,
    exportedAt,
  };

  const visibleCards = lesson.cards
    .filter((c) => !c.hidden)
    .map((c) => (c.type === 'categorize' ? filterVisibleCategorizeCard(c) : c));
  const exportLesson: LessonContent = {
    ...versionedLesson,
    cards: visibleCards,
  };

  const referencedMedia = collectReferencedMediaPaths(visibleCards);
  const mediaBlobs: Record<string, Blob> = {};

  for (const relPath of referencedMedia) {
    let mediaBlob: Blob | null = assets[relPath]?.blob ?? null;

    if (!mediaBlob && exportLesson.id === 'MM-KM-001') {
      try {
        const res = await fetch(`./${relPath}`);
        if (res.ok) {
          const fetched = await res.blob();
          mediaBlob =
            relPath.toLowerCase().endsWith('.mp4') && fetched.type !== 'video/mp4'
              ? new Blob([fetched], { type: 'video/mp4' })
              : fetched;
        }
      } catch {
        mediaBlob = null;
      }
    }

    if (!mediaBlob) {
      throw new Error(
        `Thiếu tệp media trong IndexedDB: ${relPath}. Vui lòng tải lại.`,
      );
    }

    if (
      relPath.toLowerCase().endsWith('.mp4') &&
      mediaBlob.type !== 'video/mp4'
    ) {
      throw new Error(`Tệp video ${relPath} không có kiểu video/mp4.`);
    }

    mediaBlobs[relPath] = mediaBlob;
  }

  const contentJsonStr = JSON.stringify(exportLesson, null, 2);
  const contentJsStr = `window.COURSE = ${contentJsonStr};\n`;
  const fileNames = buildExportFileNames(exportLesson.id, version);

  return {
    version,
    exportedAt,
    exportHash: versionInfo.currentHash,
    versionUnchanged: versionInfo.isUnchanged,
    versionedLesson,
    exportLesson,
    contentJsonStr,
    contentJsStr,
    playerHtml,
    referencedMedia,
    mediaBlobs,
    fileNames,
  };
}
