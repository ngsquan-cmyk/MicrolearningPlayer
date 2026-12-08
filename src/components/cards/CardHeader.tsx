import { ReactNode } from 'react';
import { RichText } from '../RichText';
import { formatOrderingPoints } from '../../utils/orderingUtils';
import {
  CARD_TYPOGRAPHY,
  getQuestionHeadingSpec,
} from '../../utils/typography';

interface CardHeaderProps {
  title: string;
  /** Bối cảnh (tùy chọn) hiển thị phía trên câu hỏi bằng cỡ chữ nội dung */
  context?: string;
  /**
   * 'question': tự động chọn cỡ chữ & màu theo độ dài câu hỏi (≤60 / 61–120 / >120 ký tự đã bỏ **, ==)
   * 'content': tiêu đề thẻ nội dung chuẩn (22 / 24px, bold, #0068B8)
   */
  variant?: 'content' | 'question';
  /** Chỉ truyền ở thẻ CÓ tính điểm để hiện nhãn nhỏ "X điểm" ở góc phải phía trên tiêu đề */
  points?: number;
  /** Render tiêu đề dạng inline RichText (phù hợp thẻ Steps, Video) */
  inlineTitle?: boolean;
  /** Câu hướng dẫn làm bài phía dưới tiêu đề */
  instruction?: ReactNode;
  /** Nội dung trạng thái phụ ở góc trái trên cùng (ví dụ trạng thái bắt buộc xem video) */
  topLeft?: ReactNode;
  className?: string;
  titleClassName?: string;
}

export function CardHeader({
  title,
  context,
  variant = 'content',
  points,
  inlineTitle = false,
  instruction,
  topLeft,
  className = 'mb-4 @lg:mb-5',
  titleClassName,
}: CardHeaderProps) {
  const showTopRow = points !== undefined || Boolean(topLeft);
  const questionSpec =
    variant === 'question' ? getQuestionHeadingSpec(title) : null;
  const resolvedTitleClass =
    titleClassName ??
    (questionSpec ? questionSpec.className : CARD_TYPOGRAPHY.contentTitle);
  const resolvedColor = questionSpec
    ? questionSpec.color
    : 'var(--color-accent)';

  return (
    <div className={`min-w-0 ${className}`}>
      {showTopRow && (
        <div
          className={`mb-1.5 flex items-center justify-between gap-2 ${CARD_TYPOGRAPHY.pointsBadge}`}
        >
          <div className="min-w-0">{topLeft}</div>
          {points !== undefined && (
            <span className="ml-auto shrink-0 tabular-nums">
              {formatOrderingPoints(points)} điểm
            </span>
          )}
        </div>
      )}
      {context?.trim() && (
        <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <RichText text={context} className={CARD_TYPOGRAPHY.context} />
        </div>
      )}
      <h2
        className={`text-balance whitespace-pre-line break-words ${resolvedTitleClass}`}
        style={{ color: resolvedColor }}
      >
        <RichText text={title} inline={inlineTitle} />
      </h2>
      {instruction}
    </div>
  );
}
