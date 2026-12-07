import { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { TextImageCardData } from '../../types/lesson';
import { useResolvedMediaUrl } from '../../context/MediaContext';
import { ImageLightbox } from './ImageLightbox';
import { RichText } from '../RichText';
import { stripRichTextMarkers } from '../../utils/richText';

interface TextImageCardProps {
  card: TextImageCardData;
}

export function TextImageCard({ card }: TextImageCardProps) {
  const [imageError, setImageError] = useState(false);
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const imageSrc = useResolvedMediaUrl(card.image);

  useEffect(() => {
    setImageError(false);
    setIsZoomOpen(false);
  }, [imageSrc]);

  const pos = card.imagePosition ?? 'top';
  const isHorizontal = pos === 'left' || pos === 'right';
  const hasValidImage = Boolean(imageSrc && !imageError);

  const mediaBlock = (
    <div className={isHorizontal ? 'w-full @xl:w-1/2' : 'w-full'}>
      <div
        className={`overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${
          isHorizontal
            ? 'w-full @xl:min-h-[260px]'
            : 'w-full aspect-[4/3] max-h-[300px]'
        }`}
      >
        {hasValidImage && imageSrc ? (
          <button
            type="button"
            onClick={() => setIsZoomOpen(true)}
            aria-label={`Phóng to ảnh: ${stripRichTextMarkers(card.title)}`}
            className="block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-[#0068B8]"
          >
            <img
              src={imageSrc}
              alt={stripRichTextMarkers(card.title)}
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="h-full w-full object-cover"
            />
          </button>
        ) : (
          <div className="flex h-full min-h-[200px] w-full flex-col items-center justify-center gap-2 bg-slate-100 p-6 text-slate-500">
            <ImageIcon className="h-10 w-10" aria-hidden="true" />
            <span className="text-[0.94em] font-medium">Hình ảnh minh họa</span>
          </div>
        )}
      </div>
      {hasValidImage && (
        <p className="mt-1.5 text-center text-[0.82em] text-slate-500">
          Chạm để phóng to
        </p>
      )}
    </div>
  );

  const textBlock = (
    <div
      className={`flex flex-col justify-center min-w-0 ${
        isHorizontal ? 'w-full @xl:w-1/2' : 'w-full'
      }`}
    >
      <h2
        className="text-[1.26em] @lg:text-[1.42em] font-bold leading-snug"
        style={{ color: 'var(--color-accent)' }}
      >
        <RichText text={card.title} inline />
      </h2>
      <RichText
        text={card.body}
        className="mt-3.5 text-[1em] leading-relaxed text-slate-700"
      />
    </div>
  );

  return (
    <article className="flex h-full flex-col justify-center rounded-2xl border border-slate-200 bg-white p-5 @lg:p-8 shadow-sm">
      <div
        className={`flex gap-6 ${
          pos === 'bottom'
            ? 'flex-col-reverse'
            : pos === 'left'
              ? 'flex-col @xl:flex-row @xl:items-stretch'
              : pos === 'right'
                ? 'flex-col @xl:flex-row-reverse @xl:items-stretch'
                : 'flex-col'
        }`}
      >
        {imageSrc && mediaBlock}
        {textBlock}
      </div>

      {isZoomOpen && hasValidImage && imageSrc && (
        <ImageLightbox
          src={imageSrc}
          alt={card.title}
          onClose={() => setIsZoomOpen(false)}
        />
      )}
    </article>
  );
}
