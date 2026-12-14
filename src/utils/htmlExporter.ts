import JSZip from 'jszip';
import { LessonCard, LessonContent, MediaAssetMeta } from '../types/lesson';
import { StoredAssetRecord } from './editorStorage';
import {
  PreparedExportBundle,
  collectReferencedMediaPaths,
  prepareLessonForExport,
  triggerBlobDownload,
} from './exportPreparation';
import { buildScormZipBlob, validateLessonForExport } from './scormExporter';
import { APP_VERSION_LABEL } from '../constants/appVersion';

const HTML_SHELL_OVERHEAD_BYTES = 550 * 1024;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Không thể chuyển đổi tệp media sang base64.'));
      }
    };
    reader.onerror = () => {
      reject(new Error('Không thể đọc tệp media để nhúng vào HTML.'));
    };
    reader.readAsDataURL(blob);
  });
}

export function estimateOfflineHtmlBytes(
  lesson: LessonContent,
  assetMetas: Record<string, MediaAssetMeta>,
  assets?: Record<string, StoredAssetRecord>,
): number {
  const visibleCards = lesson.cards.filter((c) => !c.hidden);
  const paths = collectReferencedMediaPaths(visibleCards);
  let base64MediaBytes = 0;

  for (const relPath of paths) {
    const rawSize =
      assets?.[relPath]?.blob?.size ?? assetMetas[relPath]?.sizeBytes ?? 0;
    base64MediaBytes += Math.ceil((rawSize * 4) / 3) + 64;
  }

  return HTML_SHELL_OVERHEAD_BYTES + base64MediaBytes;
}

export async function buildOfflineHtmlBlob(
  prepared: PreparedExportBundle,
): Promise<{ blob: Blob; fileName: string; totalBytes: number }> {
  const mediaDataUrls: Record<string, string> = {};

  for (const relPath of prepared.referencedMedia) {
    mediaDataUrls[relPath] = await blobToDataUrl(prepared.mediaBlobs[relPath]);
  }

  const embeddedCards: LessonCard[] = prepared.exportLesson.cards.map((card) => {
    if (card.type === 'title' && card.image && mediaDataUrls[card.image]) {
      return { ...card, image: mediaDataUrls[card.image] };
    }
    if (card.type === 'text_image' && card.image && mediaDataUrls[card.image]) {
      return { ...card, image: mediaDataUrls[card.image] };
    }
    if (card.type === 'hotspot' && card.image && mediaDataUrls[card.image]) {
      return { ...card, image: mediaDataUrls[card.image] };
    }
    if (card.type === 'categorize') {
      return {
        ...card,
        items: (card.items ?? []).map((item) =>
          item.image && mediaDataUrls[item.image]
            ? { ...item, image: mediaDataUrls[item.image] }
            : item,
        ),
      };
    }
    if (card.type === 'video') {
      return {
        ...card,
        src:
          card.src && mediaDataUrls[card.src] ? mediaDataUrls[card.src] : card.src,
        poster:
          card.poster && mediaDataUrls[card.poster]
            ? mediaDataUrls[card.poster]
            : card.poster,
      };
    }
    if (card.type === 'scenario') {
      return {
        ...card,
        steps: card.steps.map((step) =>
          step.image && mediaDataUrls[step.image]
            ? { ...step, image: mediaDataUrls[step.image] }
            : step,
        ),
      };
    }
    if (card.type === 'roleplay') {
      const avatar = card.character?.avatar;
      return avatar && mediaDataUrls[avatar]
        ? {
            ...card,
            character: { ...card.character, avatar: mediaDataUrls[avatar] },
          }
        : card;
    }
    return card;
  });

  const embeddedLesson: LessonContent = {
    ...prepared.exportLesson,
    cards: embeddedCards,
  };

  // Escape `<` so JSON string values like `</script>` cannot terminate the inline script tag
  const safeCourseJson = JSON.stringify(embeddedLesson).replace(/</g, '\\u003c');

  // Remove external scorm-api.js and content.js script tags for standalone single-file HTML
  let html = prepared.playerHtml.replace(
    /\s*<script[^>]*src=["']\.\/scorm-api\.js["'][^>]*><\/script>/gi,
    '',
  );
  html = html.replace(
    /\s*<script[^>]*src=["']\.\/content\.js["'][^>]*><\/script>/gi,
    '',
  );

  const appVersionMeta = `<meta name="app-version" content="${APP_VERSION_LABEL}" />`;
  const flagsScript = '<script>window.__MM_HTML_MODE__=true;</script>';
  const courseScript = `<script>window.COURSE=${safeCourseJson};</script>`;

  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(
      /<head([^>]*)>/i,
      (_match, attrs: string) =>
        `<head${attrs}>\n    ${appVersionMeta}\n    ${flagsScript}\n    ${courseScript}`,
    );
  } else {
    html = `${appVersionMeta}\n${flagsScript}\n${courseScript}\n${html}`;
  }

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  return {
    blob,
    fileName: prepared.fileNames.offlineHtml,
    totalBytes: blob.size,
  };
}

export async function exportLessonOfflineHtml(
  lesson: LessonContent,
  assetMetas: Record<string, MediaAssetMeta>,
  assets: Record<string, StoredAssetRecord>,
  lastExportHash?: string,
): Promise<{
  fileName: string;
  totalBytes: number;
  version: number;
  exportedAt: string;
  exportHash: string;
  versionUnchanged: boolean;
  versionedLesson: LessonContent;
}> {
  const prepared = await prepareLessonForExport(
    lesson,
    assetMetas,
    assets,
    validateLessonForExport,
    lastExportHash,
  );
  const { blob, fileName, totalBytes } = await buildOfflineHtmlBlob(prepared);
  triggerBlobDownload(blob, fileName);

  return {
    fileName,
    totalBytes,
    version: prepared.version,
    exportedAt: prepared.exportedAt,
    exportHash: prepared.exportHash,
    versionUnchanged: prepared.versionUnchanged,
    versionedLesson: prepared.versionedLesson,
  };
}

export async function exportLessonBothZip(
  lesson: LessonContent,
  assetMetas: Record<string, MediaAssetMeta>,
  assets: Record<string, StoredAssetRecord>,
  lastExportHash?: string,
): Promise<{
  fileName: string;
  scormFileName: string;
  htmlFileName: string;
  totalBytes: number;
  version: number;
  exportedAt: string;
  exportHash: string;
  versionUnchanged: boolean;
  versionedLesson: LessonContent;
}> {
  const prepared = await prepareLessonForExport(
    lesson,
    assetMetas,
    assets,
    validateLessonForExport,
    lastExportHash,
  );

  const [scormResult, htmlResult] = await Promise.all([
    buildScormZipBlob(prepared),
    buildOfflineHtmlBlob(prepared),
  ]);

  const bundleZip = new JSZip();
  bundleZip.file(scormResult.fileName, scormResult.blob, {
    createFolders: false,
    compression: 'STORE',
  });
  bundleZip.file(htmlResult.fileName, htmlResult.blob, {
    createFolders: false,
    compression: 'DEFLATE',
  });

  const bundleBlob = await bundleZip.generateAsync({ type: 'blob' });
  const fileName = prepared.fileNames.combinedZip;
  triggerBlobDownload(bundleBlob, fileName);

  return {
    fileName,
    scormFileName: scormResult.fileName,
    htmlFileName: htmlResult.fileName,
    totalBytes: bundleBlob.size,
    version: prepared.version,
    exportedAt: prepared.exportedAt,
    exportHash: prepared.exportHash,
    versionUnchanged: prepared.versionUnchanged,
    versionedLesson: prepared.versionedLesson,
  };
}
