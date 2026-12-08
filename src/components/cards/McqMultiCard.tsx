import { useEffect, useState } from 'react';
import { Check, CheckCircle2, XCircle } from 'lucide-react';
import { McqAnswerState, McqMultiCardData } from '../../types/lesson';
import { RichText } from '../RichText';
import { stripRichTextMarkers } from '../../utils/richText';
import { CardHeader } from './CardHeader';
import { CARD_TYPOGRAPHY } from '../../utils/typography';

interface McqMultiCardProps {
  card: McqMultiCardData;
  answerState?: McqAnswerState;
  onSubmitAnswer: (selectedIndices: number[]) => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function McqMultiCard({
  card,
  answerState,
  onSubmitAnswer,
}: McqMultiCardProps) {
  const isTrueFalse = card.variant === 'true_false';
  const isAnswered = answerState !== undefined;
  const isCorrect = answerState?.isCorrect ?? false;

  const [draftSelected, setDraftSelected] = useState<number[]>(
    answerState?.selectedIndices ?? [],
  );

  useEffect(() => {
    setDraftSelected(answerState?.selectedIndices ?? []);
  }, [answerState, card]);

  const activeSelection = isAnswered
    ? answerState?.selectedIndices ?? []
    : draftSelected;

  const handleOptionClick = (idx: number) => {
    if (isAnswered) return;

    if (isTrueFalse) {
      // Đúng/Sai submits immediately on tap
      onSubmitAnswer([idx]);
      return;
    }

    setDraftSelected((prev) =>
      prev.includes(idx)
        ? prev.filter((item) => item !== idx)
        : [...prev, idx].sort((a, b) => a - b),
    );
  };

  const handleConfirmMulti = () => {
    if (isAnswered || draftSelected.length === 0) return;
    onSubmitAnswer([...draftSelected].sort((a, b) => a - b));
  };

  return (
    <article className={CARD_TYPOGRAPHY.cardSurface}>
      <CardHeader
        title={card.question}
        context={card.context}
        variant="question"
        points={card.points ?? 1}
        instruction={
          !isTrueFalse && !isAnswered ? (
            <p className={`mt-1.5 ${CARD_TYPOGRAPHY.instruction}`}>
              Chọn tất cả đáp án đúng rồi bấm Kiểm tra đáp án.
            </p>
          ) : undefined
        }
      />

      <div
        className={`flex flex-col gap-3 ${isTrueFalse ? '@lg:flex-row' : ''}`}
        role="group"
        aria-label={stripRichTextMarkers(card.question)}
      >
        {card.options.map((optionText, idx) => {
          const isSelected = activeSelection.includes(idx);
          const isOptionCorrect = card.answers.includes(idx);

          let containerStyle: React.CSSProperties | undefined;
          let containerClasses = isSelected
            ? 'bg-blue-50/70 text-slate-900'
            : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-400 hover:bg-slate-100';
          let badgeClasses = isSelected
            ? 'text-white border-transparent'
            : 'bg-white border-slate-300 text-slate-700';

          if (!isAnswered && isSelected) {
            containerStyle = { borderColor: 'var(--color-accent)' };
          }

          if (isAnswered) {
            if (isOptionCorrect) {
              containerClasses = 'bg-emerald-50/70 text-slate-900';
              containerStyle = { borderColor: 'var(--color-success)' };
              badgeClasses = 'text-white border-transparent';
            } else if (isSelected && !isOptionCorrect) {
              containerClasses = 'bg-red-50/70 text-slate-900';
              containerStyle = { borderColor: 'var(--color-primary)' };
              badgeClasses = 'text-white border-transparent';
            } else {
              containerClasses = 'border-slate-200 bg-white text-slate-500 opacity-75';
            }
          }

          return (
            <button
              key={idx}
              type="button"
              disabled={isAnswered}
              onClick={() => handleOptionClick(idx)}
              aria-pressed={isSelected}
              style={containerStyle}
              className={`flex min-h-[56px] w-full items-center gap-4 rounded-xl border-2 px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${containerClasses} ${
                isAnswered ? 'cursor-default' : 'cursor-pointer active:scale-[0.99]'
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-[0.94em] font-bold ${badgeClasses}`}
                style={
                  isAnswered && isOptionCorrect
                    ? { backgroundColor: 'var(--color-success)' }
                    : isAnswered && isSelected && !isOptionCorrect
                      ? { backgroundColor: 'var(--color-primary)' }
                      : !isAnswered && isSelected
                        ? { backgroundColor: 'var(--color-accent)' }
                        : undefined
                }
              >
                {!isTrueFalse && isSelected && !isAnswered ? (
                  <Check className="h-5 w-5" aria-hidden="true" />
                ) : (
                  OPTION_LABELS[idx] ?? idx + 1
                )}
              </span>

              <span className={`min-w-0 flex-1 font-medium ${CARD_TYPOGRAPHY.body}`}>
                <RichText text={optionText} inline />
              </span>

              {isAnswered && isOptionCorrect && (
                <CheckCircle2
                  className="h-6 w-6 shrink-0"
                  style={{ color: 'var(--color-success)' }}
                  aria-hidden="true"
                />
              )}
              {isAnswered && isSelected && !isOptionCorrect && (
                <XCircle
                  className="h-6 w-6 shrink-0"
                  style={{ color: 'var(--color-primary)' }}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {!isTrueFalse && !isAnswered && (
        <button
          type="button"
          onClick={handleConfirmMulti}
          disabled={draftSelected.length === 0}
          className={`mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl px-5 py-3 text-[0.96em] font-semibold text-white transition-transform ${
            draftSelected.length === 0
              ? 'opacity-50 cursor-not-allowed'
              : 'active:scale-[0.99] cursor-pointer'
          }`}
          style={{ backgroundColor: 'var(--color-primary)' }}
        >
          Kiểm tra đáp án
        </button>
      )}

      {isAnswered && (
        <div
          role="status"
          className={`mt-5 rounded-xl border p-4 @lg:p-5 ${
            isCorrect ? 'bg-emerald-50/70' : 'bg-red-50/70'
          }`}
          style={{
            borderColor: isCorrect ? 'var(--color-success)' : 'var(--color-primary)',
          }}
        >
          <div className="flex items-center gap-2.5">
            {isCorrect ? (
              <CheckCircle2
                className="h-6 w-6 shrink-0"
                style={{ color: 'var(--color-success)' }}
                aria-hidden="true"
              />
            ) : (
              <XCircle
                className="h-6 w-6 shrink-0"
                style={{ color: 'var(--color-primary)' }}
                aria-hidden="true"
              />
            )}
            <p
              className="text-[1.06em] font-bold"
              style={{
                color: isCorrect ? 'var(--color-success)' : 'var(--color-primary)',
              }}
            >
              {isCorrect ? 'Chính xác!' : 'Chưa chính xác'}
            </p>
          </div>
          {card.explain && (
            <RichText
              text={card.explain}
              className={`mt-2 text-slate-800 ${CARD_TYPOGRAPHY.body}`}
            />
          )}
        </div>
      )}
    </article>
  );
}
