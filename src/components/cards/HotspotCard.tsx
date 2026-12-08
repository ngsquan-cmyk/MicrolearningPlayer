import { MouseEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  ImageIcon,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import {
  HotspotAnswerState,
  HotspotCardData,
  HotspotWrongTap,
} from '../../types/lesson';
import { useResolvedMediaUrl } from '../../context/MediaContext';
import { CardHeader } from './CardHeader';
import { RichText } from '../RichText';
import { CARD_TYPOGRAPHY } from '../../utils/typography';
import {
  clampHotspotCoord,
  clampHotspotRadius,
  evaluateHotspotAnswer,
  getHotspotMaxWrongTaps,
  hitTestHotspotZones,
} from '../../utils/hotspotUtils';
import { formatOrderingPoints } from '../../utils/orderingUtils';

interface HotspotCardProps {
  card: HotspotCardData;
  answerState?: HotspotAnswerState;
  onUpdateAnswer: (nextState: HotspotAnswerState, justCompleted: boolean) => void;
}

export function HotspotCard({
  card,
  answerState,
  onUpdateAnswer,
}: HotspotCardProps) {
  const imageSrc = useResolvedMediaUrl(card.image);
  const [imageError, setImageError] = useState(false);
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [activeZoneIndex, setActiveZoneIndex] = useState<number | null>(null);
  const [lastFeedback, setLastFeedback] = useState<
    | { kind: 'hit'; index: number }
    | { kind: 'already_found'; index: number }
    | { kind: 'miss'; remaining: number }
    | null
  >(null);

  const inlineStageRef = useRef<HTMLDivElement | null>(null);
  const zoomStageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setImageError(false);
  }, [card.image, imageSrc]);

  useEffect(() => {
    if (!isZoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsZoomOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isZoomOpen]);

  const zones = Array.isArray(card.zones) ? card.zones : [];
  const totalCount = zones.length;
  const maxWrong = getHotspotMaxWrongTaps(card);
  const maxPoints = card.points ?? 1;

  const foundIndices = answerState?.foundIndices ?? [];
  const foundSet = new Set(foundIndices);
  const wrongTaps = answerState?.wrongTaps ?? 0;
  const wrongTapPoints: HotspotWrongTap[] = answerState?.wrongTapPoints ?? [];
  const isCompleted = Boolean(answerState?.completed);
  const gaveUp = Boolean(answerState?.gaveUp);
  const remainingWrong = Math.max(0, maxWrong - wrongTaps);
  const foundCount = foundIndices.length;

  const isAllCorrect = totalCount > 0 && foundCount === totalCount;
  const pointsEarned =
    answerState?.pointsEarned ??
    (isCompleted && totalCount > 0
      ? Math.round((foundCount / totalCount) * maxPoints * 10000) / 10000
      : 0);

  const hasValidImage = Boolean(imageSrc && !imageError);

  const handleStageClick = (
    e: MouseEvent<HTMLDivElement>,
    stageEl: HTMLDivElement | null,
  ) => {
    if (!stageEl || totalCount === 0) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const tapX = clampHotspotCoord(((e.clientX - rect.left) / rect.width) * 100);
    const tapY = clampHotspotCoord(((e.clientY - rect.top) / rect.height) * 100);
    const aspectRatio = rect.width / rect.height;

    const result = hitTestHotspotZones(
      tapX,
      tapY,
      aspectRatio,
      zones,
      foundIndices,
    );

    if (isCompleted) {
      if (result.kind === 'hit' || result.kind === 'already_found') {
        setActiveZoneIndex(result.index);
      }
      return;
    }

    if (result.kind === 'already_found') {
      setActiveZoneIndex(result.index);
      setLastFeedback({ kind: 'already_found', index: result.index });
      return;
    }

    if (result.kind === 'hit') {
      const nextFound = [...foundIndices, result.index];
      const nextState = evaluateHotspotAnswer(card, {
        foundIndices: nextFound,
        wrongTaps,
        wrongTapPoints,
      });
      setActiveZoneIndex(result.index);
      setLastFeedback({ kind: 'hit', index: result.index });
      onUpdateAnswer(nextState, nextState.completed);
      return;
    }

    // Miss
    const nextWrong = Math.min(maxWrong, wrongTaps + 1);
    const nextPoints = [...wrongTapPoints, { x: tapX, y: tapY }];
    const nextState = evaluateHotspotAnswer(card, {
      foundIndices,
      wrongTaps: nextWrong,
      wrongTapPoints: nextPoints,
    });
    const nextRemaining = Math.max(0, maxWrong - nextWrong);
    setLastFeedback({ kind: 'miss', remaining: nextRemaining });
    onUpdateAnswer(nextState, nextState.completed);
  };

  const handleGiveUp = () => {
    if (isCompleted || totalCount === 0) return;
    const nextState = evaluateHotspotAnswer(card, {
      foundIndices,
      wrongTaps,
      wrongTapPoints,
      gaveUp: true,
      completed: true,
    });
    setLastFeedback(null);
    onUpdateAnswer(nextState, true);
  };

  const renderInteractiveImage = (
    stageRef: React.RefObject<HTMLDivElement | null>,
    inModal: boolean,
  ) => (
    <div
      ref={stageRef}
      onClick={(e) => handleStageClick(e, stageRef.current)}
      className={`relative w-full select-none overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${
        isCompleted ? 'cursor-default' : 'cursor-crosshair'
      }`}
      role="group"
      aria-label="Ảnh tìm lỗi – chạm vào vị trí có lỗi trên ảnh"
    >
      <img
        src={imageSrc}
        alt={card.title || 'Hình ảnh tìm lỗi'}
        draggable={false}
        onError={() => setImageError(true)}
        className={`block w-full h-auto ${
          inModal ? 'max-h-[72dvh] object-contain mx-auto' : ''
        }`}
      />

      {/* Found zones (green) and missed revealed zones after completion (red dashed) */}
      {zones.map((zone, idx) => {
        const isFound = foundSet.has(idx);
        const shouldShow = isFound || isCompleted;
        if (!shouldShow) return null;

        const r = clampHotspotRadius(zone.radius);
        const isActive = activeZoneIndex === idx;

        return (
          <button
            key={zone.id || idx}
            type="button"
            onClick={(ev) => {
              ev.stopPropagation();
              setActiveZoneIndex(idx);
            }}
            aria-label={`Lỗi ${idx + 1}: ${zone.name || 'Chưa đặt tên'} (${
              isFound ? 'Đã tìm thấy' : 'Chưa tìm thấy'
            })`}
            style={{
              left: `${zone.x}%`,
              top: `${zone.y}%`,
              width: `${r * 2}%`,
              aspectRatio: '1 / 1',
              transform: 'translate(-50%, -50%)',
            }}
            className={`absolute rounded-full transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer ${
              isFound
                ? 'border-[3px] border-[#53833A] bg-[#53833A]/20'
                : 'border-[3px] border-dashed border-[#C8102E] bg-[#C8102E]/15'
            } ${isActive ? 'ring-4 ring-white/90 shadow-md z-20' : 'z-10'}`}
          >
            <span
              className={`absolute left-1/2 top-0 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow ${
                isFound ? 'bg-[#53833A]' : 'bg-[#C8102E]'
              }`}
            >
              {idx + 1}
            </span>
          </button>
        );
      })}

      {/* Wrong tap red X markers */}
      {wrongTapPoints.map((pt, idx) => (
        <span
          key={`wrong-${idx}`}
          aria-hidden="true"
          style={{
            left: `${pt.x}%`,
            top: `${pt.y}%`,
            transform: 'translate(-50%, -50%)',
          }}
          className="pointer-events-none absolute z-30 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#C8102E] text-white shadow"
        >
          <X className="h-4 w-4 stroke-[3]" />
        </span>
      ))}
    </div>
  );

  const activeZone =
    activeZoneIndex !== null && zones[activeZoneIndex]
      ? { zone: zones[activeZoneIndex], index: activeZoneIndex }
      : null;

  return (
    <article className={CARD_TYPOGRAPHY.cardSurface}>
      <CardHeader
        title={card.title}
        variant="question"
        points={maxPoints}
        className="mb-3 @lg:mb-4"
        instruction={
          <p className={`mt-1.5 ${CARD_TYPOGRAPHY.instruction}`}>
            {card.instruction?.trim() ? (
              <RichText text={card.instruction.trim()} inline />
            ) : (
              'Chạm trực tiếp vào các vị trí có lỗi trên ảnh.'
            )}
          </p>
        }
      />

      {/* Status bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[0.88em]">
        <span className="font-semibold text-slate-800 tabular-nums">
          Đã tìm {foundCount}/{totalCount} lỗi – còn {remainingWrong} lượt chạm sai
        </span>
        {hasValidImage && (
          <button
            type="button"
            onClick={() => setIsZoomOpen(true)}
            aria-label="Phóng to ảnh"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[0.86em] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ZoomIn className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Phóng to</span>
          </button>
        )}
      </div>

      {/* Interactive image area */}
      {hasValidImage ? (
        renderInteractiveImage(inlineStageRef, false)
      ) : (
        <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-slate-500">
          <ImageIcon className="h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="text-[0.92em] font-medium">
            {card.image
              ? 'Không thể tải hình ảnh. Vui lòng kiểm tra lại tệp ảnh.'
              : 'Chưa có ảnh kiểm tra lỗi. Hãy tải ảnh lên ở cột chỉnh sửa.'}
          </p>
        </div>
      )}

      {/* Immediate tap feedback while active */}
      {!isCompleted && lastFeedback?.kind === 'miss' && (
        <div
          role="status"
          className="mt-3 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[0.9em] font-medium text-[#C8102E]"
        >
          <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>
            Chưa đúng vị trí lỗi – còn {lastFeedback.remaining} lượt chạm sai.
          </span>
        </div>
      )}

      {!isCompleted && activeZone && foundSet.has(activeZone.index) && (
        <div
          role="status"
          className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50/80 p-3 @lg:p-3.5"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-[#53833A]"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[0.94em] font-bold text-[#2F5A1E]">
                Lỗi #{activeZone.index + 1}:{' '}
                <RichText
                  text={activeZone.zone.name || 'Đã tìm thấy lỗi'}
                  inline
                />
              </p>
              {activeZone.zone.explain?.trim() && (
                <RichText
                  text={activeZone.zone.explain}
                  className="mt-1 text-[0.88em] leading-relaxed text-slate-700"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Found errors list while still searching (if more than 1 found) */}
      {!isCompleted && foundIndices.length > 0 && (
        <div className="mt-3 flex flex-col gap-1.5">
          <p className="text-[0.82em] font-semibold uppercase tracking-wide text-slate-500">
            Các lỗi đã tìm thấy ({foundIndices.length}/{totalCount})
          </p>
          <ul className="flex flex-col gap-1.5">
            {foundIndices.map((zIdx) => {
              const z = zones[zIdx];
              if (!z) return null;
              const isSelected = activeZoneIndex === zIdx;
              return (
                <li key={z.id || zIdx}>
                  <button
                    type="button"
                    onClick={() => setActiveZoneIndex(zIdx)}
                    className={`flex w-full items-start gap-2 rounded-lg border px-3 py-2 text-left text-[0.88em] transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#53833A] bg-emerald-50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#53833A] text-xs font-bold text-white">
                      {zIdx + 1}
                    </span>
                    <span className="min-w-0 flex-1 font-medium text-slate-800">
                      <RichText text={z.name || `Lỗi #${zIdx + 1}`} inline />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Give up button */}
      {!isCompleted && totalCount > 0 && hasValidImage && (
        <div className="mt-4">
          <button
            type="button"
            onClick={handleGiveUp}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[0.94em] font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.99] cursor-pointer"
          >
            <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Tôi không tìm thêm được</span>
          </button>
        </div>
      )}

      {/* Completed summary + full list of all zones */}
      {isCompleted && (
        <div
          role="status"
          className={`mt-4 rounded-xl border p-3.5 @lg:p-5 ${
            isAllCorrect
              ? 'border-emerald-300 bg-emerald-50/70'
              : foundCount > 0
                ? 'border-amber-300 bg-amber-50/70'
                : 'border-red-300 bg-red-50/70'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {isAllCorrect ? (
              <CheckCircle2
                className="mt-0.5 h-6 w-6 shrink-0 text-[#53833A]"
                aria-hidden="true"
              />
            ) : foundCount > 0 ? (
              <AlertCircle
                className="mt-0.5 h-6 w-6 shrink-0 text-amber-600"
                aria-hidden="true"
              />
            ) : (
              <XCircle
                className="mt-0.5 h-6 w-6 shrink-0 text-[#C8102E]"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[1.02em] font-bold text-slate-900">
                {isAllCorrect
                  ? `Xuất sắc! Bạn đã tìm đủ ${foundCount}/${totalCount} lỗi.`
                  : gaveUp
                    ? `Đã kết thúc – bạn tìm được ${foundCount}/${totalCount} lỗi.`
                    : `Hết lượt chạm sai – bạn tìm được ${foundCount}/${totalCount} lỗi.`}
              </p>
              <p className="mt-0.5 text-[0.9em] font-medium text-slate-700 tabular-nums">
                Điểm đạt được: {formatOrderingPoints(pointsEarned)}/
                {formatOrderingPoints(maxPoints)} điểm
              </p>
            </div>
          </div>

          {zones.length > 0 && (
            <div className="mt-3.5 flex flex-col gap-2">
              <p className="text-[0.86em] font-bold text-slate-800">
                Chi tiết tất cả các lỗi trên ảnh:
              </p>
              <ol className="flex flex-col gap-2">
                {zones.map((zone, idx) => {
                  const isFound = foundSet.has(idx);
                  const isSelected = activeZoneIndex === idx;
                  return (
                    <li
                      key={zone.id || idx}
                      onClick={() => setActiveZoneIndex(idx)}
                      className={`rounded-lg border bg-white p-3 text-[0.9em] cursor-pointer transition-colors ${
                        isSelected
                          ? isFound
                            ? 'border-[#53833A] ring-2 ring-[#53833A]/20'
                            : 'border-[#C8102E] ring-2 ring-[#C8102E]/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                              isFound ? 'bg-[#53833A]' : 'bg-[#C8102E]'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <span className="font-bold text-slate-900 break-words">
                            <RichText
                              text={zone.name || `Lỗi #${idx + 1}`}
                              inline
                            />
                          </span>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${
                            isFound
                              ? 'bg-emerald-100 text-[#2F5A1E]'
                              : 'bg-red-100 text-[#C8102E]'
                          }`}
                        >
                          {isFound ? 'Đã tìm' : 'Bỏ sót'}
                        </span>
                      </div>
                      {zone.explain?.trim() && (
                        <RichText
                          text={zone.explain}
                          className="mt-1.5 pl-7 text-[0.92em] leading-relaxed text-slate-600"
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      )}

      {/* Interactive Zoom Modal */}
      {isZoomOpen && hasValidImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Phóng to ảnh tìm lỗi"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-3 @lg:p-6"
          onClick={() => setIsZoomOpen(false)}
        >
          <div
            className="flex w-full max-w-5xl flex-col gap-3 rounded-2xl bg-slate-900/95 p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-white">
              <span className="font-semibold tabular-nums">
                Đã tìm {foundCount}/{totalCount} lỗi – còn {remainingWrong} lượt chạm sai
              </span>
              <button
                type="button"
                onClick={() => setIsZoomOpen(false)}
                aria-label="Đóng ảnh phóng to"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 font-semibold text-white hover:bg-white/25 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Đóng</span>
              </button>
            </div>

            {renderInteractiveImage(zoomStageRef, true)}

            {!isCompleted && lastFeedback?.kind === 'miss' && (
              <p className="text-center text-sm font-semibold text-red-300">
                Chưa đúng vị trí lỗi – còn {lastFeedback.remaining} lượt chạm sai.
              </p>
            )}
            {activeZone && (foundSet.has(activeZone.index) || isCompleted) && (
              <div className="rounded-xl bg-white px-3.5 py-2.5 text-sm text-slate-800">
                <p className="font-bold text-slate-900">
                  Lỗi #{activeZone.index + 1}:{' '}
                  <RichText text={activeZone.zone.name} inline />
                </p>
                {activeZone.zone.explain?.trim() && (
                  <p className="mt-0.5 text-slate-600">
                    <RichText text={activeZone.zone.explain} inline />
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
