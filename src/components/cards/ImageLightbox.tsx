import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';

interface ImageLightboxProps {
  src: string;
  alt: string;
  onClose: () => void;
}

type ViewMode = 'fit' | 'actual';

const MIN_SCALE = 1;
const MAX_SCALE = 4;

function clampScale(val: number): number {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, val));
}

function getTouchDistance(t1: React.Touch, t2: React.Touch): number {
  return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
}

export function ImageLightbox({ src, alt, onClose }: ImageLightboxProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('fit');
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const scaleRef = useRef(1);
  const viewModeRef = useRef<ViewMode>('fit');
  const translateRef = useRef({ x: 0, y: 0 });
  const pinchRef = useRef<{
    startDist: number;
    startScale: number;
  } | null>(null);
  const panRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  scaleRef.current = scale;
  viewModeRef.current = viewMode;
  translateRef.current = translate;

  const canPan = viewMode === 'actual' || scale > 1;

  const resetToFit = () => {
    setIsInteracting(false);
    setViewMode('fit');
    setScale(1);
    setTranslate({ x: 0, y: 0 });
  };

  const handleToggleActualSize = () => {
    setIsInteracting(false);
    if (viewMode === 'actual' && scale === 1) {
      resetToFit();
    } else {
      setViewMode('actual');
      setScale(1);
      setTranslate({ x: 0, y: 0 });
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        e.stopPropagation();
        setScale((s) => clampScale(Number((s + 0.5).toFixed(2))));
      } else if (e.key === '-') {
        e.stopPropagation();
        setScale((s) => {
          const next = clampScale(Number((s - 0.5).toFixed(2)));
          if (next <= 1 && viewModeRef.current === 'fit') {
            setTranslate({ x: 0, y: 0 });
          }
          return next;
        });
      } else if (e.key === '0') {
        e.stopPropagation();
        resetToFit();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const handleZoomIn = () => {
    setIsInteracting(false);
    setScale((s) => clampScale(Number((s + 0.5).toFixed(2))));
  };

  const handleZoomOut = () => {
    setIsInteracting(false);
    setScale((s) => {
      const next = clampScale(Number((s - 0.5).toFixed(2)));
      if (next <= 1 && viewModeRef.current === 'fit') {
        setTranslate({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (e.touches.length === 2) {
      setIsInteracting(true);
      panRef.current = null;
      pinchRef.current = {
        startDist: getTouchDistance(e.touches[0], e.touches[1]),
        startScale: scaleRef.current,
      };
    } else if (e.touches.length === 1) {
      setIsInteracting(true);
      panRef.current = {
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        origX: translateRef.current.x,
        origY: translateRef.current.y,
        moved: false,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (e.touches.length === 2 && pinchRef.current) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      if (pinchRef.current.startDist > 0) {
        const nextScale = clampScale(
          pinchRef.current.startScale * (dist / pinchRef.current.startDist),
        );
        setScale(nextScale);
        if (nextScale <= 1.01 && viewModeRef.current === 'fit') {
          setTranslate({ x: 0, y: 0 });
        }
      }
    } else if (
      e.touches.length === 1 &&
      panRef.current &&
      (viewModeRef.current === 'actual' || scaleRef.current > 1)
    ) {
      const dx = e.touches[0].clientX - panRef.current.startX;
      const dy = e.touches[0].clientY - panRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        panRef.current.moved = true;
      }
      setTranslate({
        x: panRef.current.origX + dx,
        y: panRef.current.origY + dy,
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (e.touches.length < 2) {
      pinchRef.current = null;
    }
    if (e.touches.length === 0) {
      panRef.current = null;
      setIsInteracting(false);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (viewModeRef.current !== 'actual' && scaleRef.current <= 1) return;
    setIsInteracting(true);
    panRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: translateRef.current.x,
      origY: translateRef.current.y,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (
      !panRef.current ||
      (viewModeRef.current !== 'actual' && scaleRef.current <= 1)
    ) {
      return;
    }
    const dx = e.clientX - panRef.current.startX;
    const dy = e.clientY - panRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      panRef.current.moved = true;
    }
    setTranslate({
      x: panRef.current.origX + dx,
      y: panRef.current.origY + dy,
    });
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    e.stopPropagation();
    panRef.current = null;
    setIsInteracting(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setScale((s) => {
      const next = clampScale(Number((s + delta).toFixed(2)));
      if (next <= 1 && viewModeRef.current === 'fit') {
        setTranslate({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const statusLabel =
    viewMode === 'fit'
      ? scale === 1
        ? 'Vừa khung'
        : `Vừa khung ×${Number(scale.toFixed(1))}`
      : `${Math.round(scale * 100)}%`;

  const imgStyle: React.CSSProperties =
    viewMode === 'actual' && naturalSize
      ? {
          width: `${naturalSize.width}px`,
          height: `${naturalSize.height}px`,
          maxWidth: 'none',
          maxHeight: 'none',
          transform: `translate3d(${translate.x}px, ${translate.y}px, 0) scale(${scale})`,
        }
      : {
          transform: `translate3d(${translate.x}px, ${translate.y}px, 0) scale(${scale})`,
        };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt || 'Xem ảnh phóng to'}
      data-mm-lightbox="true"
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[100] flex flex-col bg-slate-950/95 text-white select-none"
    >
      {/* Top Toolbar: Fit / 100% / Zoom Controls & Close */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4 sm:py-3">
        <span className="truncate text-sm sm:text-base font-semibold tabular-nums text-slate-200">
          {statusLabel}
        </span>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {(viewMode === 'actual' || scale > 1) && (
            <button
              type="button"
              onClick={resetToFit}
              aria-label="Vừa khung hiển thị"
              title="Vừa khung hiển thị"
              className="inline-flex min-h-[40px] sm:min-h-[44px] items-center justify-center gap-1 rounded-xl bg-white/10 px-2.5 sm:px-3 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Vừa khung</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleActualSize}
            aria-pressed={viewMode === 'actual' && scale === 1}
            aria-label="Xem kích thước thật 100%"
            title="Xem kích thước thật 100%"
            className={`inline-flex min-h-[40px] sm:min-h-[44px] min-w-[52px] items-center justify-center rounded-xl px-2.5 sm:px-3 text-sm font-bold tabular-nums transition-colors cursor-pointer ${
              viewMode === 'actual' && scale === 1
                ? 'bg-[#0068B8] text-white'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            100%
          </button>

          <button
            type="button"
            onClick={handleZoomOut}
            disabled={scale <= MIN_SCALE}
            aria-label="Thu nhỏ ảnh"
            className="flex min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 disabled:opacity-40 cursor-pointer"
          >
            <ZoomOut className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleZoomIn}
            disabled={scale >= MAX_SCALE}
            aria-label="Phóng to ảnh"
            className="flex min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 disabled:opacity-40 cursor-pointer"
          >
            <ZoomIn className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem ảnh"
            className="ml-0.5 flex min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Zoomable Stage (fit by default, actual pixel size on 100%) */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        onClick={() => {
          if (!canPan) onClose();
        }}
        className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden touch-none p-3 sm:p-4 ${
          canPan ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-out'
        }`}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setNaturalSize({
                width: img.naturalWidth,
                height: img.naturalHeight,
              });
            }
          }}
          onClick={(e) => e.stopPropagation()}
          style={imgStyle}
          className={`${
            viewMode === 'actual'
              ? 'shrink-0 select-none'
              : 'max-h-full max-w-full object-contain select-none'
          } ${
            isInteracting ? 'transition-none' : 'transition-transform duration-150'
          }`}
        />
      </div>

      <p className="shrink-0 pb-3 pt-1 text-center text-xs sm:text-sm text-slate-300">
        {viewMode === 'actual'
          ? 'Kéo để di chuyển ảnh · Bấm Vừa khung hoặc 100% để thu gọn'
          : 'Mặc định vừa khung · Bấm 100% để xem kích thước thật · ✕ để đóng'}
      </p>
    </div>,
    document.body,
  );
}
