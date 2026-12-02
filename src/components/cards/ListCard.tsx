import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Layers,
  Package,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
} from 'lucide-react';
import { ListCardData } from '../../types/lesson';

interface ListCardProps {
  card: ListCardData;
}

function renderListIcon(iconName?: string) {
  const iconClass = 'h-5 w-5 shrink-0';
  switch (iconName?.toLowerCase()) {
    case 'tag':
      return <Tag className={iconClass} aria-hidden="true" />;
    case 'layers':
      return <Layers className={iconClass} aria-hidden="true" />;
    case 'check-circle':
    case 'check':
      return <CheckCircle2 className={iconClass} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={iconClass} aria-hidden="true" />;
    case 'star':
      return <Star className={iconClass} aria-hidden="true" />;
    case 'alert':
    case 'alert-circle':
      return <AlertCircle className={iconClass} aria-hidden="true" />;
    case 'clock':
      return <Clock className={iconClass} aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck className={iconClass} aria-hidden="true" />;
    case 'package':
      return <Package className={iconClass} aria-hidden="true" />;
    case 'award':
      return <Award className={iconClass} aria-hidden="true" />;
    default:
      return <ArrowRight className={iconClass} aria-hidden="true" />;
  }
}

export function ListCard({ card }: ListCardProps) {
  return (
    <article className="flex h-full flex-col justify-center rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
      <div className="mb-6">
        <p className="mb-1 text-base font-medium text-slate-500">
          Điểm chính · {card.items.length} nội dung
        </p>
        <h2
          className="text-xl sm:text-2xl font-bold leading-snug"
          style={{ color: 'var(--color-accent)' }}
        >
          {card.title}
        </h2>
      </div>

      <ul className="divide-y divide-slate-200 border-y border-slate-200">
        {card.items.map((rawItem, idx) => {
          const item =
            typeof rawItem === 'string' ? { text: rawItem, icon: undefined } : rawItem;

          return (
            <li key={idx} className="flex items-start gap-4 py-4">
              <div
                className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100"
                style={{ color: 'var(--color-primary)' }}
              >
                {renderListIcon(item.icon)}
              </div>
              <div className="flex-1 pt-1">
                <p className="text-base sm:text-lg leading-relaxed text-slate-800">
                  {item.text}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </article>
  );
}
