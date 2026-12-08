import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { TitleCardData } from '../../types/lesson';
import { useResolvedMediaUrl } from '../../context/MediaContext';
import { ImageLightbox } from './ImageLightbox';
import { RichText } from '../RichText';
import { stripRichTextMarkers } from '../../utils/richText';
import { toSingleLineText } from '../../utils/keepTogether';
import { CARD_TYPOGRAPHY } from '../../utils/typography';

interface TitleCardProps {
  card: TitleCardData;
  lessonTitle: string;
  onStart: () => void;
}

export function TitleCard({ card, lessonTitle, onStart }: TitleCardProps) {
  const [imageError, setImageError] = useState(false);
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const imageSrc = useResolvedMediaUrl(card.image);

  useEffect(() => {
    setImageError(false);
    setIsZoomOpen(false);
  }, [imageSrc]);

  const hasValidImage = Boolean(imageSrc && !imageError);

  return (
    <div className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="relative flex-1 min-h-[260px] @lg:min-h-[320px] bg-slate-900 overflow-hidden">
        {hasValidImage && imageSrc ? (
          <button
            type="button"
            onClick={() => setIsZoomOpen(true)}
            aria-label={`Phóng to ảnh: ${toSingleLineText(stripRichTextMarkers(card.title || lessonTitle))}`}
            className="block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-white"
          >
            <img
              src={imageSrc}
              alt={toSingleLineText(stripRichTextMarkers(card.title || lessonTitle))}
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="h-full w-full object-cover"
            />
          </button>
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 p-8">
            <BookOpen className="h-16 w-16 text-slate-500" aria-hidden="true" />
          </div>
        )}

        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/15"
          aria-hidden="true"
        />

        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 @lg:p-8 text-white">
          <p className={`mb-2 font-medium text-slate-200 ${CARD_TYPOGRAPHY.instruction} !text-slate-200`}>
            Bài học
          </p>
          <h1
            className={`text-balance whitespace-pre-line tracking-tight text-white ${CARD_TYPOGRAPHY.titleHero}`}
          >
            <RichText text={card.title} inline />
          </h1>
          {card.subtitle && (
            <RichText
              text={card.subtitle}
              onDark
              className={`mt-3 text-slate-200 ${CARD_TYPOGRAPHY.body}`}
            />
          )}
        </div>
      </div>

      {hasValidImage && (
        <p className="border-t border-slate-100 bg-slate-50 px-4 py-1 text-center text-[0.7647em] text-slate-500">
          Chạm để phóng to
        </p>
      )}

      <div className="flex flex-col @lg:flex-row @lg:items-center @lg:justify-between gap-4 border-t border-slate-200 bg-white p-4 @lg:p-6">
        <p className={CARD_TYPOGRAPHY.instruction}>
          Vuốt sang trái hoặc bấm nút để bắt đầu bài học.
        </p>
        <button
          type="button"
          onClick={onStart}
          className="inline-flex min-h-[48px] min-w-[44px] items-center justify-center gap-2 rounded-xl px-6 py-3 text-[0.95em] font-semibold text-white transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
          style={{ backgroundColor: 'var(--color-primary)' }}
        >
          <span>Bắt đầu học</span>
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {isZoomOpen && hasValidImage && imageSrc && (
        <ImageLightbox
          src={imageSrc}
          alt={toSingleLineText(stripRichTextMarkers(card.title || lessonTitle))}
          onClose={() => setIsZoomOpen(false)}
        />
      )}
    </div>
  );
}
