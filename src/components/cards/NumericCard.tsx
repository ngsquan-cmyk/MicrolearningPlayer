import {
  ChangeEvent,
  FormEvent,
  KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Calculator, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import { NumericAnswerState, NumericCardData } from '../../types/lesson';
import { CardHeader } from './CardHeader';
import { RichText } from '../RichText';
import {
  AmbiguousNumericMatch,
  detectAmbiguousVietnameseNumber,
  findCaretAfterIntegerTokens,
  formatIntegerDigitsWithDots,
  formatNumericWithUnit,
  formatVietnameseNumber,
  getDefaultNumericInstruction,
  getNumericExampleText,
  getNumericMaxDiff,
  isDecimalNumericCard,
  parseVietnameseNumber,
  stripTrailingNumericUnit,
} from '../../utils/numericUtils';
import { formatOrderingPoints } from '../../utils/orderingUtils';
import { CARD_TYPOGRAPHY } from '../../utils/typography';

interface NumericCardProps {
  card: NumericCardData;
  answerState?: NumericAnswerState;
  onChangeDraft?: (rawInput: string) => void;
  onSubmitAnswer: (rawInput: string) => void;
}

function countIntegerTokensBefore(text: string, caretIndex: number): number {
  let count = 0;
  const end = Math.max(0, Math.min(caretIndex, text.length));
  for (let i = 0; i < end; i++) {
    const ch = text[i];
    if ((ch >= '0' && ch <= '9') || ch === '-') {
      count++;
    }
  }
  return count;
}

export function NumericCard({
  card,
  answerState,
  onChangeDraft,
  onSubmitAnswer,
}: NumericCardProps) {
  const isSubmitted = Boolean(answerState?.submitted);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingCaretRef = useRef<number | null>(null);

  const [inputValue, setInputValue] = useState<string>(
    answerState?.rawInput ?? '',
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [formatHintError, setFormatHintError] = useState<string | null>(null);
  const [ambiguityMatch, setAmbiguityMatch] =
    useState<AmbiguousNumericMatch | null>(null);

  useEffect(() => {
    setInputValue(answerState?.rawInput ?? '');
    setValidationError(null);
    setFormatHintError(null);
    setAmbiguityMatch(null);
  }, [card.question, answerState?.submitted, answerState?.rawInput]);

  useLayoutEffect(() => {
    if (pendingCaretRef.current === null) return;
    const el = inputRef.current;
    const pos = pendingCaretRef.current;
    pendingCaretRef.current = null;
    if (el && document.activeElement === el) {
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        // Safe fallback for input types that disallow selectionRange
      }
    }
  }, [inputValue]);

  const maxPoints = card.points ?? 1;
  const unit = card.unit?.trim() || '';
  const isDecimal = isDecimalNumericCard(card);
  const allowNegative = Number(card.answer) < 0;
  const exampleText = getNumericExampleText(card.answer, isDecimal);
  const instructionText =
    card.instruction?.trim() || getDefaultNumericInstruction(card);

  const parsed = parseVietnameseNumber(inputValue, unit);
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

  const handleIntegerKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (isSubmitted || isDecimal) return;
    if (e.key !== 'Backspace') return;
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === null || end === null || start !== end || start <= 1) return;
    if (inputValue[start - 1] !== '.') return;

    // Backspace right after a thousand-separator dot: delete the digit before the dot
    e.preventDefault();
    const withoutPrevDigit =
      inputValue.slice(0, start - 2) + inputValue.slice(start);
    const isNeg = allowNegative && withoutPrevDigit.trimStart().startsWith('-');
    const digits = withoutPrevDigit.replace(/\D/g, '');
    const formatted = formatIntegerDigitsWithDots(digits, isNeg);
    const tokensBefore = countIntegerTokensBefore(inputValue, start - 2);
    pendingCaretRef.current = findCaretAfterIntegerTokens(
      formatted,
      tokensBefore,
    );
    setInputValue(formatted);
    setValidationError(null);
    setFormatHintError(null);
    setAmbiguityMatch(null);
    onChangeDraft?.(formatted);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (isSubmitted) return;
    const raw = e.target.value.slice(0, 64);
    const caret = e.target.selectionStart ?? raw.length;

    setValidationError(null);
    setAmbiguityMatch(null);

    if (isDecimal) {
      setFormatHintError(null);
      setInputValue(raw);
      onChangeDraft?.(raw);
      return;
    }

    // Integer mode: preserve ambiguous pasted/entered pattern like "45,000" so submit asks confirmation
    const ambiguous = detectAmbiguousVietnameseNumber(raw, {
      isDecimalAnswer: false,
      unit,
    });
    if (ambiguous) {
      setFormatHintError(null);
      setInputValue(raw);
      onChangeDraft?.(raw);
      return;
    }

    const stripped = stripTrailingNumericUnit(raw, unit);
    const allowedPattern = allowNegative
      ? /^-?[\d.\s\u00A0]*$/
      : /^[\d.\s\u00A0]*$/;
    const hasInvalidChars = !allowedPattern.test(stripped);

    const isNeg = allowNegative && stripped.trimStart().startsWith('-');
    const digits = stripped.replace(/\D/g, '').slice(0, 18);
    const formatted = formatIntegerDigitsWithDots(digits, isNeg);

    const tokensBefore = countIntegerTokensBefore(raw, caret);
    pendingCaretRef.current = findCaretAfterIntegerTokens(
      formatted,
      tokensBefore,
    );

    setFormatHintError(
      hasInvalidChars ? 'Chưa đúng định dạng – chỉ nhập chữ số' : null,
    );
    setInputValue(formatted);
    onChangeDraft?.(formatted);
  };

  const handleConfirmAmbiguous = (chosenValue: number) => {
    if (isSubmitted) return;
    const chosenRaw = formatVietnameseNumber(chosenValue);
    setInputValue(chosenRaw);
    setAmbiguityMatch(null);
    setValidationError(null);
    setFormatHintError(null);
    onChangeDraft?.(chosenRaw);
    onSubmitAnswer(chosenRaw);
  };

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (isSubmitted) return;
    if (!inputValue.trim()) {
      setValidationError('Vui lòng nhập đáp án số.');
      return;
    }
    const ambiguous = detectAmbiguousVietnameseNumber(inputValue, {
      isDecimalAnswer: isDecimal,
      unit,
    });
    if (ambiguous) {
      setValidationError(null);
      setFormatHintError(null);
      setAmbiguityMatch(ambiguous);
      return;
    }
    if (parseVietnameseNumber(inputValue, unit) === null) {
      setValidationError(
        isDecimal
          ? 'Chưa đúng định dạng – số lẻ dùng dấu phẩy.'
          : 'Chưa đúng định dạng – chỉ nhập chữ số.',
      );
      return;
    }
    setValidationError(null);
    setFormatHintError(null);
    setAmbiguityMatch(null);
    onSubmitAnswer(inputValue);
  };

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
              <RichText text={instructionText} inline />
            </p>
          ) : undefined
        }
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div className="flex min-w-0 items-stretch gap-2">
          <div className="relative flex min-w-0 flex-1 items-center">
            <input
              ref={inputRef}
              type="text"
              inputMode={isDecimal ? 'decimal' : 'numeric'}
              autoComplete="off"
              spellCheck={false}
              disabled={isSubmitted}
              value={inputValue}
              onKeyDown={handleIntegerKeyDown}
              onChange={handleInputChange}
              placeholder={`Ví dụ: ${exampleText}`}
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
              className="inline-flex min-h-[52px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-3.5 @lg:px-4 text-[1.02em] font-bold text-slate-700"
              aria-hidden="true"
            >
              {unit}
            </span>
          )}
        </div>

        {/* Dòng xác nhận trực tiếp khi đang gõ (không trừ lượt) */}
        {!isSubmitted && !ambiguityMatch && !validationError && (
          <>
            {formatHintError ? (
              <p
                role="status"
                className="text-[0.86em] font-medium text-amber-700"
              >
                {formatHintError}
              </p>
            ) : hasTyped && parsed !== null ? (
              <p
                role="status"
                className="text-[0.86em] font-medium text-[#2F5A1E] tabular-nums"
              >
                Bạn đang nhập:{' '}
                <strong className="font-bold">
                  {formatNumericWithUnit(parsed, unit)}
                </strong>
              </p>
            ) : hasTyped && parsed === null ? (
              <p
                role="status"
                className="text-[0.86em] font-medium text-amber-700"
              >
                {isDecimal
                  ? 'Chưa đúng định dạng – số lẻ dùng dấu phẩy'
                  : 'Chưa đúng định dạng – chỉ nhập chữ số'}
              </p>
            ) : null}
          </>
        )}

        {/* Hộp hỏi lại khi số dễ nhầm (ví dụ 45,000 hoặc 1.500 với đáp án thập phân) */}
        {!isSubmitted && ambiguityMatch && (
          <div
            role="region"
            aria-live="polite"
            aria-label="Xác nhận giá trị đã nhập"
            className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3.5 @lg:p-4"
          >
            <div className="flex items-start gap-2 text-amber-950">
              <HelpCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <p className="text-[0.94em] font-semibold">
                {ambiguityMatch.questionText}
              </p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  handleConfirmAmbiguous(ambiguityMatch.thousandsValue)
                }
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-[#0068B8] bg-white px-3 py-2 text-[0.96em] font-bold tabular-nums text-[#0068B8] transition-colors hover:bg-[#0068B8] hover:text-white active:scale-[0.99] cursor-pointer"
              >
                {formatNumericWithUnit(ambiguityMatch.thousandsValue, unit)}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleConfirmAmbiguous(ambiguityMatch.decimalValue)
                }
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-[#0068B8] bg-white px-3 py-2 text-[0.96em] font-bold tabular-nums text-[#0068B8] transition-colors hover:bg-[#0068B8] hover:text-white active:scale-[0.99] cursor-pointer"
              >
                {formatNumericWithUnit(ambiguityMatch.decimalValue, unit)}
              </button>
            </div>
          </div>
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

            {!isCorrect &&
              answerState?.numericValue !== null &&
              answerState?.numericValue !== undefined && (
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
