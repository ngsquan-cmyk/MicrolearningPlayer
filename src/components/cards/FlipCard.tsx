import { useState } from 'react';
import { Check, RotateCw } from 'lucide-react';
import { FlipCardData } from '../../types/lesson';
import { RichText } from '../RichText';
import { applyKeepTogether } from '../../utils/keepTogether';
import { CARD_TYPOGRAPHY } from '../../utils/typography';

interface FlipCardProps {
  card: FlipCardData;
}

export function FlipCard({ card }: FlipCardProps) {
  const [flippedMap, setFlippedMap] = useState<Record<number, boolean>>({});
  const [everFlippedMap, setEverFlippedMap] = useState<Record<number, boolean>>({});

  const toggleCard = (idx: number) => {
    setFlippedMap((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
    setEverFlippedMap((prev) => (prev[idx] ? prev : { ...prev, [idx]: true }));
  };

  const everFlippedCount = card.items.reduce(
    (count, _, idx) => count + (everFlippedMap[idx] ? 1 : 0),
    0
  );

  return (
    <article className={CARD_TYPOGRAPHY.cardSurface}>
      <div className="mb-4 @lg:mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2
            className={`text-balance whitespace-pre-line ${CARD_TYPOGRAPHY.contentTitle}`}
            style={{ color: 'var(--color-accent)' }}
          >
            <RichText text={card.title} inline />
          </h2>
          {card.instruction?.trim() && (
            <RichText
              text={card.instruction}
              className={`mt-1.5 ${CARD_TYPOGRAPHY.instruction}`}
            />
          )}
        </div>
        <span className={`shrink-0 tabular-nums ${CARD_TYPOGRAPHY.pointsBadge} !text-slate-500`}>
          Đã lật {everFlippedCount}/{card.items.length}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {card.items.map((item, idx) => {
          const isFlipped = Boolean(flippedMap[idx]);
          const hasBeenFlipped = Boolean(everFlippedMap[idx]);
          const smallLabel = item.label?.trim();

          return (
            <button
              key={idx}
              type="button"
              onClick={() => toggleCard(idx)}
              aria-pressed={isFlipped}
              className="flip-perspective group w-full min-h-[120px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer rounded-2xl"
            >
              <div className={`flip-inner grid ${isFlipped ? 'is-flipped' : ''}`}>
                {/* Front Face */}
                <div className="flip-face relative [grid-area:1/1] flex flex-col justify-center rounded-2xl border border-slate-200 bg-slate-50 p-5 @lg:p-6 transition-colors group-hover:border-slate-300">
                  {hasBeenFlipped && (
                    <span
                      className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-[#53833A]"
                      aria-hidden="true"
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                    </span>
                  )}
                  <div className={hasBeenFlipped ? 'min-w-0 pr-7' : 'min-w-0'}>
                    {smallLabel && (
                      <p className="mb-1 text-[0.8em] font-medium text-slate-500">
                        {applyKeepTogether(smallLabel)}
                      </p>
                    )}
                    <RichText
                      text={item.front}
                      className={`font-bold text-slate-900 ${CARD_TYPOGRAPHY.body}`}
                    />
                  </div>
                  {!hasBeenFlipped && (
                    <span className={`mt-3 inline-flex items-center gap-1.5 ${CARD_TYPOGRAPHY.instruction}`}>
                      <span aria-hidden="true">👆</span>
                      <span>Chạm để xem</span>
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                </div>

                {/* Back Face */}
                <div
                  className="flip-face flip-face-back relative [grid-area:1/1] flex flex-col justify-center rounded-2xl border p-4 @lg:p-6 text-white"
                  style={{
                    backgroundColor: 'var(--color-accent)',
                    borderColor: 'var(--color-accent)',
                  }}
                >
                  <span
                    className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-white"
                    aria-hidden="true"
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                  </span>
                  <div className="min-w-0 pr-7">
                    {smallLabel && (
                      <p className="mb-1 text-[0.7647em] font-medium text-blue-100">
                        {applyKeepTogether(smallLabel)}
                      </p>
                    )}
                    <RichText
                      text={item.back}
                      onDark
                      className={`text-white ${CARD_TYPOGRAPHY.body}`}
                    />
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </article>
  );
}
