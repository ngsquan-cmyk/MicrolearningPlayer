import { StepsCardData } from '../../types/lesson';
import { RichText } from '../RichText';
import { CardHeader } from './CardHeader';
import { CARD_TYPOGRAPHY } from '../../utils/typography';

interface StepsCardProps {
  card: StepsCardData;
}

export function StepsCard({ card }: StepsCardProps) {
  return (
    <article className={CARD_TYPOGRAPHY.cardSurface}>
      <CardHeader title={card.title} variant="content" inlineTitle />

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
                <h3 className={`font-bold text-slate-900 leading-[1.3] text-[1em] @lg:text-[1.0588em]`}>
                  <RichText text={step.title} inline />
                </h3>
                {step.description && (
                  <RichText
                    text={step.description}
                    className={`mt-1.5 text-slate-700 ${CARD_TYPOGRAPHY.body}`}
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
