import { FormEvent, useEffect, useState } from 'react';
import { Calculator, CheckCircle2, XCircle } from 'lucide-react';
import { NumericAnswerState, NumericCardData } from '../../types/lesson';
import { CardHeader } from './CardHeader';
import { RichText } from '../RichText';
import {
  DEFAULT_NUMERIC_INSTRUCTION,
  formatNumericWithUnit,
  formatVietnameseNumber,
  getNumericMaxDiff,
  parseVietnameseNumber,
} from '../../utils/numericUtils';
import { formatOrderingPoints } from '../../utils/orderingUtils';
import { CARD_TYPOGRAPHY } from '../../utils/typography';

interface NumericCardProps {
  card: NumericCardData;
  answerState?: NumericAnswerState;
  onChangeDraft?: (rawInput: string) => void;
  onSubmitAnswer: (rawInput: string) => void;
}

export function NumericCard({
  card,
  answerState,
  onChangeDraft,
  onSubmitAnswer,
}: NumericCardProps) {
  const isSubmitted = Boolean(answerState?.submitted);
  const [inputValue, setInputValue] = useState<string>(
    answerState?.rawInput ?? '',
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setInputValue(answerState?.rawInput ?? '');
    setValidationError(null);
  }, [card.question, answerState?.submitted, answerState?.rawInput]);

  const maxPoints = card.points ?? 1;
  const unit = card.unit?.trim() || '';
  const parsed = parseVietnameseNumber(inputValue);
  const hasTyped = inputValue.trim().length > 0;
  const canSubmit = !isSubmitted && hasTyped && parsed !== null;

  const isCorrect = Boolean(answerState?.isCorrect);
  const pointsEarned = answerState?.pointsEarned ?? 0;

  const tolType = card.toleranceType ?? 'absolute';
  const tolValue =
    typeof card.tolerance === 'number' &&
    Number.isFinite(card.tolerance) &&
    card.tolerance > 0
      ? card.tolerance
      : 0;
  const maxDiff = getNumericMaxDiff(card.answer, tolValue, tolType);

  const handleInputChange = (next: string) => {
    if (isSubmitted) return;
    const clipped = next.slice(0, 64);
    setInputValue(clipped);
    setValidationError(null);
    onChangeDraft?.(clipped);
  };

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (isSubmitted) return;
    if (!inputValue.trim()) {
      setValidationError('Vui lòng nhập đáp án số.');
      return;
    }
    if (parseVietnameseNumber(inputValue) === null) {
      setValidationError(
        'Số chưa đúng định dạng. Vui lòng nhập bằng số (dấu chấm ngăn hàng nghìn, dấu phẩy cho số lẻ).',
      );
      return;
    }
    setValidationError(null);
    onSubmitAnswer(inputValue);
  };

  const showLiveInterpretation =
    !isSubmitted &&
    hasTyped &&
    parsed !== null &&
    (inputValue.includes('.') || inputValue.includes(','));

  return (
    <article className={CARD_TYPOGRAPHY.cardSurface}>
      <CardHeader
        title={card.question}
        context={card.context}
        variant="question"
        points={maxPoints}
        className="mb-4 @lg:mb-5"
        instruction={
          !isSubmitted ? (
            <p className={`mt-1.5 ${CARD_TYPOGRAPHY.instruction}`}>
              <RichText
                text={card.instruction?.trim() || DEFAULT_NUMERIC_INSTRUCTION}
                inline
              />
            </p>
          ) : undefined
        }
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div className="flex min-w-0 items-stretch gap-2">
          <div className="relative flex min-w-0 flex-1 items-center">
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              disabled={isSubmitted}
              value={inputValue}
              onChange={(e) => handleInputChange(e.target.value)}
              placeholder="Nhập đáp án..."
              aria-label={
                unit ? `Nhập đáp án số (${unit})` : 'Nhập đáp án số'
              }
              className={`min-h-[52px] w-full rounded-xl border-2 px-4 py-2.5 text-[1.18em] font-semibold tabular-nums transition-colors focus:outline-none ${
                isSubmitted
                  ? isCorrect
                    ? 'border-[#53833A] bg-emerald-50/70 text-[#2F5A1E]'
                    : 'border-[#C8102E] bg-red-50/70 text-[#9A0C23]'
                  : validationError
                    ? 'border-[#C8102E] bg-white text-slate-900'
                    : 'border-slate-300 bg-white text-slate-900 focus:border-[#0068B8]'
              }`}
            />
          </div>

          {unit && (
            <span
              className="inline-flex min-h-[52px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-4 text-[1.02em] font-bold text-slate-700"
              aria-hidden="true"
            >
              {unit}
            </span>
          )}
        </div>

        {showLiveInterpretation && parsed !== null && (
          <p className="text-[0.84em] text-slate-500 tabular-nums">
            Giá trị hiểu được:{' '}
            <strong className="text-slate-700">
              {formatNumericWithUnit(parsed, unit)}
            </strong>
          </p>
        )}

        {!isSubmitted && hasTyped && parsed === null && !validationError && (
          <p className="text-[0.84em] font-medium text-amber-700">
            Chưa đúng định dạng số (dấu chấm ngăn hàng nghìn, dấu phẩy cho số lẻ).
          </p>
        )}

        {validationError && (
          <p role="alert" className="text-[0.86em] font-semibold text-[#C8102E]">
            {validationError}
          </p>
        )}

        {!isSubmitted && (
          <button
            type="submit"
            disabled={!canSubmit}
            style={
              canSubmit ? { backgroundColor: 'var(--color-primary)' } : undefined
            }
            className={`mt-1 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl px-5 py-3 text-[1em] font-semibold transition-transform ${
              canSubmit
                ? 'text-white active:scale-[0.99] cursor-pointer shadow-sm'
                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
          >
            Kiểm tra
          </button>
        )}
      </form>

      {isSubmitted && (
        <div
          role="status"
          className={`mt-5 rounded-xl border p-4 @lg:p-5 ${
            isCorrect
              ? 'border-emerald-300 bg-emerald-50/70'
              : 'border-red-300 bg-red-50/70'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {isCorrect ? (
              <CheckCircle2
                className="mt-0.5 h-6 w-6 shrink-0 text-[#53833A]"
                aria-hidden="true"
              />
            ) : (
              <XCircle
                className="mt-0.5 h-6 w-6 shrink-0 text-[#C8102E]"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 flex-1">
              <p
                className={`text-[1.04em] font-bold ${
                  isCorrect ? 'text-[#2F5A1E]' : 'text-[#C8102E]'
                }`}
              >
                {isCorrect ? 'Chính xác!' : 'Chưa đúng!'}
              </p>
              <p className="mt-0.5 text-[0.9em] font-medium text-slate-700 tabular-nums">
                Điểm đạt được: {formatOrderingPoints(pointsEarned)}/
                {formatOrderingPoints(maxPoints)} điểm
              </p>
            </div>
          </div>

          <div className="mt-3.5 rounded-lg border border-slate-200 bg-white/95 p-3 @lg:p-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[0.88em] font-semibold text-slate-600">
                Đáp án đúng:
              </span>
              <span className="text-[1.12em] font-bold tabular-nums text-[#2F5A1E]">
                {formatNumericWithUnit(card.answer, unit)}
              </span>
            </div>

            {tolValue > 0 && (
              <p className="mt-1 text-[0.82em] text-slate-500 tabular-nums">
                Sai số cho phép:{' '}
                {tolType === 'percent'
                  ? `±${formatVietnameseNumber(tolValue)}%`
                  : `±${formatNumericWithUnit(tolValue, unit)}`}{' '}
                ({formatNumericWithUnit(card.answer - maxDiff, unit)} –{' '}
                {formatNumericWithUnit(card.answer + maxDiff, unit)})
              </p>
            )}

            {!isCorrect && answerState?.numericValue !== null && answerState?.numericValue !== undefined && (
              <p className="mt-1 text-[0.84em] text-slate-600 tabular-nums">
                Câu trả lời của bạn:{' '}
                <strong className="text-[#C8102E]">
                  {formatNumericWithUnit(answerState.numericValue, unit)}
                </strong>
              </p>
            )}
          </div>

          {card.stepsExplain?.trim() && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-white/95 p-3 @lg:p-3.5">
              <div className="flex items-center gap-1.5 text-[0.88em] font-bold text-slate-800">
                <Calculator
                  className="h-4 w-4 shrink-0 text-[#0068B8]"
                  aria-hidden="true"
                />
                <span>Cách tính từng bước:</span>
              </div>
              <RichText
                text={card.stepsExplain}
                className="mt-1.5 text-[0.92em] leading-relaxed text-slate-700"
              />
            </div>
          )}
        </div>
      )}
    </article>
  );
}
