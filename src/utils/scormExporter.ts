import JSZip from 'jszip';
import { LessonCard, LessonContent, MediaAssetMeta } from '../types/lesson';
import { StoredAssetRecord } from './editorStorage';
import { analyzeScenarioGraph } from './scenarioUtils';
import {
  MAX_CATEGORIZE_GROUPS,
  MAX_CATEGORIZE_ITEMS,
  MIN_CATEGORIZE_GROUPS,
  MIN_CATEGORIZE_ITEMS,
  filterVisibleCategorizeCard,
} from './categorizeUtils';
import { validateGoogleFormUrl } from './htmlResultStorage';
import { toSingleLineText } from './keepTogether';
import {
  PreparedExportBundle,
  collectReferencedMediaPaths,
  prepareLessonForExport,
  triggerBlobDownload,
} from './exportPreparation';

export interface ExportValidationIssue {
  severity: 'error' | 'warning';
  cardIndex?: number;
  message: string;
}

const EXTERNAL_LINK_REGEX = /https?:\/\//i;
const DISALLOWED_STORE_TERM_REGEX = /(cửa\s*hàng|siêu\s*thị)/i;
const PLAYER_BASE_OVERHEAD_BYTES = 800 * 1024; // standalone player.html + scripts + fonts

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
      if (card.optionFeedback) texts.push(...card.optionFeedback);
      if (card.explain) texts.push(card.explain);
      break;
    case 'mcq_multi':
      texts.push(card.question, ...card.options);
      if (card.explain) texts.push(card.explain);
      break;
    case 'open_question':
      texts.push(card.question, card.hint, ...card.criteria);
      break;
    case 'ordering':
      texts.push(card.question, ...card.items);
      if (card.explain) texts.push(card.explain);
      break;
    case 'hotspot':
      if (card.title) texts.push(card.title);
      if (card.instruction) texts.push(card.instruction);
      for (const z of card.zones ?? []) {
        if (z.name) texts.push(z.name);
        if (z.explain) texts.push(z.explain);
      }
      break;
    case 'categorize': {
      const visibleCard = filterVisibleCategorizeCard(card);
      if (visibleCard.question) texts.push(visibleCard.question);
      if (visibleCard.instruction) texts.push(visibleCard.instruction);
      for (const g of visibleCard.groups ?? []) {
        if (g) texts.push(g);
      }
      for (const item of visibleCard.items ?? []) {
        if (item.text) texts.push(item.text);
      }
      if (visibleCard.explain) texts.push(visibleCard.explain);
      break;
    }
    case 'numeric':
      if (card.question) texts.push(card.question);
      if (card.instruction) texts.push(card.instruction);
      if (card.unit) texts.push(card.unit);
      if (card.stepsExplain) texts.push(card.stepsExplain);
      break;
    case 'scenario':
      if (card.title) texts.push(card.title);
      for (const step of card.steps) {
        texts.push(step.situation);
        if (step.sampleAnswer) texts.push(step.sampleAnswer);
        if (step.keyPoints) texts.push(...step.keyPoints);
        for (const ch of step.choices) {
          texts.push(ch.text, ch.feedback);
        }
      }
      break;
    case 'roleplay':
      if (card.title) texts.push(card.title);
      if (card.character?.name) texts.push(card.character.name);
      if (card.character?.role) texts.push(card.character.role);
      for (const step of card.steps) {
        texts.push(step.situation);
        if (step.sampleAnswer) texts.push(step.sampleAnswer);
        if (step.keyPoints) texts.push(...step.keyPoints);
        for (const ch of step.choices) {
          texts.push(ch.text, ch.reply, ch.feedback);
        }
      }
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

    if (card.type === 'open_question') {
      if (!card.question.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Câu hỏi mở): Chưa nhập nội dung câu hỏi.`,
        });
      }
      if (!card.hint.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Câu hỏi mở): Chưa nhập gợi ý trả lời.`,
        });
      }
      if (
        !Array.isArray(card.criteria) ||
        card.criteria.length < 2 ||
        card.criteria.length > 4 ||
        card.criteria.some((c) => !c.trim())
      ) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Câu hỏi mở): Cần 2–4 tiêu chí tự kiểm tra và không để trống.`,
        });
      }
    }

    if (card.type === 'ordering') {
      if (!card.question.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Sắp xếp thứ tự): Chưa nhập đề bài.`,
        });
      }
      if (
        !Array.isArray(card.items) ||
        card.items.length < 3 ||
        card.items.length > 8 ||
        card.items.some((item) => !item.trim())
      ) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Sắp xếp thứ tự): Cần 3–8 bước và không để trống bước nào.`,
        });
      }
    }

    if (card.type === 'hotspot') {
      if (!card.title.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Tìm lỗi trên ảnh): Chưa nhập đề bài.`,
        });
      }
      if (!card.image || !card.image.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Tìm lỗi trên ảnh): Chưa tải ảnh kiểm tra lỗi.`,
        });
      }
      if (!Array.isArray(card.zones) || card.zones.length < 1 || card.zones.length > 6) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Tìm lỗi trên ảnh): Cần đặt từ 1 đến 6 vùng lỗi trên ảnh.`,
        });
      } else {
        card.zones.forEach((zone, zIdx) => {
          if (!zone.name.trim()) {
            issues.push({
              severity: 'error',
              cardIndex: idx,
              message: `${label} (Tìm lỗi trên ảnh): Vùng lỗi #${zIdx + 1} chưa nhập tên lỗi.`,
            });
          }
          if (!zone.explain.trim()) {
            issues.push({
              severity: 'warning',
              cardIndex: idx,
              message: `${label} (Tìm lỗi trên ảnh): Vùng lỗi #${zIdx + 1} nên có giải thích để học viên hiểu rõ.`,
            });
          }
        });
      }
    }

    if (card.type === 'categorize') {
      const visibleCard = filterVisibleCategorizeCard(card);
      const hasHiddenGroups =
        Array.isArray(card.groups) && visibleCard.groups.length < card.groups.length;
      if (!card.question.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Phân loại): Chưa nhập đề bài.`,
        });
      }
      if (
        !Array.isArray(card.groups) ||
        card.groups.length < MIN_CATEGORIZE_GROUPS ||
        card.groups.length > MAX_CATEGORIZE_GROUPS
      ) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Phân loại): Cần ${MIN_CATEGORIZE_GROUPS}–${MAX_CATEGORIZE_GROUPS} nhóm.`,
        });
      } else if (visibleCard.groups.length < MIN_CATEGORIZE_GROUPS) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Phân loại): Cần hiển thị ít nhất ${MIN_CATEGORIZE_GROUPS} nhóm cho học viên.`,
        });
      } else if (visibleCard.groups.some((g) => !g.trim())) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Phân loại): Không để trống tên nhóm đang hiển thị.`,
        });
      }
      if (!Array.isArray(card.items) || card.items.length > MAX_CATEGORIZE_ITEMS) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Phân loại): Cần từ ${MIN_CATEGORIZE_ITEMS} đến ${MAX_CATEGORIZE_ITEMS} mục để phân loại.`,
        });
      } else if (visibleCard.items.length < MIN_CATEGORIZE_ITEMS) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: hasHiddenGroups
            ? `${label} (Phân loại): Chỉ còn ${visibleCard.items.length} mục hiển thị sau khi ẩn nhóm (cần ít nhất ${MIN_CATEGORIZE_ITEMS} mục hiển thị).`
            : `${label} (Phân loại): Cần từ ${MIN_CATEGORIZE_ITEMS} đến ${MAX_CATEGORIZE_ITEMS} mục để phân loại.`,
        });
      } else {
        visibleCard.items.forEach((item, iIdx) => {
          if (!item.text.trim() && !item.image?.trim()) {
            issues.push({
              severity: 'error',
              cardIndex: idx,
              message: `${label} (Phân loại): Mục hiển thị #${iIdx + 1} cần có chữ hoặc ảnh.`,
            });
          }
          if (
            !Number.isInteger(item.groupIndex) ||
            item.groupIndex < 0 ||
            item.groupIndex >= visibleCard.groups.length
          ) {
            issues.push({
              severity: 'error',
              cardIndex: idx,
              message: `${label} (Phân loại): Mục hiển thị #${iIdx + 1} chưa chọn nhóm đúng hợp lệ.`,
            });
          }
        });
      }
    }

    if (card.type === 'numeric') {
      if (!card.question.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Tính nhanh): Chưa nhập câu hỏi.`,
        });
      }
      if (typeof card.answer !== 'number' || !Number.isFinite(card.answer)) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Tính nhanh): Đáp án số chưa hợp lệ.`,
        });
      }
      if (
        card.tolerance !== undefined &&
        (!Number.isFinite(card.tolerance) || card.tolerance < 0)
      ) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Tính nhanh): Sai số cho phép phải lớn hơn hoặc bằng 0.`,
        });
      }
    }

    if (card.type === 'scenario') {
      if (!card.title.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Tình huống): Chưa nhập tiêu đề tình huống.`,
        });
      }
      if (!Array.isArray(card.steps) || card.steps.length < 1 || card.steps.length > 5) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Tình huống): Cần từ 1 đến 5 bước.`,
        });
      } else {
        card.steps.forEach((step, sIdx) => {
          if (!step.situation.trim()) {
            issues.push({
              severity: 'error',
              cardIndex: idx,
              message: `${label} (Tình huống · Bước ${sIdx + 1}): Chưa nhập mô tả tình huống.`,
            });
          }
          if (step.image && !assets[step.image]?.blob) {
            issues.push({
              severity: 'error',
              cardIndex: idx,
              message: `${label} (Tình huống · Bước ${sIdx + 1}): thiếu tệp ảnh, vui lòng tải lại.`,
            });
          }
          if (
            !Array.isArray(step.choices) ||
            step.choices.length < 2 ||
            step.choices.length > 4
          ) {
            issues.push({
              severity: 'error',
              cardIndex: idx,
              message: `${label} (Tình huống · Bước ${sIdx + 1}): Cần từ 2 đến 4 lựa chọn.`,
            });
          } else if (step.choices.some((c) => !c.text.trim())) {
            issues.push({
              severity: 'error',
              cardIndex: idx,
              message: `${label} (Tình huống · Bước ${sIdx + 1}): Có lựa chọn còn để trống nội dung.`,
            });
          }
        });

        const graph = analyzeScenarioGraph(card.steps);
        if (graph.invalidTargets.length > 0) {
          issues.push({
            severity: 'error',
            cardIndex: idx,
            message: `${label} (Tình huống): Có lựa chọn trỏ tới bước không tồn tại.`,
          });
        }
        if (graph.unreachableSteps.length > 0) {
          const list = graph.unreachableSteps.map((n) => `Bước ${n + 1}`).join(', ');
          issues.push({
            severity: 'warning',
            cardIndex: idx,
            message: `${label} (Tình huống): ${list} không bao giờ tới được từ Bước 1.`,
          });
        }
        if (graph.hasCycle) {
          const list = graph.cycleSteps.map((n) => `Bước ${n + 1}`).join(', ');
          issues.push({
            severity: 'warning',
            cardIndex: idx,
            message: `${label} (Tình huống): Phát hiện vòng lặp ở ${list}.`,
          });
        }
        if (graph.invalidCorrectCountSteps.length > 0) {
          const list = graph.invalidCorrectCountSteps
            .map((item) =>
              item.correctCount === 0
                ? `Bước ${item.stepIndex + 1} (chưa có đáp án Đúng)`
                : `Bước ${item.stepIndex + 1} (${item.correctCount} đáp án Đúng)`,
            )
            .join(', ');
          issues.push({
            severity: 'warning',
            cardIndex: idx,
            message: `${label} (Tình huống): Mỗi bước nên có đúng 1 đáp án Đúng — ${list}.`,
          });
        }
      }
    }

    if (card.type === 'roleplay') {
      if (!card.title.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Đóng vai): Chưa nhập tiêu đề thẻ.`,
        });
      }
      if (!card.character?.name?.trim()) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Đóng vai): Chưa nhập tên nhân vật.`,
        });
      }
      if (card.character?.avatar && !assets[card.character.avatar]?.blob) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Đóng vai): thiếu ảnh đại diện nhân vật, vui lòng tải lại.`,
        });
      }
      if (!Array.isArray(card.steps) || card.steps.length < 1 || card.steps.length > 5) {
        issues.push({
          severity: 'error',
          cardIndex: idx,
          message: `${label} (Đóng vai): Cần từ 1 đến 5 lượt hội thoại.`,
        });
      } else {
        card.steps.forEach((step, sIdx) => {
          if (!step.situation.trim()) {
            issues.push({
              severity: 'error',
              cardIndex: idx,
              message: `${label} (Đóng vai · Lượt ${sIdx + 1}): Chưa nhập câu nhân vật nói.`,
            });
          }
          if (
            !Array.isArray(step.choices) ||
            step.choices.length < 2 ||
            step.choices.length > 3
          ) {
            issues.push({
              severity: 'error',
              cardIndex: idx,
              message: `${label} (Đóng vai · Lượt ${sIdx + 1}): Cần từ 2 đến 3 câu trả lời.`,
            });
          } else if (step.choices.some((c) => !c.text.trim())) {
            issues.push({
              severity: 'error',
              cardIndex: idx,
              message: `${label} (Đóng vai · Lượt ${sIdx + 1}): Có câu trả lời còn để trống nội dung.`,
            });
          }
        });

        const graph = analyzeScenarioGraph(card.steps);
        if (graph.invalidTargets.length > 0) {
          issues.push({
            severity: 'error',
            cardIndex: idx,
            message: `${label} (Đóng vai): Có câu trả lời trỏ tới lượt không tồn tại.`,
          });
        }
        if (graph.unreachableSteps.length > 0) {
          const list = graph.unreachableSteps.map((n) => `Lượt ${n + 1}`).join(', ');
          issues.push({
            severity: 'warning',
            cardIndex: idx,
            message: `${label} (Đóng vai): ${list} không bao giờ tới được từ Lượt 1.`,
          });
        }
        if (graph.hasCycle) {
          const list = graph.cycleSteps.map((n) => `Lượt ${n + 1}`).join(', ');
          issues.push({
            severity: 'warning',
            cardIndex: idx,
            message: `${label} (Đóng vai): Phát hiện vòng lặp ở ${list}.`,
          });
        }
        if (graph.invalidCorrectCountSteps.length > 0) {
          const list = graph.invalidCorrectCountSteps
            .map((item) =>
              item.correctCount === 0
                ? `Lượt ${item.stepIndex + 1} (chưa có đáp án Đúng)`
                : `Lượt ${item.stepIndex + 1} (${item.correctCount} đáp án Đúng)`,
            )
            .join(', ');
          issues.push({
            severity: 'warning',
            cardIndex: idx,
            message: `${label} (Đóng vai): Mỗi lượt nên có đúng 1 đáp án Đúng — ${list}.`,
          });
        }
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

export async function buildScormZipBlob(
  prepared: PreparedExportBundle,
): Promise<{ blob: Blob; fileName: string }> {
  const scormRes = await fetch('./scorm-api.js', { cache: 'no-store' });
  if (!scormRes.ok) {
    throw new Error('Không thể đọc tệp scorm-api.js để đóng gói SCORM.');
  }
  const scormJs = await scormRes.text();

  const zip = new JSZip();

  zip.file('content.json', prepared.contentJsonStr, {
    createFolders: false,
    compression: 'DEFLATE',
  });
  zip.file('content.js', prepared.contentJsStr, {
    createFolders: false,
    compression: 'DEFLATE',
  });
  zip.file('index.html', prepared.playerHtml, {
    createFolders: false,
    compression: 'DEFLATE',
  });
  zip.file('scorm-api.js', scormJs, {
    createFolders: false,
    compression: 'DEFLATE',
  });

  const fileList = ['index.html', 'content.js', 'content.json', 'scorm-api.js'];

  for (const relPath of prepared.referencedMedia) {
    const mediaBlob = prepared.mediaBlobs[relPath];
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
<manifest identifier="${escapeXml(prepared.exportLesson.id)}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG1">
    <organization identifier="ORG1">
      <title>${escapeXml(toSingleLineText(prepared.exportLesson.title))}</title>
      <item identifier="ITEM1" identifierref="RES1">
        <title>${escapeXml(toSingleLineText(prepared.exportLesson.title))}</title>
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

  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, fileName: prepared.fileNames.scormZip };
}

export async function exportLessonScormZip(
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
  const { blob, fileName } = await buildScormZipBlob(prepared);
  triggerBlobDownload(blob, fileName);

  return {
    fileName,
    totalBytes: blob.size,
    version: prepared.version,
    exportedAt: prepared.exportedAt,
    exportHash: prepared.exportHash,
    versionUnchanged: prepared.versionUnchanged,
    versionedLesson: prepared.versionedLesson,
  };
}
