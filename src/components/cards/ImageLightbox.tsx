import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ZoomIn, ZoomOut } from 'lucide-react';

interface ImageLightboxProps {
  src: string;
  alt: string;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;

function clampScale(val: number): number {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, val));
}

function getTouchDistance(t1: React.Touch, t2: React.Touch): number {
  return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
}

export function ImageLightbox({ src, alt, onClose }: ImageLightboxProps) {
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState(false);

  const scaleRef = useRef(1);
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
  translateRef.current = translate;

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
          if (next <= 1) setTranslate({ x: 0, y: 0 });
          return next;
        });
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
      if (next <= 1) {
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
        if (nextScale <= 1.01) {
          setTranslate({ x: 0, y: 0 });
        }
      }
    } else if (e.touches.length === 1 && panRef.current && scaleRef.current > 1) {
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
    if (scaleRef.current <= 1) return;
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
    if (!panRef.current || scaleRef.current <= 1) return;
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
      if (next <= 1) setTranslate({ x: 0, y: 0 });
      return next;
    });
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
      {/* Top Toolbar: Zoom Controls & Close */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <span className="text-base font-semibold tabular-nums text-slate-200">
          {Math.round(scale * 100)}%
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={scale <= MIN_SCALE}
            aria-label="Thu nhỏ ảnh"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 disabled:opacity-40 cursor-pointer"
          >
            <ZoomOut className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleZoomIn}
            disabled={scale >= MAX_SCALE}
            aria-label="Phóng to ảnh"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 disabled:opacity-40 cursor-pointer"
          >
            <ZoomIn className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem ảnh"
            className="ml-1 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Zoomable Stage */}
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
          if (scale <= 1) onClose();
        }}
        className={`relative flex flex-1 items-center justify-center overflow-hidden touch-none p-4 ${
          scale > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-out'
        }`}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          onClick={(e) => e.stopPropagation()}
          style={{
            transform: `translate3d(${translate.x}px, ${translate.y}px, 0) scale(${scale})`,
          }}
          className={`max-h-full max-w-full object-contain select-none ${
            isInteracting ? 'transition-none' : 'transition-transform duration-150'
          }`}
        />
      </div>

      <p className="shrink-0 pb-4 pt-1 text-center text-sm text-slate-300">
        Dùng 2 ngón tay hoặc bấm + / − để phóng to · Bấm ✕ để đóng
      </p>
    </div>,
    document.body,
  );
}
