import { StepsCardData } from '../../types/lesson';
import { RichText } from '../RichText';
import { CardHeader } from './CardHeader';

interface StepsCardProps {
  card: StepsCardData;
}

export function StepsCard({ card }: StepsCardProps) {
  return (
    <article className="flex h-full flex-col justify-center rounded-2xl border border-slate-200 bg-white p-5 @lg:p-8 shadow-sm">
      <CardHeader
        title={card.title}
        inlineTitle
        titleClassName="text-[1.26em] @lg:text-[1.42em] font-bold leading-snug"
      />

      <ol className="relative flex flex-col">
        {card.steps.map((step, idx) => {
          const isLast = idx === card.steps.length - 1;
          return (
            <li key={idx} className="relative flex gap-3.5 pb-6 last:pb-0">
              {!isLast && (
                <div
                  className="absolute left-5 top-11 bottom-0 w-0.5 bg-slate-200"
                  aria-hidden="true"
                />
              )}

              <div
                className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[0.94em] font-bold text-white tabular-nums"
                style={{ backgroundColor: 'var(--color-primary)' }}
              >
                {String(idx + 1).padStart(2, '0')}
              </div>

              <div className="min-w-0 flex-1 pt-0.5">
                <h3 className="text-[1.08em] font-bold text-slate-900 leading-snug">
                  <RichText text={step.title} inline />
                </h3>
                {step.description && (
                  <RichText
                    text={step.description}
                    className="mt-1.5 text-[1em] leading-relaxed text-slate-700"
                  />
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </article>
  );
}
