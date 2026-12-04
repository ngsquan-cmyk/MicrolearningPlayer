import { StepsCardData } from '../../types/lesson';

interface StepsCardProps {
  card: StepsCardData;
}

export function StepsCard({ card }: StepsCardProps) {
  return (
    <article className="flex h-full flex-col justify-center rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
      <div className="mb-6">
        <p className="mb-1 text-base font-medium text-slate-500">
          Quy trình · {card.steps.length} bước
        </p>
        <h2
          className="text-xl sm:text-2xl font-bold leading-snug"
          style={{ color: 'var(--color-accent)' }}
        >
          {card.title}
        </h2>
      </div>

      <ol className="relative flex flex-col">
        {card.steps.map((step, idx) => {
          const isLast = idx === card.steps.length - 1;
          return (
            <li key={idx} className="relative flex gap-4 pb-6 last:pb-0">
              {!isLast && (
                <div
                  className="absolute left-5 top-11 bottom-0 w-0.5 bg-slate-200"
                  aria-hidden="true"
                />
              )}

              <div
                className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-base font-bold text-white tabular-nums"
                style={{ backgroundColor: 'var(--color-primary)' }}
              >
                {String(idx + 1).padStart(2, '0')}
              </div>

              <div className="flex-1 pt-0.5">
                <h3 className="text-lg font-bold text-slate-900 leading-snug">
                  {step.title}
                </h3>
                {step.description && (
                  <p className="mt-1.5 text-base leading-relaxed text-slate-700">
                    {step.description}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </article>
  );
}
