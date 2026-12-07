import { ReactNode } from 'react';
import { RichText } from '../RichText';
import { formatOrderingPoints } from '../../utils/orderingUtils';

interface CardHeaderProps {
  title: string;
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
  points,
  inlineTitle = false,
  instruction,
  topLeft,
  className = 'mb-5',
  titleClassName = 'text-[1.22em] @lg:text-[1.36em] font-bold leading-snug',
}: CardHeaderProps) {
  const showTopRow = points !== undefined || Boolean(topLeft);

  return (
    <div className={`min-w-0 ${className}`}>
      {showTopRow && (
        <div className="mb-1 flex items-center justify-between gap-2 text-[0.78em] font-medium text-slate-400">
          <div className="min-w-0">{topLeft}</div>
          {points !== undefined && (
            <span className="ml-auto shrink-0 tabular-nums">
              {formatOrderingPoints(points)} điểm
            </span>
          )}
        </div>
      )}
      <h2
        className={`break-words ${titleClassName}`}
        style={{ color: 'var(--color-accent)' }}
      >
        <RichText text={title} inline={inlineTitle} />
      </h2>
      {instruction}
    </div>
  );
}
