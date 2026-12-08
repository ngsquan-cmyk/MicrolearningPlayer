import { CheckCircle2, XCircle } from 'lucide-react';
import { McqAnswerState, McqCardData } from '../../types/lesson';
import { RichText } from '../RichText';
import { stripRichTextMarkers } from '../../utils/richText';
import { CardHeader } from './CardHeader';
import { CARD_TYPOGRAPHY } from '../../utils/typography';

interface McqCardProps {
  card: McqCardData;
  answerState?: McqAnswerState;
  onSelectOption: (optionIndex: number) => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

export function McqCard({ card, answerState, onSelectOption }: McqCardProps) {
  const isAnswered = answerState !== undefined;
  const isCorrect = answerState?.isCorrect ?? false;

  return (
    <article className={CARD_TYPOGRAPHY.cardSurface}>
      <CardHeader
        title={card.question}
        context={card.context}
        variant="question"
        points={card.points ?? 1}
      />

      <div
        className="flex flex-col gap-3"
        role="radiogroup"
        aria-label={stripRichTextMarkers(card.question)}
      >
        {card.options.map((optionText, idx) => {
          const isSelected = answerState?.selectedIndex === idx;
          const isOptionCorrect = idx === card.answer;

          let containerStyle: React.CSSProperties | undefined;
          let containerClasses =
            'border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-400 hover:bg-slate-100';
          let labelBadgeClasses = 'bg-white border-slate-300 text-slate-700';

          if (isAnswered) {
            if (isOptionCorrect) {
              containerClasses = 'bg-emerald-50/70 text-slate-900';
              containerStyle = { borderColor: 'var(--color-success)' };
              labelBadgeClasses = 'text-white border-transparent';
            } else if (isSelected && !isOptionCorrect) {
              containerClasses = 'bg-red-50/70 text-slate-900';
              containerStyle = { borderColor: 'var(--color-primary)' };
              labelBadgeClasses = 'text-white border-transparent';
            } else {
              containerClasses = 'border-slate-200 bg-white text-slate-500 opacity-75';
            }
          }

          return (
            <button
              key={idx}
              type="button"
              disabled={isAnswered}
              onClick={() => onSelectOption(idx)}
              role="radio"
              aria-checked={isSelected}
              style={containerStyle}
              className={`flex min-h-[56px] w-full items-center gap-4 rounded-xl border-2 px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${containerClasses} ${
                isAnswered ? 'cursor-default' : 'cursor-pointer active:scale-[0.99]'
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-[0.94em] font-bold ${labelBadgeClasses}`}
                style={
                  isAnswered && isOptionCorrect
                    ? { backgroundColor: 'var(--color-success)' }
                    : isAnswered && isSelected && !isOptionCorrect
                      ? { backgroundColor: 'var(--color-primary)' }
                      : undefined
                }
              >
                {OPTION_LABELS[idx] ?? idx + 1}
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
          {(() => {
            const perOption = card.optionFeedback?.[answerState.selectedIndex];
            const feedbackText =
              perOption && perOption.trim() ? perOption : card.explain;
            if (!feedbackText) return null;
            return (
              <RichText
                text={feedbackText}
                className={`mt-2 text-slate-800 ${CARD_TYPOGRAPHY.body}`}
              />
            );
          })()}
        </div>
      )}
    </article>
  );
}
