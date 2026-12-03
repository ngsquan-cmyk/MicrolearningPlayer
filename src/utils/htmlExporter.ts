import { LessonCard, LessonContent, MediaAssetMeta } from '../types/lesson';
import { StoredAssetRecord } from './editorStorage';

const HTML_SHELL_OVERHEAD_BYTES = 600 * 1024;

function collectReferencedMediaPaths(cards: LessonCard[]): string[] {
  const paths = new Set<string>();
  for (const card of cards) {
    if (card.hidden) continue;
    if (card.type === 'title' && card.image) paths.add(card.image);
    if (card.type === 'text_image' && card.image) paths.add(card.image);
    if (card.type === 'video') {
      if (card.src) paths.add(card.src);
      if (card.poster) paths.add(card.poster);
    }
  }
  return Array.from(paths);
}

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

export async function exportLessonOfflineHtml(
  lesson: LessonContent,
  assets: Record<string, StoredAssetRecord>,
): Promise<{ fileName: string; totalBytes: number }> {
  const indexRes = await fetch('./index.html', { cache: 'no-store' });
  if (!indexRes.ok) {
    throw new Error('Không thể đọc tệp Player (index.html) để xuất HTML.');
  }

  let indexHtml = await indexRes.text();
  if (
    indexHtml.includes('/src/main.tsx') ||
    indexHtml.includes('@vite/client')
  ) {
    throw new Error(
      'Không thể xuất từ bản xem thử. Hãy mở app bằng link Vercel (bản đã build), dùng Mở dự án để nạp bài, rồi xuất lại.',
    );
  }

  const visibleCards = lesson.cards.filter((c) => !c.hidden);
  const referencedMedia = collectReferencedMediaPaths(visibleCards);
  const mediaDataUrls: Record<string, string> = {};

  for (const relPath of referencedMedia) {
    let mediaBlob: Blob | null = assets[relPath]?.blob ?? null;

    if (!mediaBlob && lesson.id === 'MM-KM-001') {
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

    mediaDataUrls[relPath] = await blobToDataUrl(mediaBlob);
  }

  const embeddedCards: LessonCard[] = visibleCards.map((card) => {
    if (card.type === 'title' && card.image && mediaDataUrls[card.image]) {
      return { ...card, image: mediaDataUrls[card.image] };
    }
    if (card.type === 'text_image' && card.image && mediaDataUrls[card.image]) {
      return { ...card, image: mediaDataUrls[card.image] };
    }
    if (card.type === 'video') {
      return {
        ...card,
        src: card.src && mediaDataUrls[card.src] ? mediaDataUrls[card.src] : card.src,
        poster:
          card.poster && mediaDataUrls[card.poster]
            ? mediaDataUrls[card.poster]
            : card.poster,
      };
    }
    return card;
  });

  const exportLesson: LessonContent = {
    ...lesson,
    cards: embeddedCards,
  };

  // Escape `<` so JSON string values like `</script>` cannot terminate the inline script tag
  const safeCourseJson = JSON.stringify(exportLesson).replace(/</g, '\\u003c');

  // Remove external scorm-api.js and content.js script tags for standalone single-file HTML
  indexHtml = indexHtml.replace(
    /\s*<script[^>]*src=["']\.\/scorm-api\.js["'][^>]*><\/script>/gi,
    '',
  );
  indexHtml = indexHtml.replace(
    /\s*<script[^>]*src=["']\.\/content\.js["'][^>]*><\/script>/gi,
    '',
  );

  const flagsScript =
    '<script>window.__MM_PLAYER_ONLY__=true;window.__MM_HTML_MODE__=true;</script>';
  const courseScript = `<script>window.COURSE=${safeCourseJson};</script>`;

  if (/<head[^>]*>/i.test(indexHtml)) {
    indexHtml = indexHtml.replace(
      /<head([^>]*)>/i,
      (_match, attrs: string) =>
        `<head${attrs}>\n    ${flagsScript}\n    ${courseScript}`,
    );
  } else {
    indexHtml = `${flagsScript}\n${courseScript}\n${indexHtml}`;
  }

  const htmlBlob = new Blob([indexHtml], { type: 'text/html;charset=utf-8' });
  const fileName = `${exportLesson.id || 'course'}_offline.html`;
  const url = URL.createObjectURL(htmlBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);

  return { fileName, totalBytes: htmlBlob.size };
}
