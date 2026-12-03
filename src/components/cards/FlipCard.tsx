import { useState } from 'react';
import { RotateCw } from 'lucide-react';
import { FlipCardData } from '../../types/lesson';

interface FlipCardProps {
  card: FlipCardData;
}

export function FlipCard({ card }: FlipCardProps) {
  const [flippedMap, setFlippedMap] = useState<Record<number, boolean>>({});

  const toggleCard = (idx: number) => {
    setFlippedMap((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const flippedCount = Object.values(flippedMap).filter(Boolean).length;

  return (
    <article className="flex h-full flex-col justify-center rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="mb-1 text-base font-medium text-slate-500">
            Chạm vào từng thẻ để lật xem giải thích
          </p>
          <h2
            className="text-xl sm:text-2xl font-bold leading-snug"
            style={{ color: 'var(--color-accent)' }}
          >
            {card.title}
          </h2>
        </div>
        <span className="text-base font-medium tabular-nums text-slate-500">
          Đã lật {flippedCount}/{card.items.length}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {card.items.map((item, idx) => {
          const isFlipped = Boolean(flippedMap[idx]);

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
                <div
                  className="flip-face [grid-area:1/1] flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-6 transition-colors group-hover:border-slate-300"
                >
                  <div className="flex-1">
                    <p className="mb-1 text-base font-medium text-slate-500">
                      Mặt trước · Thuật ngữ {idx + 1}
                    </p>
                    <p className="text-lg sm:text-xl font-bold text-slate-900">
                      {item.front}
                    </p>
                  </div>
                  <span
                    className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-700"
                    aria-hidden="true"
                  >
                    <RotateCw className="h-5 w-5" />
                  </span>
                </div>

                {/* Back Face */}
                <div
                  className="flip-face flip-face-back [grid-area:1/1] flex items-center justify-between gap-4 rounded-2xl border p-5 sm:p-6 text-white"
                  style={{
                    backgroundColor: 'var(--color-accent)',
                    borderColor: 'var(--color-accent)',
                  }}
                >
                  <div className="flex-1">
                    <p className="mb-1 text-base font-medium text-blue-100">
                      Mặt sau · {item.front}
                    </p>
                    <p className="text-base sm:text-lg leading-relaxed text-white">
                      {item.back}
                    </p>
                  </div>
                  <span
                    className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl bg-white/15 text-white"
                    aria-hidden="true"
                  >
                    <RotateCw className="h-5 w-5" />
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </article>
  );
}
