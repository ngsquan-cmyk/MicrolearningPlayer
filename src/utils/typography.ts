import { stripRichTextMarkers } from './richText';

/**
 * Bảng cỡ chữ dùng chung cho TẤT CẢ các thẻ học viên.
 *
 * Mọi giá trị đều tính bằng tỷ lệ `em` dựa trên cỡ chữ cơ sở ở mức "Vừa" (17px)
 * để cài đặt cỡ chữ bài học (Nhỏ 15px / Vừa 17px / Lớn 19px / Rất lớn 22px)
 * và nút A− / A+ của học viên phóng to / thu nhỏ đồng đều trên mọi vai trò chữ.
 * Cỡ chữ nội dung tối thiểu luôn >= 15px (được kẹp bởi resolveCardBodyFontSizePx).
 *
 * Breakpoint sử dụng CSS Container Query `@lg` (512px) để khung xem trước
 * "Điện thoại (375px)" trong editor hiển thị giống hệt điện thoại thật.
 */

export const TYPOGRAPHY_BASE_MD_PX = 17;

export const QUESTION_SHORT_MAX_CHARS = 60;
export const QUESTION_MEDIUM_MAX_CHARS = 120;

export const LONG_QUESTION_HINT =
  'Câu hỏi dài – nên đưa phần mô tả vào ô Bối cảnh, giữ câu hỏi ngắn.';

export type QuestionLengthTier = 'short' | 'medium' | 'long';

export interface TypographyScaleRow {
  role: string;
  mobilePxAtMd: number;
  desktopPxAtMd: number;
  mobileEm: number;
  desktopEm: number;
  weight: string;
  color: string;
  lineHeight: number;
}

export const TYPOGRAPHY_SCALE_TABLE: readonly TypographyScaleRow[] = [
  {
    role: 'Tiêu đề thẻ Mở đầu',
    mobilePxAtMd: 26,
    desktopPxAtMd: 32,
    mobileEm: 1.5294,
    desktopEm: 1.8824,
    weight: '700 (bold)',
    color: '#FFFFFF',
    lineHeight: 1.3,
  },
  {
    role: 'Tiêu đề thẻ nội dung',
    mobilePxAtMd: 22,
    desktopPxAtMd: 24,
    mobileEm: 1.2941,
    desktopEm: 1.4118,
    weight: '700 (bold)',
    color: '#0068B8',
    lineHeight: 1.3,
  },
  {
    role: 'Câu hỏi ≤ 60 ký tự',
    mobilePxAtMd: 20,
    desktopPxAtMd: 22,
    mobileEm: 1.1765,
    desktopEm: 1.2941,
    weight: '700 (bold)',
    color: '#0068B8',
    lineHeight: 1.3,
  },
  {
    role: 'Câu hỏi 61–120 ký tự',
    mobilePxAtMd: 18,
    desktopPxAtMd: 20,
    mobileEm: 1.0588,
    desktopEm: 1.1765,
    weight: '700 (bold)',
    color: '#0068B8',
    lineHeight: 1.3,
  },
  {
    role: 'Câu hỏi > 120 ký tự',
    mobilePxAtMd: 17,
    desktopPxAtMd: 19,
    mobileEm: 1,
    desktopEm: 1.1176,
    weight: '600 (semibold)',
    color: '#1E293B',
    lineHeight: 1.3,
  },
  {
    role: 'Nội dung, đáp án, bước, bong bóng chat, bối cảnh',
    mobilePxAtMd: 17,
    desktopPxAtMd: 18,
    mobileEm: 1,
    desktopEm: 1.0588,
    weight: '400–500',
    color: '#1E293B / #334155',
    lineHeight: 1.5,
  },
  {
    role: 'Câu hướng dẫn cách làm',
    mobilePxAtMd: 15,
    desktopPxAtMd: 15,
    mobileEm: 0.8824,
    desktopEm: 0.8824,
    weight: '400',
    color: '#64748B',
    lineHeight: 1.5,
  },
  {
    role: 'Nhãn "X điểm"',
    mobilePxAtMd: 13,
    desktopPxAtMd: 13,
    mobileEm: 0.7647,
    desktopEm: 0.7647,
    weight: '500',
    color: '#94A3B8',
    lineHeight: 1.3,
  },
];

/**
 * Các lớp Tailwind tĩnh (static literal để Tailwind v4 quét đầy đủ).
 * Tất cả thẻ học viên đều import từ đây thay vì đặt cỡ chữ riêng lẻ.
 */
export const CARD_TYPOGRAPHY = {
  /** Khung thẻ chuẩn: bám trên trên điện thoại (< @lg), căn giữa dọc trên máy tính, lề trong 16px (p-4) trên điện thoại */
  cardSurface:
    'flex h-full min-w-0 flex-col justify-start @lg:justify-center rounded-2xl border border-slate-200 bg-white p-4 @lg:p-8 shadow-sm',
  /** Tiêu đề thẻ Mở đầu: 26 / 32px, bold, line-height 1.3 */
  titleHero: 'text-[1.5294em] @lg:text-[1.8824em] font-bold leading-[1.3]',
  /** Tiêu đề thẻ nội dung: 22 / 24px, bold, #0068B8, line-height 1.3 */
  contentTitle: 'text-[1.2941em] @lg:text-[1.4118em] font-bold leading-[1.3]',
  /** Câu hỏi ≤ 60 ký tự: 20 / 22px, bold, #0068B8, line-height 1.3 */
  questionShort: 'text-[1.1765em] @lg:text-[1.2941em] font-bold leading-[1.3]',
  /** Câu hỏi 61–120 ký tự: 18 / 20px, bold, #0068B8, line-height 1.3 */
  questionMedium: 'text-[1.0588em] @lg:text-[1.1765em] font-bold leading-[1.3]',
  /** Câu hỏi > 120 ký tự: 17 / 19px, semibold, #1E293B, line-height 1.3 */
  questionLong: 'text-[1em] @lg:text-[1.1176em] font-semibold leading-[1.3]',
  /** Nội dung, đáp án, bước, bong bóng chat: 17 / 18px, line-height 1.5 */
  body: 'text-[1em] @lg:text-[1.0588em] leading-[1.5]',
  /** Bối cảnh câu hỏi: 17 / 18px, line-height 1.5 */
  context: 'text-[1em] @lg:text-[1.0588em] leading-[1.5] text-slate-800',
  /** Câu hướng dẫn cách làm: 15px, #64748B, line-height 1.5 */
  instruction: 'text-[0.8824em] leading-[1.5] text-[#64748B]',
  /** Nhãn "X điểm": 13px, xám nhạt, line-height 1.3 */
  pointsBadge: 'text-[0.7647em] leading-[1.3] font-medium text-slate-400',
} as const;

export const QUESTION_LONG_COLOR = '#1E293B';

/**
 * Đếm độ dài câu hỏi sau khi bỏ ký hiệu định dạng (**bold**, ==highlight==, gạch đầu dòng).
 */
export function getPlainQuestionLength(raw: string): number {
  if (!raw) return 0;
  return stripRichTextMarkers(raw).length;
}

export function getQuestionLengthTier(raw: string): QuestionLengthTier {
  const len = getPlainQuestionLength(raw);
  if (len <= QUESTION_SHORT_MAX_CHARS) return 'short';
  if (len <= QUESTION_MEDIUM_MAX_CHARS) return 'medium';
  return 'long';
}

export function isLongQuestion(raw: string): boolean {
  return getPlainQuestionLength(raw) > QUESTION_MEDIUM_MAX_CHARS;
}

export interface QuestionHeadingSpec {
  tier: QuestionLengthTier;
  plainLength: number;
  className: string;
  color: string;
}

export function getQuestionHeadingSpec(raw: string): QuestionHeadingSpec {
  const plainLength = getPlainQuestionLength(raw);
  if (plainLength <= QUESTION_SHORT_MAX_CHARS) {
    return {
      tier: 'short',
      plainLength,
      className: CARD_TYPOGRAPHY.questionShort,
      color: 'var(--color-accent)',
    };
  }
  if (plainLength <= QUESTION_MEDIUM_MAX_CHARS) {
    return {
      tier: 'medium',
      plainLength,
      className: CARD_TYPOGRAPHY.questionMedium,
      color: 'var(--color-accent)',
    };
  }
  return {
    tier: 'long',
    plainLength,
    className: CARD_TYPOGRAPHY.questionLong,
    color: QUESTION_LONG_COLOR,
  };
}
