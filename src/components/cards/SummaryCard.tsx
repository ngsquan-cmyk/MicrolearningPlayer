import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  XCircle,
} from 'lucide-react';
import {
  HtmlAttemptRecord,
  SummaryCardData,
  WrongAnswerDetail,
} from '../../types/lesson';
import { RichText } from '../RichText';
import { formatOrderingPoints } from '../../utils/orderingUtils';
import { applyKeepTogether } from '../../utils/keepTogether';
import { CARD_TYPOGRAPHY } from '../../utils/typography';
import { APP_VERSION_LABEL } from '../../constants/appVersion';

interface SummaryCardProps {
  card: SummaryCardData;
  lessonTitle: string;
  passScore: number;
  earnedPoints: number;
  totalPoints: number;
  wrongAnswers: WrongAnswerDetail[];
  showReview: boolean;
  htmlMode?: boolean;
  htmlAttempt?: HtmlAttemptRecord | null;
  hasGoogleForm?: boolean;
  onSendGoogleForm?: () => void;
  onCopyResult?: () => void;
  copySuccess?: boolean;
  version?: number;
  exportedAt?: string;
}

export function SummaryCard({
  card,
  lessonTitle,
  passScore,
  earnedPoints,
  totalPoints,
  wrongAnswers,
  showReview,
  htmlMode = false,
  htmlAttempt = null,
  hasGoogleForm = false,
  onSendGoogleForm,
  onCopyResult,
  copySuccess = false,
  version,
  exportedAt,
}: SummaryCardProps) {
  const rawScorePercent =
    totalPoints > 0 ? (earnedPoints / totalPoints) * 100 : 100;
  const passed = totalPoints === 0 || rawScorePercent >= passScore;
  const displayScorePercent = Math.floor(rawScorePercent);

  if (showReview) {
    return (
      <article className="flex h-full min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 @lg:p-8 shadow-sm">
        <div className="mb-4 @lg:mb-5 border-b border-slate-200 pb-4">
          <h2
            className={`text-balance ${CARD_TYPOGRAPHY.contentTitle}`}
            style={{ color: 'var(--color-accent)' }}
          >
            Xem lại câu sai ({wrongAnswers.length})
          </h2>
          <p className={`mt-1 ${CARD_TYPOGRAPHY.instruction}`}>
            <RichText text={lessonTitle} inline />
          </p>
        </div>

        <div className="flex flex-1 flex-col gap-4">
          {wrongAnswers.map((item, idx) => (
            <div
              key={item.cardIndex}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 @lg:p-5"
            >
              <p className={`mb-1 ${CARD_TYPOGRAPHY.pointsBadge} !text-slate-500`}>
                Câu sai {idx + 1} · Thẻ {item.cardIndex + 1}
              </p>
              {item.context?.trim() && (
                <div className="mb-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <RichText text={item.context} className={CARD_TYPOGRAPHY.context} />
                </div>
              )}
              <RichText
                text={item.question}
                className={`font-bold text-slate-900 leading-[1.3] text-[1em] @lg:text-[1.0588em]`}
              />

              <div className="mt-4 flex flex-col gap-2.5 text-[0.96em]">
                <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/70 p-3">
                  <XCircle
                    className="mt-0.5 h-5 w-5 shrink-0"
                    style={{ color: 'var(--color-primary)' }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-slate-800">Bạn đã chọn: </span>
                    <RichText
                      text={item.selectedOptionText}
                      inline
                      className="text-slate-800"
                    />
                  </div>
                </div>

                <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0"
                    style={{ color: 'var(--color-success)' }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-slate-800">Đáp án đúng: </span>
                    <RichText
                      text={item.correctOptionText}
                      inline
                      className="text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {item.explain && (
                <div className="mt-3 text-[0.96em] leading-relaxed text-slate-700">
                  <p className="font-semibold text-slate-900">Giải thích:</p>
                  <RichText text={item.explain} className="mt-0.5" />
                </div>
              )}
            </div>
          ))}
        </div>
      </article>
    );
  }

  return (
    <article className={CARD_TYPOGRAPHY.cardSurface}>
      <div className="flex flex-col items-center text-center">
        <div
          className={`mb-4 flex h-16 w-16 items-center justify-center rounded-2xl ${
            passed ? 'bg-emerald-50' : 'bg-red-50'
          }`}
        >
          {passed ? (
            <CheckCircle2
              className="h-9 w-9"
              style={{ color: 'var(--color-success)' }}
              aria-hidden="true"
            />
          ) : (
            <AlertCircle
              className="h-9 w-9"
              style={{ color: 'var(--color-primary)' }}
              aria-hidden="true"
            />
          )}
        </div>

        <p className={CARD_TYPOGRAPHY.instruction}>Tổng kết bài học</p>
        <h2
          className={`mt-1 text-balance whitespace-pre-line ${CARD_TYPOGRAPHY.contentTitle}`}
          style={{ color: 'var(--color-accent)' }}
        >
          <RichText text={lessonTitle} inline />
        </h2>

        {totalPoints > 0 ? (
          <div className="mt-6 flex flex-col items-center">
            <div
              className="text-[2.8em] leading-none font-bold tabular-nums tracking-tight"
              style={{
                color: passed ? 'var(--color-success)' : 'var(--color-primary)',
              }}
            >
              {displayScorePercent}%
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-[0.94em] font-semibold">
              <span
                style={{
                  color: passed ? 'var(--color-success)' : 'var(--color-primary)',
                }}
              >
                {passed ? 'Đạt yêu cầu' : 'Chưa đạt yêu cầu'}
              </span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span className="tabular-nums text-slate-700">
                {formatOrderingPoints(earnedPoints)}/{formatOrderingPoints(totalPoints)} điểm
              </span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span className="tabular-nums text-slate-600">
                Điểm đạt: {passScore}%
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-6">
            <span
              className="text-[1.35em] font-bold"
              style={{ color: 'var(--color-success)' }}
            >
              Hoàn thành bài học
            </span>
          </div>
        )}

        <RichText
          align="center"
          text={
            passed
              ? (
                  card.passText || 'Chúc mừng!\nBạn đã hoàn thành bài học.'
                ).replace(
                  /^(Chúc mừng!)\s+(Bạn đã hoàn thành bài học\.?)$/i,
                  '$1\n$2',
                )
              : card.failText || 'Bạn chưa đạt mức điểm yêu cầu của bài học.'
          }
          className="mt-5 w-full max-w-lg text-[1em] leading-relaxed text-slate-700"
        />

        {/* HTML mode (outside eLearning): learner verification card + Google Form + Copy actions */}
        {htmlMode && htmlAttempt && (
          <div className="mt-6 w-full max-w-lg flex flex-col gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-base text-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="text-slate-900">{htmlAttempt.learnerName}</strong> ·{' '}
                  <span className="font-semibold tabular-nums">{htmlAttempt.employeeId}</span>
                </span>
                <span className="tabular-nums text-slate-600">
                  {htmlAttempt.completedAtDisplay}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2">
                <span className="text-slate-600">Mã xác nhận:</span>
                <span className="text-lg font-bold tracking-wider text-slate-900 tabular-nums">
                  {htmlAttempt.verificationCode}
                </span>
              </div>
            </div>

            {hasGoogleForm && onSendGoogleForm && (
              <button
                type="button"
                onClick={onSendGoogleForm}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-base @lg:text-lg font-semibold text-white transition-transform active:scale-[0.99] cursor-pointer"
                style={{ backgroundColor: 'var(--color-primary)' }}
              >
                <ExternalLink className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{applyKeepTogether('Gửi kết quả cho quản lý')}</span>
              </button>
            )}

            {htmlAttempt.lastFormOpenedTime && (
              <p
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-base font-medium text-[#53833A]"
              >
                {applyKeepTogether(
                  `Đã mở form lúc ${htmlAttempt.lastFormOpenedTime}. Nếu form không mở được, hãy chụp màn hình này gửi quản lý.`,
                )}
              </p>
            )}

            {onCopyResult && (
              <button
                type="button"
                onClick={onCopyResult}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.99] cursor-pointer"
              >
                {copySuccess ? (
                  <>
                    <Check
                      className="h-5 w-5 shrink-0"
                      style={{ color: 'var(--color-success)' }}
                      aria-hidden="true"
                    />
                    <span style={{ color: 'var(--color-success)' }}>
                      Đã sao chép kết quả
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>Sao chép kết quả</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {!passed && !htmlMode && (
          <div className="mt-5 w-full max-w-lg rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-[0.94em] leading-relaxed text-slate-700">
            Bấm Thoát bài, sau đó mở lại bài trên eLearning để làm lần mới. Hệ thống giữ kết quả cao nhất của bạn.
          </div>
        )}

        <p className="mt-6 text-xs text-slate-400 tabular-nums">
          {typeof version === 'number' && version >= 1
            ? `Phiên bản v${version}${exportedAt ? ` – ${exportedAt}` : ''} · ${APP_VERSION_LABEL}`
            : APP_VERSION_LABEL}
        </p>
      </div>
    </article>
  );
}
