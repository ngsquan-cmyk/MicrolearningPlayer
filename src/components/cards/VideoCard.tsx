import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VideoCardData, VideoProgressState } from '../../types/lesson';
import { CardHeader } from './CardHeader';
import { CARD_TYPOGRAPHY } from '../../utils/typography';
import { useResolvedMediaUrl } from '../../context/MediaContext';
import {
  VideoOrientationMeta,
  computeVideoOrientationMeta,
} from '../../utils/mediaProcessor';

interface VideoCardProps {
  card: VideoCardData;
  mustWatchDefault: boolean;
  progress?: VideoProgressState;
  onProgressChange: (next: VideoProgressState) => void;
  onCommitProgress?: (next: VideoProgressState) => void;
  /** Bật khi học viên xoay điện thoại sang ngang (width > height && height < 500px) hoặc xem trước 667×375 */
  isLandscapeImmersive?: boolean;
  /** Báo cho Player biết lớp phủ toàn màn hình dự phòng đang mở/đóng */
  onImmersiveChange?: (immersive: boolean) => void;
  /** Báo kích thước/tỷ lệ đọc được từ metadata video (hỗ trợ bài cũ chưa lưu tỷ lệ) */
  onMetadataDetected?: (meta: VideoOrientationMeta) => void;
  /** Khổ xem trước trong Editor (nếu có) */
  previewViewport?: 'mobile-portrait' | 'mobile-landscape' | 'desktop';
  /** Khi chạy trong khung xem trước Editor, phủ kín khung preview thay vì phủ toàn cửa sổ trình duyệt */
  containedOverlay?: boolean;
}

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLDivElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type LockableScreenOrientation = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
};

function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

async function lockLandscapeOrientation(): Promise<void> {
  try {
    const orientation =
      typeof screen !== 'undefined'
        ? (screen.orientation as LockableScreenOrientation | undefined)
        : undefined;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
    }
  } catch {
    // Bỏ qua nếu trình duyệt / thiết bị / iframe không cho phép khóa hướng màn hình
  }
}

function unlockScreenOrientation(): void {
  try {
    const orientation =
      typeof screen !== 'undefined'
        ? (screen.orientation as LockableScreenOrientation | undefined)
        : undefined;
    if (orientation && typeof orientation.unlock === 'function') {
      orientation.unlock();
    }
  } catch {
    // Bỏ qua nếu trình duyệt không hỗ trợ unlock
  }
}

function parseAspectRatioString(
  raw?: string,
): { w: number; h: number } | null {
  if (!raw) return null;
  const parts = raw.split(':');
  if (parts.length !== 2) return null;
  const w = Number(parts[0]);
  const h = Number(parts[1]);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return null;
  }
  return { w, h };
}

function detectPortraitMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768 && window.innerHeight > window.innerWidth;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function VideoCard({
  card,
  mustWatchDefault,
  progress,
  onProgressChange,
  onCommitProgress,
  isLandscapeImmersive = false,
  onImmersiveChange,
  onMetadataDetected,
  previewViewport,
  containedOverlay = false,
}: VideoCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const maxWatchedRef = useRef<number>(progress?.maxWatchedSeconds ?? 0);
  const hasRestoredPositionRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);
  const wasNativeFullscreenRef = useRef(false);
  const orientationLockedRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(
    progress?.currentTimeSeconds ?? 0,
  );
  const [duration, setDuration] = useState(progress?.durationSeconds ?? 0);
  const [seekWarning, setSeekWarning] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isFallbackFullscreen, setIsFallbackFullscreen] = useState(false);
  const [isWindowPortraitMobile, setIsWindowPortraitMobile] = useState<boolean>(
    () => detectPortraitMobileViewport(),
  );
  const [detectedMeta, setDetectedMeta] =
    useState<VideoOrientationMeta | null>(() =>
      computeVideoOrientationMeta(card.videoWidth, card.videoHeight),
    );

  const mustWatch = card.mustWatch ?? mustWatchDefault;
  const isCompleted = Boolean(progress?.completed);
  const isIPhone =
    typeof navigator !== 'undefined' && /iPhone/i.test(navigator.userAgent);

  const srcUrl = useResolvedMediaUrl(card.src);
  const posterUrl = useResolvedMediaUrl(card.poster);

  const orientation =
    detectedMeta?.orientation ?? card.orientation ?? 'landscape';
  const isLandscape = orientation === 'landscape';
  const isPortrait = orientation === 'portrait';
  const isSquare = orientation === 'square';

  const parsedRatio = parseAspectRatioString(card.aspectRatio);
  const ratioW =
    detectedMeta?.width ??
    parsedRatio?.w ??
    (isPortrait ? 9 : isSquare ? 1 : 16);
  const ratioH =
    detectedMeta?.height ??
    parsedRatio?.h ??
    (isPortrait ? 16 : isSquare ? 1 : 9);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearHideTimer();
    if (!isPlaying || isScrubbing) return;
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
      hideTimerRef.current = null;
    }, 2500);
  }, [clearHideTimer, isPlaying, isScrubbing]);

  useEffect(() => {
    if (!isPlaying || isScrubbing) {
      clearHideTimer();
      setControlsVisible(true);
      return;
    }
    scheduleHide();
    return () => clearHideTimer();
  }, [isPlaying, isScrubbing, scheduleHide, clearHideTimer]);

  useEffect(() => {
    if (!isScrubbing) return;
    const handleEndScrub = () => setIsScrubbing(false);
    window.addEventListener('pointerup', handleEndScrub);
    window.addEventListener('pointercancel', handleEndScrub);
    return () => {
      window.removeEventListener('pointerup', handleEndScrub);
      window.removeEventListener('pointercancel', handleEndScrub);
    };
  }, [isScrubbing]);

  useEffect(() => {
    setVideoError(false);
    setIsPlaying(false);
    setControlsVisible(true);
    hasRestoredPositionRef.current = false;
    setDetectedMeta(
      computeVideoOrientationMeta(card.videoWidth, card.videoHeight),
    );
  }, [srcUrl, card.videoWidth, card.videoHeight]);

  useEffect(() => {
    maxWatchedRef.current = Math.max(
      maxWatchedRef.current,
      progress?.maxWatchedSeconds ?? 0,
    );
  }, [progress?.maxWatchedSeconds]);

  useEffect(() => {
    if (!seekWarning) return;
    const timer = window.setTimeout(() => setSeekWarning(false), 3000);
    return () => window.clearTimeout(timer);
  }, [seekWarning]);

  // Theo dõi khổ màn hình để chỉ hiện chip xoay ngang trên điện thoại cầm dọc
  useEffect(() => {
    if (previewViewport !== undefined || typeof window === 'undefined') return;
    const updateViewport = () => {
      setIsWindowPortraitMobile(detectPortraitMobileViewport());
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, [previewViewport]);

  // Theo dõi trạng thái Fullscreen API & mở khóa hướng màn hình khi thoát
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFsChange = () => {
      const fsEl = getFullscreenElement();
      const active = Boolean(
        fsEl && (fsEl === containerRef.current || fsEl === videoRef.current),
      );
      setIsNativeFullscreen(active);
      if (wasNativeFullscreenRef.current && !active) {
        if (orientationLockedRef.current) {
          unlockScreenOrientation();
          orientationLockedRef.current = false;
        }
      }
      wasNativeFullscreenRef.current = active;
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  // Thông báo cho Player khi bật/tắt lớp phủ toàn màn hình dự phòng
  useEffect(() => {
    onImmersiveChange?.(isFallbackFullscreen);
  }, [isFallbackFullscreen, onImmersiveChange]);

  // Nhấn ESC để thoát lớp phủ dự phòng
  useEffect(() => {
    if (!isFallbackFullscreen || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFallbackFullscreen(false);
        if (orientationLockedRef.current) {
          unlockScreenOrientation();
          orientationLockedRef.current = false;
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFallbackFullscreen]);

  // Dọn dẹp khóa hướng màn hình khi rời thẻ Video
  useEffect(() => {
    return () => {
      if (orientationLockedRef.current) {
        unlockScreenOrientation();
        orientationLockedRef.current = false;
      }
      onImmersiveChange?.(false);
    };
  }, [onImmersiveChange]);

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video || videoError) return;
    if (video.paused || video.ended) {
      try {
        await video.play();
      } catch {
        // Playback prevented by browser policy
      }
    } else {
      video.pause();
    }
  };

  const handleVideoSurfaceClick = () => {
    if (videoError) return;
    if (isPlaying && !controlsVisible) {
      setControlsVisible(true);
      scheduleHide();
      return;
    }
    void togglePlay();
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
    if (isPlaying) scheduleHide();
  };

  const exitFallbackFullscreen = useCallback(() => {
    setIsFallbackFullscreen(false);
    if (orientationLockedRef.current) {
      unlockScreenOrientation();
      orientationLockedRef.current = false;
    }
  }, []);

  const handleFullscreen = async () => {
    if (isPlaying) scheduleHide();

    // Đang ở lớp phủ dự phòng → thoát
    if (isFallbackFullscreen) {
      exitFallbackFullscreen();
      return;
    }

    // Đang ở fullscreen trình duyệt → thoát & mở khóa hướng
    const doc = document as FullscreenDocument;
    if (getFullscreenElement()) {
      try {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await Promise.resolve(doc.webkitExitFullscreen());
        }
      } catch {
        // Bỏ qua lỗi thoát fullscreen
      } finally {
        if (orientationLockedRef.current) {
          unlockScreenOrientation();
          orientationLockedRef.current = false;
        }
      }
      return;
    }

    // Trong khung xem trước Editor: dùng lớp phủ kín ngay trong khung preview
    if (containedOverlay) {
      setIsFallbackFullscreen(true);
      return;
    }

    const video = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;

    // iPhone: giữ cách hiện tại (video.webkitEnterFullscreen) khi không khóa tua
    if (isIPhone) {
      if (!mustWatch && video && typeof video.webkitEnterFullscreen === 'function') {
        try {
          video.webkitEnterFullscreen();
          return;
        } catch {
          // Rơi xuống lớp phủ dự phòng nếu iOS từ chối
        }
      }
      setIsFallbackFullscreen(true);
      return;
    }

    // Android / Chrome / Máy tính: requestFullscreen trên khung video, sau đó khóa ngang nếu video ngang
    const target = containerRef.current as FullscreenElement | null;
    if (!target) return;

    const canRequestFs =
      document.fullscreenEnabled !== false &&
      (typeof target.requestFullscreen === 'function' ||
        typeof target.webkitRequestFullscreen === 'function');

    if (canRequestFs) {
      try {
        const req = target.requestFullscreen
          ? target.requestFullscreen()
          : target.webkitRequestFullscreen?.();
        await Promise.resolve(req);
        if (isLandscape) {
          await lockLandscapeOrientation();
          orientationLockedRef.current = true;
        }
        return;
      } catch {
        // Trình duyệt hoặc khung eLearning chặn fullscreen → dùng lớp phủ dự phòng
      }
    }

    // Dự phòng: lớp phủ kín toàn khung bài học (position: fixed, nền đen, có nút Thoát)
    setIsFallbackFullscreen(true);
    if (isLandscape) {
      await lockLandscapeOrientation();
      orientationLockedRef.current = true;
    }
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    const dur = Number.isFinite(video.duration) ? video.duration : 0;
    setDuration(dur);

    // Tự đọc kích thước video (hỗ trợ cả bài cũ chưa lưu tỷ lệ)
    const meta = computeVideoOrientationMeta(
      video.videoWidth,
      video.videoHeight,
    );
    if (meta) {
      setDetectedMeta((prev) => {
        if (
          prev &&
          prev.width === meta.width &&
          prev.height === meta.height
        ) {
          return prev;
        }
        return meta;
      });
      onMetadataDetected?.(meta);
    }

    const savedTime = progress?.currentTimeSeconds ?? 0;
    if (!hasRestoredPositionRef.current && savedTime > 0 && dur > 0) {
      hasRestoredPositionRef.current = true;
      const clamped = Math.min(savedTime, Math.max(0, dur - 0.2));
      if (clamped > 0) {
        video.currentTime = clamped;
        setCurrentTime(clamped);
      }
    }

    onProgressChange({
      completed: isCompleted,
      maxWatchedSeconds: maxWatchedRef.current,
      durationSeconds: dur,
      currentTimeSeconds: video.currentTime,
    });
  };

  const handlePause = () => {
    setIsPlaying(false);
    setControlsVisible(true);
    const video = videoRef.current;
    if (!video) return;
    const next: VideoProgressState = {
      completed: isCompleted,
      maxWatchedSeconds: Math.max(maxWatchedRef.current, video.currentTime),
      durationSeconds: duration || video.duration || 0,
      currentTimeSeconds: video.currentTime,
    };
    onProgressChange(next);
    onCommitProgress?.(next);
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    const now = video.currentTime;
    setCurrentTime(now);

    if (mustWatch && !isCompleted) {
      if (!video.seeking && now > maxWatchedRef.current) {
        if (now - maxWatchedRef.current <= 1.5) {
          maxWatchedRef.current = now;
          onProgressChange({
            completed: false,
            maxWatchedSeconds: now,
            durationSeconds: duration || video.duration || 0,
            currentTimeSeconds: now,
          });
        } else {
          video.currentTime = maxWatchedRef.current;
          setSeekWarning(true);
        }
      } else {
        onProgressChange({
          completed: false,
          maxWatchedSeconds: maxWatchedRef.current,
          durationSeconds: duration || video.duration || 0,
          currentTimeSeconds: now,
        });
      }
    } else {
      if (now > maxWatchedRef.current) {
        maxWatchedRef.current = now;
      }
      onProgressChange({
        completed: isCompleted,
        maxWatchedSeconds: maxWatchedRef.current,
        durationSeconds: duration || video.duration || 0,
        currentTimeSeconds: now,
      });
    }
  };

  const handleSeeking = () => {
    const video = videoRef.current;
    if (!video) return;
    if (
      mustWatch &&
      !isCompleted &&
      video.currentTime > maxWatchedRef.current + 0.4
    ) {
      video.currentTime = maxWatchedRef.current;
      setCurrentTime(maxWatchedRef.current);
      setSeekWarning(true);
    }
  };

  const handleEnded = () => {
    const video = videoRef.current;
    const dur = video?.duration || duration;
    setIsPlaying(false);
    setControlsVisible(true);
    maxWatchedRef.current = dur;
    const next: VideoProgressState = {
      completed: true,
      maxWatchedSeconds: dur,
      durationSeconds: dur,
      currentTimeSeconds: dur,
    };
    onProgressChange(next);
    onCommitProgress?.(next);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video || duration <= 0) return;
    const targetTime = Number(e.target.value);
    if (
      mustWatch &&
      !isCompleted &&
      targetTime > maxWatchedRef.current + 0.3
    ) {
      video.currentTime = maxWatchedRef.current;
      setCurrentTime(maxWatchedRef.current);
      setSeekWarning(true);
      return;
    }
    video.currentTime = targetTime;
    setCurrentTime(targetTime);
    if (isPlaying) scheduleHide();
  };

  const progressPercent =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const maxWatchedPercent =
    duration > 0 ? Math.min(100, (maxWatchedRef.current / duration) * 100) : 0;
  const showControls = !isPlaying || isScrubbing || controlsVisible;

  const isPortraitMobile =
    previewViewport !== undefined
      ? previewViewport === 'mobile-portrait'
      : isWindowPortraitMobile;

  const isFullFrame = isFallbackFullscreen || isLandscapeImmersive;
  const isAnyFullscreen = isNativeFullscreen || isFallbackFullscreen;

  const showRotateChip =
    !videoError &&
    Boolean(srcUrl) &&
    isLandscape &&
    isPortraitMobile &&
    !isAnyFullscreen &&
    !isLandscapeImmersive &&
    showControls;

  const portraitMaxHeight = containedOverlay ? '460px' : '70dvh';

  const containerInlineStyle: React.CSSProperties | undefined =
    isNativeFullscreen || isFullFrame
      ? undefined
      : isPortrait
        ? {
            aspectRatio: `${ratioW} / ${ratioH}`,
            width: `min(100%, calc(${portraitMaxHeight} * ${ratioW} / ${ratioH}))`,
            maxHeight: portraitMaxHeight,
          }
        : isSquare
          ? {
              aspectRatio: '1 / 1',
              width: `min(100%, ${portraitMaxHeight})`,
              maxHeight: portraitMaxHeight,
            }
          : {
              aspectRatio: `${ratioW} / ${ratioH}`,
            };

  const containerClassName = isNativeFullscreen
    ? 'relative h-full w-full overflow-hidden bg-black select-none'
    : isFullFrame
      ? containedOverlay
        ? 'absolute inset-0 z-50 h-full w-full overflow-hidden bg-black select-none'
        : 'fixed inset-0 z-[70] h-[100dvh] w-[100vw] overflow-hidden bg-black select-none'
      : `relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950 select-none ${
          isPortrait || isSquare ? 'mx-auto' : 'w-full'
        }`;

  return (
    <article
      className={
        isFullFrame
          ? containedOverlay
            ? 'h-full min-h-[260px] w-full bg-black'
            : 'h-full w-full bg-black'
          : CARD_TYPOGRAPHY.cardSurface
      }
    >
      <CardHeader
        title={card.title}
        variant="content"
        inlineTitle
        className={isFullFrame ? 'hidden' : 'mb-4'}
        topLeft={
          mustWatch ? (
            isCompleted ? (
              <span
                className="inline-flex items-center gap-1.5 font-semibold"
                style={{ color: 'var(--color-success)' }}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Đã xem hết
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Bắt buộc xem hết
              </span>
            )
          ) : undefined
        }
      />

      <div
        ref={containerRef}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' && isPlaying) {
            setControlsVisible(true);
            scheduleHide();
          }
        }}
        className={containerClassName}
        style={containerInlineStyle}
      >
        {!videoError && srcUrl ? (
          <video
            ref={videoRef}
            src={srcUrl}
            poster={posterUrl}
            playsInline
            preload="metadata"
            onPlay={() => setIsPlaying(true)}
            onPause={handlePause}
            onLoadedMetadata={handleLoadedMetadata}
            onTimeUpdate={handleTimeUpdate}
            onSeeking={handleSeeking}
            onEnded={handleEnded}
            onError={() => setVideoError(true)}
            onClick={handleVideoSurfaceClick}
            className="h-full w-full object-contain cursor-pointer"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-white">
            <p className="text-base font-semibold">Không thể tải tệp video.</p>
            <p className="mt-1 text-base text-slate-300">
              Vui lòng kiểm tra tệp {card.src} trong thư mục media.
            </p>
          </div>
        )}

        {/* Chip gợi ý xoay ngang (chỉ hiện với video ngang trên điện thoại cầm dọc) */}
        {showRotateChip && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleFullscreen();
            }}
            aria-label="Xoay ngang để xem rõ hơn"
            className="absolute top-2 right-2 z-30 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1.5 text-xs font-medium text-white shadow ring-1 ring-white/25 transition-colors hover:bg-black/85 active:bg-black cursor-pointer"
          >
            <span>⟲ Xoay ngang để xem rõ hơn</span>
          </button>
        )}

        {/* Nút Thoát rõ ràng khi đang mở lớp phủ toàn màn hình dự phòng */}
        {isFallbackFullscreen && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              exitFallbackFullscreen();
            }}
            aria-label="Thoát toàn màn hình"
            className={`absolute top-3 right-3 z-40 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-black/75 px-3.5 py-2 text-sm font-semibold text-white shadow-lg ring-1 ring-white/30 transition-opacity duration-200 hover:bg-black/90 active:bg-black cursor-pointer ${
              showControls
                ? 'opacity-100 pointer-events-auto'
                : 'opacity-0 pointer-events-none'
            }`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Thoát</span>
          </button>
        )}

        {/* Cảnh báo chặn tua hiển thị bên trong khung khi đang toàn màn hình / xoay ngang */}
        {seekWarning && (isFullFrame || isNativeFullscreen) && (
          <p
            role="status"
            className="pointer-events-none absolute inset-x-4 bottom-16 z-40 mx-auto max-w-md rounded-xl border border-red-300 bg-red-950/90 px-4 py-2.5 text-center text-sm font-medium text-white shadow-lg"
          >
            Không thể tua vượt quá đoạn đã xem. Vui lòng xem hết video để đi tiếp.
          </p>
        )}

        {/* Center Play overlay when paused/not playing */}
        {!isPlaying && !videoError && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Phát video"
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/20 transition-colors hover:bg-black/30 focus-visible:outline-2 focus-visible:outline-white cursor-pointer"
          >
            <span
              className="flex h-[56px] w-[56px] @lg:h-[60px] @lg:w-[60px] items-center justify-center rounded-full text-white shadow-lg transition-transform active:scale-95"
              style={{ backgroundColor: 'var(--color-primary)' }}
            >
              <Play
                className="h-7 w-7 fill-current translate-x-[2px]"
                aria-hidden="true"
              />
            </span>
          </button>
        )}

        {/* Overlay single-row control bar at bottom of video */}
        {!videoError && (
          <div
            className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-5 pb-0.5 px-1 @lg:px-2 text-white transition-opacity duration-200 ${
              showControls
                ? 'opacity-100 pointer-events-auto'
                : 'opacity-0 pointer-events-none'
            }`}
            style={
              isFullFrame || isNativeFullscreen
                ? {
                    paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
                    paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
                    paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))',
                  }
                : undefined
            }
          >
            <div className="flex items-center gap-0.5 @lg:gap-1">
              <button
                type="button"
                onClick={() => {
                  void togglePlay();
                }}
                aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
                className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/15 active:bg-white/25 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Play className="h-5 w-5" aria-hidden="true" />
                )}
              </button>

              <div className="group relative flex min-h-[44px] min-w-[40px] flex-1 items-center px-1.5">
                <div className="relative flex w-full items-center">
                  <div
                    className={`relative w-full overflow-hidden rounded-full bg-white/30 transition-[height] duration-150 ${
                      isScrubbing ? 'h-[6px]' : 'h-[4px] group-hover:h-[6px]'
                    }`}
                  >
                    {mustWatch && !isCompleted && (
                      <div
                        className="absolute inset-y-0 left-0 bg-white/45"
                        style={{ width: `${maxWatchedPercent}%` }}
                      />
                    )}
                    <div
                      className="absolute inset-y-0 left-0"
                      style={{
                        width: `${progressPercent}%`,
                        backgroundColor: '#C8102E',
                      }}
                    />
                  </div>
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-1/2 h-[12px] w-[12px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#C8102E] ring-2 ring-white shadow transition-opacity duration-150 ${
                      isScrubbing
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100'
                    }`}
                    style={{ left: `${progressPercent}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={duration || 0}
                  step={0.1}
                  value={currentTime}
                  onPointerDown={() => {
                    setIsScrubbing(true);
                    setControlsVisible(true);
                  }}
                  onPointerUp={() => setIsScrubbing(false)}
                  onPointerCancel={() => setIsScrubbing(false)}
                  onBlur={() => setIsScrubbing(false)}
                  onChange={handleScrub}
                  aria-label="Thanh thời lượng video"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </div>

              <span className="shrink-0 whitespace-nowrap px-1 text-[14px] leading-none font-medium tabular-nums text-white/85">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/15 active:bg-white/25 cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-5 w-5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleFullscreen();
                }}
                aria-label={
                  isAnyFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'
                }
                className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/15 active:bg-white/25 cursor-pointer"
              >
                {isAnyFullscreen ? (
                  <Minimize2 className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {seekWarning && !isFullFrame && !isNativeFullscreen && (
        <p
          role="status"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[0.94em] font-medium"
          style={{ color: 'var(--color-primary)' }}
        >
          Không thể tua vượt quá đoạn đã xem. Vui lòng xem hết video để đi tiếp.
        </p>
      )}
    </article>
  );
}
