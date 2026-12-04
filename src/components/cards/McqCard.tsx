import { CheckCircle2, XCircle } from 'lucide-react';
import { McqAnswerState, McqCardData } from '../../types/lesson';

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
    <article className="flex h-full flex-col justify-center rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
      <div className="mb-5">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-base font-medium text-slate-500">
          <span>Câu hỏi trắc nghiệm</span>
          {card.bloom && (
            <>
              <span aria-hidden="true">·</span>
              <span>Mức độ: {card.bloom}</span>
            </>
          )}
          {card.points !== undefined && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{card.points} điểm</span>
            </>
          )}
        </div>
        <h2
          className="text-xl sm:text-2xl font-bold leading-snug"
          style={{ color: 'var(--color-accent)' }}
        >
          {card.question}
        </h2>
      </div>

      <div className="flex flex-col gap-3" role="radiogroup" aria-label={card.question}>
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
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-base font-bold ${labelBadgeClasses}`}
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

              <span className="flex-1 text-base sm:text-lg leading-snug font-medium">
                {optionText}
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
          className={`mt-5 rounded-xl border p-4 sm:p-5 ${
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
              className="text-lg font-bold"
              style={{
                color: isCorrect ? 'var(--color-success)' : 'var(--color-primary)',
              }}
            >
              {isCorrect ? 'Chính xác!' : 'Chưa chính xác'}
            </p>
          </div>
          {card.explain && (
            <p className="mt-2 text-base leading-relaxed text-slate-800">
              {card.explain}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
