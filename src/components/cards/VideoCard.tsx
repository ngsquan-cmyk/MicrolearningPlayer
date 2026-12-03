import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Lock, Maximize2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { VideoCardData, VideoProgressState } from '../../types/lesson';
import { useResolvedMediaUrl } from '../../context/MediaContext';

interface VideoCardProps {
  card: VideoCardData;
  mustWatchDefault: boolean;
  progress?: VideoProgressState;
  onProgressChange: (next: VideoProgressState) => void;
  onCommitProgress?: (next: VideoProgressState) => void;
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
}: VideoCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const maxWatchedRef = useRef<number>(progress?.maxWatchedSeconds ?? 0);
  const hasRestoredPositionRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(progress?.currentTimeSeconds ?? 0);
  const [duration, setDuration] = useState(progress?.durationSeconds ?? 0);
  const [seekWarning, setSeekWarning] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const mustWatch = card.mustWatch ?? mustWatchDefault;
  const isCompleted = Boolean(progress?.completed);
  const isIPhone =
    typeof navigator !== 'undefined' && /iPhone/i.test(navigator.userAgent);
  const hideFullscreenButton = isIPhone && mustWatch;

  const srcUrl = useResolvedMediaUrl(card.src);
  const posterUrl = useResolvedMediaUrl(card.poster);

  useEffect(() => {
    setVideoError(false);
    setIsPlaying(false);
    hasRestoredPositionRef.current = false;
  }, [srcUrl]);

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

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  const handleFullscreen = () => {
    const video = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    if (isIPhone && video && typeof video.webkitEnterFullscreen === 'function') {
      try {
        video.webkitEnterFullscreen();
      } catch {
        // Ignore if iOS rejects fullscreen call
      }
      return;
    }

    const target = containerRef.current ?? video;
    if (!target) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    } else if (target.requestFullscreen) {
      target.requestFullscreen().catch(() => undefined);
    }
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    const dur = Number.isFinite(video.duration) ? video.duration : 0;
    setDuration(dur);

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
    if (mustWatch && !isCompleted && video.currentTime > maxWatchedRef.current + 0.4) {
      video.currentTime = maxWatchedRef.current;
      setCurrentTime(maxWatchedRef.current);
      setSeekWarning(true);
    }
  };

  const handleEnded = () => {
    const video = videoRef.current;
    const dur = video?.duration || duration;
    setIsPlaying(false);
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
    if (mustWatch && !isCompleted && targetTime > maxWatchedRef.current + 0.3) {
      video.currentTime = maxWatchedRef.current;
      setCurrentTime(maxWatchedRef.current);
      setSeekWarning(true);
      return;
    }
    video.currentTime = targetTime;
    setCurrentTime(targetTime);
  };

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const maxWatchedPercent =
    duration > 0 ? Math.min(100, (maxWatchedRef.current / duration) * 100) : 0;

  return (
    <article className="flex h-full flex-col justify-center rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
      <div className="mb-4">
        <div className="mb-1 flex flex-wrap items-center gap-2 text-base font-medium text-slate-500">
          <span>Video hướng dẫn</span>
          {mustWatch && (
            <>
              <span aria-hidden="true">·</span>
              {isCompleted ? (
                <span
                  className="inline-flex items-center gap-1.5 font-semibold"
                  style={{ color: 'var(--color-success)' }}
                >
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  Đã xem hết
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  Bắt buộc xem hết
                </span>
              )}
            </>
          )}
        </div>
        <h2
          className="text-xl sm:text-2xl font-bold leading-snug"
          style={{ color: 'var(--color-accent)' }}
        >
          {card.title}
        </h2>
      </div>

      <div
        ref={containerRef}
        className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950"
      >
        <div className="relative aspect-video w-full bg-slate-950">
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
              onClick={togglePlay}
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

          {!isPlaying && !videoError && (
            <button
              type="button"
              onClick={togglePlay}
              aria-label="Phát video"
              className="absolute inset-0 flex items-center justify-center bg-slate-950/35 transition-colors hover:bg-slate-950/45 focus-visible:outline-2 focus-visible:outline-white cursor-pointer"
            >
              <span
                className="flex h-[72px] w-[72px] items-center justify-center rounded-full text-white shadow-lg transition-transform active:scale-95"
                style={{ backgroundColor: 'var(--color-primary)' }}
              >
                <Play className="h-9 w-9 fill-current ml-1" aria-hidden="true" />
              </span>
            </button>
          )}
        </div>

        {/* Custom accessible control bar with anti-seek enforcement */}
        <div className="flex flex-col gap-2 bg-slate-900 px-3 py-3 text-white">
          <div className="relative flex min-h-[44px] items-center px-1">
            <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-700">
              {mustWatch && !isCompleted && (
                <div
                  className="absolute inset-y-0 left-0 bg-slate-500"
                  style={{ width: `${maxWatchedPercent}%` }}
                />
              )}
              <div
                className="absolute inset-y-0 left-0"
                style={{
                  width: `${progressPercent}%`,
                  backgroundColor: 'var(--color-primary)',
                }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={currentTime}
              onChange={handleScrub}
              aria-label="Thanh thời lượng video"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-white hover:bg-slate-800 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Play className="h-5 w-5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-white hover:bg-slate-800 cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-5 w-5" aria-hidden="true" />
                )}
              </button>

              <span className="ml-1 text-base font-medium tabular-nums text-slate-200">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            {!hideFullscreenButton && (
              <button
                type="button"
                onClick={handleFullscreen}
                aria-label="Toàn màn hình"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-white hover:bg-slate-800 cursor-pointer"
              >
                <Maximize2 className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {seekWarning && (
        <p
          role="status"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-base font-medium"
          style={{ color: 'var(--color-primary)' }}
        >
          Không thể tua vượt quá đoạn đã xem. Vui lòng xem hết video để đi tiếp.
        </p>
      )}
    </article>
  );
}
