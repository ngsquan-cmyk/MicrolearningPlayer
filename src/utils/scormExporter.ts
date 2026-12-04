import JSZip from 'jszip';
import { LessonCard, LessonContent, MediaAssetMeta } from '../types/lesson';
import { StoredAssetRecord } from './editorStorage';
import { validateGoogleFormUrl } from './htmlResultStorage';

export interface ExportValidationIssue {
  severity: 'error' | 'warning';
  cardIndex?: number;
  message: string;
}

const EXTERNAL_LINK_REGEX = /https?:\/\//i;
const DISALLOWED_STORE_TERM_REGEX = /(cửa\s*hàng|siêu\s*thị)/i;
const PLAYER_BASE_OVERHEAD_BYTES = 1024 * 1024; // ~1 MB for index.html + scripts + fonts

const TEMPLATE_PLACEHOLDER_TEXTS = new Set<string>([
  'bài học mới',
  'tiêu đề bài học',
  'mô tả ngắn đối tượng học viên',
  'mô tả ngắn về mục tiêu bài học',
  'tiêu đề nội dung',
  'nội dung trọng tâm',
  'nhập nội dung ngắn gọn, súc tích (tối đa khoảng 60 từ) để học viên dễ ghi nhớ ngay trên điện thoại.',
  'giải thích ngắn gọn ý chính của bài học để học viên dễ nắm bắt trên điện thoại.',
  'các ý chính cần nhớ',
  'ý chính thứ nhất',
  'ý chính thứ hai',
  'ý chính thứ ba',
  'ý mới',
  'thuật ngữ cần nhớ',
  'khái niệm mặt trước',
  'giải thích ngắn gọn ở mặt sau khi học viên chạm vào thẻ.',
  'thuật ngữ mới',
  'giải thích mặt sau',
  'quy trình thực hiện',
  'bước 1: chuẩn bị',
  'kiểm tra hàng hóa và tem giá.',
  'bước 2: thực hiện',
  'đặt sản phẩm đúng vị trí quy định.',
  'mô tả thao tác cần thực hiện.',
  'nhập câu hỏi kiểm tra kiến thức tại đây?',
  'nhập nội dung câu hỏi trắc nghiệm?',
  'lựa chọn a',
  'lựa chọn b',
  'lựa chọn c',
  'đáp án a',
  'đáp án b',
  'đáp án c',
  'đáp án 1',
  'đáp án 2',
  'đáp án 3',
  'đáp án 4',
  'lựa chọn 1',
  'lựa chọn 2',
  'lựa chọn 3',
  'giải thích ngắn gọn lý do đáp án đúng.',
  'giải thích lý do chọn đáp án đúng.',
  'chọn các thao tác đúng khi kiểm tra bảng giá?',
]);

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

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

export function calculateTotalPackageBytes(
  cards: LessonCard[],
  assetMetas: Record<string, MediaAssetMeta>,
): number {
  const referenced = collectReferencedMediaPaths(cards);
  let mediaBytes = 0;
  for (const relPath of referenced) {
    mediaBytes += assetMetas[relPath]?.sizeBytes ?? 0;
  }
  return mediaBytes + PLAYER_BASE_OVERHEAD_BYTES;
}

function containsExternalLink(value: unknown): boolean {
  if (typeof value === 'string') {
    return EXTERNAL_LINK_REGEX.test(value);
  }
  if (Array.isArray(value)) {
    return value.some(containsExternalLink);
  }
  if (value && typeof value === 'object') {
    return Object.values(value).some(containsExternalLink);
  }
  return false;
}

function collectCardTextValues(card: LessonCard): string[] {
  const texts: string[] = [];
  switch (card.type) {
    case 'title':
      if (card.title) texts.push(card.title);
      if (card.subtitle) texts.push(card.subtitle);
      break;
    case 'text_image':
      if (card.title) texts.push(card.title);
      if (card.body) texts.push(card.body);
      break;
    case 'list':
      if (card.title) texts.push(card.title);
      for (const item of card.items) {
        texts.push(typeof item === 'string' ? item : item.text);
      }
      break;
    case 'flip':
      if (card.title) texts.push(card.title);
      for (const pair of card.items) {
        texts.push(pair.front, pair.back);
      }
      break;
    case 'steps':
      if (card.title) texts.push(card.title);
      for (const step of card.steps) {
        texts.push(step.title, step.description);
      }
      break;
    case 'video':
      if (card.title) texts.push(card.title);
      break;
    case 'mcq':
      texts.push(card.question, ...card.options);
      if (card.explain) texts.push(card.explain);
      break;
    case 'mcq_multi':
      texts.push(card.question, ...card.options);
      if (card.explain) texts.push(card.explain);
      break;
    case 'summary':
      if (card.passText) texts.push(card.passText);
      if (card.failText) texts.push(card.failText);
      break;
  }
  return texts;
}

function findTemplatePlaceholderMatch(card: LessonCard): string | null {
  for (const raw of collectCardTextValues(card)) {
    const trimmed = raw.trim();
    if (trimmed && TEMPLATE_PLACEHOLDER_TEXTS.has(trimmed.toLowerCase())) {
      return trimmed;
    }
  }
  return null;
}

function containsDisallowedStoreTerm(card: LessonCard): boolean {
  return collectCardTextValues(card).some((t) =>
    DISALLOWED_STORE_TERM_REGEX.test(t),
  );
}

export function validateLessonForExport(
  lesson: LessonContent,
  assetMetas: Record<string, MediaAssetMeta>,
  assets: Record<string, StoredAssetRecord>,
): ExportValidationIssue[] {
  const issues: ExportValidationIssue[] = [];
  const activeCards = lesson.cards
    .map((card, idx) => ({ card, idx }))
    .filter(({ card }) => !card.hidden);

  if (!lesson.id.trim()) {
    issues.push({
      severity: 'error',
      message: 'Mã bài học chưa được nhập (ví dụ: MM-KM-001).',
    });
  }
  if (!lesson.title.trim()) {
    issues.push({
      severity: 'error',
      message: 'Tên bài học chưa được nhập.',
    });
  } else if (lesson.title.trim().toLowerCase() === 'bài học mới') {
    issues.push({
      severity: 'error',
      message:
        'Tên bài học vẫn còn chữ mẫu "Bài học mới", vui lòng đặt tên bài học thực tế.',
    });
  }

  if (
    DISALLOWED_STORE_TERM_REGEX.test(lesson.title) ||
    DISALLOWED_STORE_TERM_REGEX.test(lesson.description || '')
  ) {
    issues.push({
      severity: 'error',
      message:
        "Tên hoặc mô tả bài học: dùng 'Trung tâm MM' thay cho 'cửa hàng/siêu thị'.",
    });
  }

  const googleFormError = validateGoogleFormUrl(lesson.settings?.googleFormUrl);
  if (googleFormError) {
    issues.push({
      severity: 'error',
      message: `Cài đặt bài: ${googleFormError}`,
    });
  }

  if (activeCards.length === 0) {
    issues.push({
      severity: 'error',
      message: 'Bài học chưa có thẻ nào đang hiển thị.',
    });
  }

  const hasSummary = activeCards.some(({ card }) => card.type === 'summary');
  if (!hasSummary) {
    issues.push({
      severity: 'error',
      message: 'Bài học chưa có thẻ Tổng kết (summary).',
    });
  }

  // Non-blocking warning if Title card is not first
  if (activeCards.length > 0 && activeCards[0].card.type !== 'title') {
    issues.push({
      severity: 'warning',
      cardIndex: activeCards[0].idx,
      message:
        'Thẻ Tiêu đề chưa ở vị trí đầu tiên. Nên đặt thẻ Tiêu đề ở đầu bài học.',
    });
  }

  // Check ALL cards for disallowed store terms
  lesson.cards.forEach((card, idx) => {
    if (containsDisallowedStoreTerm(card)) {
      issues.push({
        severity: 'error',
        cardIndex: idx,
        message: `Thẻ ${idx + 1}: dùng 'Trung tâm MM' thay cho 'cửa hàng/siêu thị'`,
      });
    }
  });

  for (const { card, idx } of activeCards) {
    const label = `Thẻ ${idx + 1}`;

    if (containsExternalLink(card)) {
      issues.push({
        severity: 'error',
        cardIndex: idx,
        message: `${label}: Còn chứa đường dẫn ngoài (http/https). Vui lòng xóa link ngoài.`,
      });
    }

    const placeholderMatch = findTemplatePlaceholderMatch(card);
    if (placeholderMatch) {
      issues.push({
        severity: 'error',
        cardIndex: idx,
        message: `${label}: Còn chữ mẫu mặc định ("${placeholderMatch}"), vui lòng nhập nội dung thực tế.`,
      });
    }

    if (card.type === 'title') {
      if (!card.title.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Tiêu đề): Chưa nhập tiêu đề.`,
        });
      }
      if (!card.image) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Tiêu đề): Thiếu ảnh nền.`,
        });
      } else if (!assets[card.image]?.blob) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label}: thiếu tệp video/ảnh, vui lòng tải lại`,
        });
      }
    }

    if (card.type === 'text_image') {
      if (!card.title.trim() || !card.body.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Chữ + ảnh): Chưa nhập đủ tiêu đề và nội dung.`,
        });
      }
      if (!card.image) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Chữ + ảnh): Thiếu hình ảnh minh họa.`,
        });
      } else if (!assets[card.image]?.blob) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label}: thiếu tệp video/ảnh, vui lòng tải lại`,
        });
      }
    }

    if (card.type === 'list') {
      if (!card.title.trim() || card.items.length < 2) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Danh sách): Cần tiêu đề và ít nhất 2 ý.`,
        });
      } else if (
        card.items.some((it) => !(typeof it === 'string' ? it : it.text).trim())
      ) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Danh sách): Có mục còn để trống chữ.`,
        });
      }
    }

    if (card.type === 'flip') {
      if (!card.title.trim() || card.items.length < 1) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Lật thẻ): Cần tiêu đề và ít nhất 1 cặp thẻ.`,
        });
      } else if (card.items.some((it) => !it.front.trim() || !it.back.trim())) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Lật thẻ): Có thẻ còn thiếu nội dung mặt trước hoặc mặt sau.`,
        });
      }
    }

    if (card.type === 'steps') {
      if (!card.title.trim() || card.steps.length < 2) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Các bước): Cần tiêu đề và 2–8 bước.`,
        });
      } else if (card.steps.some((s) => !s.title.trim())) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Các bước): Có bước chưa nhập tên bước.`,
        });
      }
    }

    if (card.type === 'video') {
      if (!card.title.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Video): Chưa nhập tiêu đề video.`,
        });
      }
      if (!card.src) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Video): Chưa chọn tệp video MP4.`,
        });
      } else {
        const stored = assets[card.src];
        if (!stored?.blob) {
          issues.push({
            severity: 'error',
            cardIndex: idx,
            message: `${label}: thiếu tệp video/ảnh, vui lòng tải lại`,
          });
        } else {
          const isMp4Path = card.src.toLowerCase().endsWith('.mp4');
          const isMp4Mime =
            stored.mimeType === 'video/mp4' && stored.blob.type === 'video/mp4';
          if (!isMp4Path || !isMp4Mime) {
            issues.push({
              severity: 'error',
              cardIndex: idx,
              message: `${label} (Video): Tệp video đưa vào gói phải có định dạng MP4 (video/mp4).`,
            });
          }
        }
      }
      if (card.poster && !assets[card.poster]?.blob) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label}: thiếu tệp video/ảnh, vui lòng tải lại`,
        });
      }
    }

    if (card.type === 'mcq') {
      if (!card.question.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Trắc nghiệm): Chưa nhập câu hỏi.`,
        });
      }
      if (card.options.length < 2 || card.options.some((o) => !o.trim())) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Trắc nghiệm): Cần 2–4 đáp án không để trống.`,
        });
      }
      if (card.answer < 0 || card.answer >= card.options.length) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Trắc nghiệm): Chưa chọn đáp án đúng.`,
        });
      }
    }

    if (card.type === 'mcq_multi') {
      if (!card.question.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Nhiều đáp án / Đúng–Sai): Chưa nhập câu hỏi.`,
        });
      }
      if (card.options.length < 2 || card.options.some((o) => !o.trim())) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Nhiều đáp án / Đúng–Sai): Có đáp án còn để trống.`,
        });
      }
      if (!card.answers || card.answers.length === 0) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Nhiều đáp án / Đúng–Sai): Chưa chọn ít nhất 1 đáp án đúng.`,
        });
      }
    }
  }

  const maxLimitMB = lesson.settings?.maxPackageMB ?? 50;
  const totalBytes = calculateTotalPackageBytes(lesson.cards, assetMetas);
  if (totalBytes > maxLimitMB * 1024 * 1024) {
    const actualMB = (totalBytes / (1024 * 1024)).toFixed(1);
    issues.push({
      severity: 'error',
      message: `Tổng dung lượng gói (${actualMB} MB) vượt giới hạn ${maxLimitMB} MB. Vui lòng nén lại video/ảnh trước khi xuất.`,
    });
  }

  return issues;
}

export async function exportLessonScormZip(
  lesson: LessonContent,
  assets: Record<string, StoredAssetRecord>,
): Promise<string> {
  if (import.meta.env.DEV) {
    throw new Error(
      'Không thể xuất từ bản xem thử. Hãy mở app bằng link Vercel (bản đã build), dùng Mở dự án để nạp bài, rồi xuất lại.',
    );
  }

  const zip = new JSZip();

  // Export only visible cards into SCORM content.json
  const exportLesson: LessonContent = {
    ...lesson,
    cards: lesson.cards.filter((c) => !c.hidden),
  };

  const contentJsonStr = JSON.stringify(exportLesson, null, 2);
  const contentJsStr = `window.COURSE = ${contentJsonStr};\n`;

  zip.file('content.json', contentJsonStr, {
    createFolders: false,
    compression: 'DEFLATE',
  });
  zip.file('content.js', contentJsStr, {
    createFolders: false,
    compression: 'DEFLATE',
  });

  // Include Player index.html and scorm-api.js from current build
  const [indexRes, scormRes] = await Promise.all([
    fetch('./index.html', { cache: 'no-store' }),
    fetch('./scorm-api.js', { cache: 'no-store' }),
  ]);

  if (!indexRes.ok || !scormRes.ok) {
    throw new Error('Không thể đọc tệp Player (index.html / scorm-api.js) để đóng gói.');
  }

  let indexHtml = await indexRes.text();

  const playerFlagScript = '<script>window.__MM_PLAYER_ONLY__=true</script>';
  if (/<head[^>]*>/i.test(indexHtml)) {
    indexHtml = indexHtml.replace(
      /<head([^>]*)>/i,
      (_match, attrs: string) => `<head${attrs}>\n    ${playerFlagScript}`,
    );
  } else {
    indexHtml = `${playerFlagScript}\n${indexHtml}`;
  }
  const scormJs = await scormRes.text();

  zip.file('index.html', indexHtml, {
    createFolders: false,
    compression: 'DEFLATE',
  });
  zip.file('scorm-api.js', scormJs, {
    createFolders: false,
    compression: 'DEFLATE',
  });

  const fileList = ['index.html', 'content.js', 'content.json', 'scorm-api.js'];

  // Add all referenced media assets strictly from IndexedDB (fallback only for MM-KM-001 sample)
  const referencedMedia = collectReferencedMediaPaths(exportLesson.cards);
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
      throw new Error(`Thiếu tệp media trong IndexedDB: ${relPath}. Vui lòng tải lại.`);
    }

    if (relPath.toLowerCase().endsWith('.mp4') && mediaBlob.type !== 'video/mp4') {
      throw new Error(`Tệp video ${relPath} không có kiểu video/mp4.`);
    }

    const isCompressedMedia = /\.(mp4|webp|jpg|jpeg|png)$/i.test(relPath);
    zip.file(relPath, mediaBlob, {
      createFolders: false,
      compression: isCompressedMedia ? 'STORE' : 'DEFLATE',
    });
    fileList.push(relPath);
  }

  const fileTags = fileList
    .map((href) => `      <file href="${escapeXml(href)}"/>`)
    .join('\n');

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${escapeXml(exportLesson.id)}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG1">
    <organization identifier="ORG1">
      <title>${escapeXml(exportLesson.title)}</title>
      <item identifier="ITEM1" identifierref="RES1">
        <title>${escapeXml(exportLesson.title)}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES1" type="webcontent" adlcp:scormtype="sco" href="index.html">
${fileTags}
    </resource>
  </resources>
</manifest>
`;

  zip.file('imsmanifest.xml', manifestXml, {
    createFolders: false,
    compression: 'DEFLATE',
  });

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const fileName = `${exportLesson.id || 'course'}_SCORM12.zip`;
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);

  return fileName;
}
