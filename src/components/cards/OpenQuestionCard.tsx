import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Lightbulb, Send } from 'lucide-react';
import {
  OpenQuestionAnswerState,
  OpenQuestionCardData,
} from '../../types/lesson';
import { RichText } from '../RichText';
import { CardHeader } from './CardHeader';
import { CARD_TYPOGRAPHY } from '../../utils/typography';

interface OpenQuestionCardProps {
  card: OpenQuestionCardData;
  answerState?: OpenQuestionAnswerState;
  onSubmitAnswer: (response: string) => void;
  onToggleCriterion?: (criterionIndex: number) => void;
}

export const DEFAULT_OPEN_MIN_CHARS = 20;
export const MAX_OPEN_CHARS_LIMIT = 300;

export function OpenQuestionCard({
  card,
  answerState,
  onSubmitAnswer,
  onToggleCriterion,
}: OpenQuestionCardProps) {
  const maxChars = Math.max(
    1,
    Math.min(MAX_OPEN_CHARS_LIMIT, card.maxChars ?? MAX_OPEN_CHARS_LIMIT),
  );
  const minChars = Math.max(
    0,
    Math.min(maxChars, card.minChars ?? DEFAULT_OPEN_MIN_CHARS),
  );

  const isSubmitted = Boolean(answerState?.submitted);
  const [draft, setDraft] = useState(answerState?.response ?? '');

  useEffect(() => {
    setDraft(answerState?.response ?? '');
  }, [answerState?.response, card.question]);

  const currentText = isSubmitted ? (answerState?.response ?? '') : draft;
  const trimmedLen = currentText.trim().length;
  const canSubmit = !isSubmitted && trimmedLen >= minChars;
  const remainingToMin = Math.max(0, minChars - trimmedLen);
  const checkedSet = new Set(answerState?.checkedCriteria ?? []);
  const criteriaList = Array.isArray(card.criteria) ? card.criteria : [];
  const checkedCount = criteriaList.reduce(
    (sum, _, idx) => (checkedSet.has(idx) ? sum + 1 : sum),
    0,
  );

  const handleSubmit = () => {
    if (!canSubmit) return;
    onSubmitAnswer(draft.slice(0, maxChars).trim());
  };

  return (
    <article className={CARD_TYPOGRAPHY.cardSurface}>
      <CardHeader
        title={card.question}
        context={card.context}
        variant="question"
      />

      <div className="flex flex-col gap-2.5">
        <label className="sr-only" htmlFor="open-question-input">
          Nhập câu trả lời của bạn
        </label>
        <textarea
          id="open-question-input"
          rows={4}
          maxLength={maxChars}
          disabled={isSubmitted}
          readOnly={isSubmitted}
          value={currentText}
          onChange={(e) => setDraft(e.target.value.slice(0, maxChars))}
          placeholder={`Nhập câu trả lời của bạn (tối thiểu ${minChars} ký tự, tối đa ${maxChars} ký tự)...`}
          className={`w-full resize-y rounded-xl border-2 p-3.5 transition-colors focus:outline-none ${CARD_TYPOGRAPHY.body} ${
            isSubmitted
              ? 'border-emerald-300 bg-emerald-50/40 text-slate-800 cursor-not-allowed'
              : 'border-slate-300 bg-slate-50 text-slate-900 focus:border-[#0068B8] focus:bg-white'
          }`}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-[0.86em]">
          <span
            className={
              isSubmitted
                ? 'inline-flex items-center gap-1.5 font-semibold text-[#53833A]'
                : remainingToMin > 0
                  ? 'text-slate-600'
                  : 'font-medium text-[#53833A]'
            }
          >
            {isSubmitted ? (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Đã gửi câu trả lời</span>
              </>
            ) : remainingToMin > 0 ? (
              `Cần thêm ${remainingToMin} ký tự nữa (tối thiểu ${minChars})`
            ) : (
              'Đã đủ độ dài tối thiểu'
            )}
          </span>
          <span className="font-semibold tabular-nums text-slate-500">
            {currentText.length}/{maxChars} ký tự
          </span>
        </div>

        {!isSubmitted && (
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className={`mt-1 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-[1em] font-semibold text-white transition-all ${
              canSubmit
                ? 'cursor-pointer hover:opacity-95 active:scale-[0.99]'
                : 'cursor-not-allowed opacity-45'
            }`}
            style={{ backgroundColor: 'var(--color-primary)' }}
          >
            <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Gửi câu trả lời</span>
          </button>
        )}
      </div>

      {isSubmitted && (
        <div className="mt-5 flex flex-col gap-4" role="status">
          {card.hint && card.hint.trim() !== '' && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 @lg:p-5">
              <div className="flex items-center gap-2">
                <Lightbulb
                  className="h-5 w-5 shrink-0 text-[#0068B8]"
                  aria-hidden="true"
                />
                <p className="text-[1em] font-bold text-[#0068B8]">
                  Gợi ý trả lời
                </p>
              </div>
              <RichText
                text={card.hint}
                className={`mt-2 text-slate-800 ${CARD_TYPOGRAPHY.body}`}
              />
            </div>
          )}

          {criteriaList.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 @lg:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[1em] font-bold text-slate-900">
                  Tự kiểm tra theo tiêu chí
                </p>
                <span className="text-[0.86em] font-semibold tabular-nums text-slate-600">
                  {checkedCount}/{criteriaList.length} tiêu chí
                </span>
              </div>
              <div className="flex flex-col gap-2.5">
                {criteriaList.map((criterion, idx) => {
                  const isChecked = checkedSet.has(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="checkbox"
                      aria-checked={isChecked}
                      onClick={() => onToggleCriterion?.(idx)}
                      className={`flex min-h-[46px] w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        isChecked
                          ? 'border-emerald-300 bg-emerald-50/80 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                          isChecked
                            ? 'border-[#53833A] bg-[#53833A] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isChecked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      </span>
                      <span className={`min-w-0 flex-1 ${CARD_TYPOGRAPHY.body}`}>
                        <RichText text={criterion} inline />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
