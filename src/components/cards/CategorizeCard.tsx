import { DragEvent, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GripVertical,
  Undo2,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import {
  CategorizeAnswerState,
  CategorizeCardData,
  CategorizeItem,
} from '../../types/lesson';
import { useResolvedMediaUrl } from '../../context/MediaContext';
import { CardHeader } from './CardHeader';
import { RichText } from '../RichText';
import { applyKeepTogether } from '../../utils/keepTogether';
import { CARD_TYPOGRAPHY } from '../../utils/typography';
import { ImageLightbox } from './ImageLightbox';
import {
  areAllCategorizeItemsPlaced,
  normalizeCategorizeAssignments,
} from '../../utils/categorizeUtils';
import { formatOrderingPoints } from '../../utils/orderingUtils';

interface CategorizeCardProps {
  card: CategorizeCardData;
  answerState?: CategorizeAnswerState;
  onChangeAssignments: (nextAssignments: number[]) => void;
  onSubmitAssignments: (finalAssignments: number[]) => void;
}

const GROUP_HEADER_ACCENTS = [
  'border-t-[#0068B8] bg-[#0068B8]/5 text-[#004E8A]',
  'border-t-[#C8102E] bg-[#C8102E]/5 text-[#9A0C23]',
  'border-t-[#53833A] bg-[#53833A]/5 text-[#2F5A1E]',
];

function ItemThumbnail({
  imagePath,
  alt,
  onZoom,
}: {
  imagePath?: string;
  alt: string;
  onZoom: (src: string, label: string) => void;
}) {
  const src = useResolvedMediaUrl(imagePath);
  if (!imagePath || !src) return null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onZoom(src, alt);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={`Phóng to ảnh: ${alt}`}
      title="Chạm để phóng to ảnh"
      className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 cursor-zoom-in focus-visible:outline-2 focus-visible:outline-[#0068B8]"
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="h-full w-full object-cover"
      />
      <span
        aria-hidden="true"
        className="absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded bg-black/60 text-white"
      >
        <ZoomIn className="h-2.5 w-2.5" />
      </span>
    </button>
  );
}

export function CategorizeCard({
  card,
  answerState,
  onChangeAssignments,
  onSubmitAssignments,
}: CategorizeCardProps) {
  const groups = Array.isArray(card.groups) ? card.groups : [];
  const items: CategorizeItem[] = Array.isArray(card.items) ? card.items : [];
  const totalCount = items.length;
  const maxPoints = card.points ?? 1;
  const isSubmitted = Boolean(answerState?.submitted);

  const assignments = normalizeCategorizeAssignments(
    totalCount,
    groups.length,
    answerState?.assignments,
  );

  const [selectedItemIdx, setSelectedItemIdx] = useState<number | null>(null);
  const [draggedItemIdx, setDraggedItemIdx] = useState<number | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<number | 'pool' | null>(
    null,
  );
  const [zoomImage, setZoomImage] = useState<{ src: string; alt: string } | null>(
    null,
  );

  const placedCount = assignments.filter(
    (g) => g >= 0 && g < groups.length,
  ).length;
  const allPlaced = areAllCategorizeItemsPlaced(
    assignments,
    totalCount,
    groups.length,
  );

  const assignItem = (itemIdx: number, targetGroup: number) => {
    if (isSubmitted) return;
    if (itemIdx < 0 || itemIdx >= totalCount) return;
    const next = [...assignments];
    next[itemIdx] = targetGroup;
    setSelectedItemIdx(null);
    onChangeAssignments(next);
  };

  const handleDragStart = (e: DragEvent, itemIdx: number) => {
    if (isSubmitted) {
      e.preventDefault();
      return;
    }
    setDraggedItemIdx(itemIdx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(itemIdx));
  };

  const handleDragEnd = () => {
    setDraggedItemIdx(null);
    setDragOverTarget(null);
  };

  const handleDropOnGroup = (e: DragEvent, groupIdx: number) => {
    e.preventDefault();
    if (isSubmitted) return;
    const raw = e.dataTransfer.getData('text/plain');
    const idx = draggedItemIdx !== null ? draggedItemIdx : Number(raw);
    setDraggedItemIdx(null);
    setDragOverTarget(null);
    if (Number.isInteger(idx) && idx >= 0 && idx < totalCount) {
      assignItem(idx, groupIdx);
    }
  };

  const handleDropOnPool = (e: DragEvent) => {
    e.preventDefault();
    if (isSubmitted) return;
    const raw = e.dataTransfer.getData('text/plain');
    const idx = draggedItemIdx !== null ? draggedItemIdx : Number(raw);
    setDraggedItemIdx(null);
    setDragOverTarget(null);
    if (Number.isInteger(idx) && idx >= 0 && idx < totalCount) {
      assignItem(idx, -1);
    }
  };

  const handleItemClick = (itemIdx: number) => {
    if (isSubmitted) return;
    setSelectedItemIdx((prev) => (prev === itemIdx ? null : itemIdx));
  };

  const handleGroupClick = (groupIdx: number) => {
    if (isSubmitted || selectedItemIdx === null) return;
    assignItem(selectedItemIdx, groupIdx);
  };

  const handleSubmit = () => {
    if (isSubmitted || !allPlaced) return;
    setSelectedItemIdx(null);
    onSubmitAssignments(assignments);
  };

  const unplacedIndices = items
    .map((_, idx) => idx)
    .filter((idx) => assignments[idx] < 0);

  const correctCount = answerState?.correctCount ?? 0;
  const isAllCorrect = isSubmitted && totalCount > 0 && correctCount === totalCount;
  const isPartial = isSubmitted && !isAllCorrect && correctCount > 0;
  const pointsEarned = answerState?.pointsEarned ?? 0;
  const scorePercent =
    totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

  const selectedItem =
    selectedItemIdx !== null && items[selectedItemIdx]
      ? items[selectedItemIdx]
      : null;

  const gridColsClass =
    groups.length === 3
      ? 'grid-cols-1 @lg:grid-cols-3'
      : 'grid-cols-1 @lg:grid-cols-2';

  return (
    <article className={CARD_TYPOGRAPHY.cardSurface}>
      <CardHeader
        title={card.question}
        variant="question"
        points={maxPoints}
        className="mb-3 @lg:mb-4"
        instruction={
          !isSubmitted ? (
            <p className={`mt-1.5 ${CARD_TYPOGRAPHY.instruction}`}>
              {card.instruction?.trim() ? (
                <RichText text={card.instruction.trim()} inline />
              ) : (
                'Kéo thả mục vào nhóm phù hợp, hoặc chạm chọn mục rồi chạm vào nhóm.'
              )}
            </p>
          ) : undefined
        }
      />

      {/* Selection prompt banner when tapping on mobile */}
      {!isSubmitted && selectedItem && (
        <div
          role="status"
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0068B8]/40 bg-[#0068B8]/8 px-3 py-2 text-[0.88em] text-[#004E8A]"
        >
          <span className="min-w-0 flex-1 font-medium">
            Đang chọn:{' '}
            <strong>
              {selectedItem.text.trim() ? (
                <RichText text={selectedItem.text.trim()} inline />
              ) : (
                `Mục #${(selectedItemIdx ?? 0) + 1}`
              )}
            </strong>{' '}
            – chạm vào nhóm bên dưới để xếp.
          </span>
          <button
            type="button"
            onClick={() => setSelectedItemIdx(null)}
            className="min-h-[36px] shrink-0 rounded-lg border border-[#0068B8]/30 bg-white px-2.5 py-1 text-xs font-semibold text-[#004E8A] hover:bg-slate-50 cursor-pointer"
          >
            Bỏ chọn
          </button>
        </div>
      )}

      {/* Unplaced items pool (hidden once submitted) */}
      {!isSubmitted && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (dragOverTarget !== 'pool') setDragOverTarget('pool');
          }}
          onDragLeave={() => {
            if (dragOverTarget === 'pool') setDragOverTarget(null);
          }}
          onDrop={handleDropOnPool}
          className={`mb-4 rounded-xl border-2 border-dashed p-3 transition-colors ${
            dragOverTarget === 'pool'
              ? 'border-[#0068B8] bg-[#0068B8]/5'
              : 'border-slate-300 bg-slate-50/80'
          }`}
        >
          <div className="mb-2 flex items-center justify-between gap-2 text-[0.84em] font-semibold text-slate-600">
            <span>Các mục cần phân loại</span>
            <span className="tabular-nums">
              Đã xếp {placedCount}/{totalCount}
            </span>
          </div>

          {unplacedIndices.length > 0 ? (
            <div className="flex flex-col gap-2">
              {unplacedIndices.map((itemIdx) => {
                const item = items[itemIdx];
                const isSelected = selectedItemIdx === itemIdx;
                const label = item.text.trim() || `Mục #${itemIdx + 1}`;

                return (
                  <div
                    key={item.id || itemIdx}
                    draggable
                    onDragStart={(e) => handleDragStart(e, itemIdx)}
                    onDragEnd={handleDragEnd}
                    onClick={() => handleItemClick(itemIdx)}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleItemClick(itemIdx);
                      }
                    }}
                    className={`flex min-h-[48px] min-w-0 items-center gap-2.5 rounded-xl border-2 bg-white px-3 py-2 text-left transition-all select-none cursor-grab active:cursor-grabbing ${
                      isSelected
                        ? 'border-[#0068B8] bg-[#0068B8]/5 ring-2 ring-[#0068B8]/25 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <GripVertical
                      className="h-4 w-4 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    <ItemThumbnail
                      imagePath={item.image}
                      alt={label}
                      onZoom={(src, alt) => setZoomImage({ src, alt })}
                    />
                    <span className="min-w-0 flex-1 break-words text-[0.94em] font-medium leading-snug text-slate-800">
                      {item.text.trim() ? (
                        <RichText text={item.text} inline />
                      ) : (
                        <span className="text-slate-500">Mục #{itemIdx + 1}</span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-1.5 text-center text-[0.88em] font-medium text-[#53833A]">
              Đã xếp tất cả mục vào nhóm. Bạn có thể đổi lại hoặc bấm Kiểm tra.
            </p>
          )}
        </div>
      )}

      {/* Group Dropzones */}
      <div className={`grid gap-3 ${gridColsClass}`}>
        {groups.map((groupName, gIdx) => {
          const accent =
            GROUP_HEADER_ACCENTS[gIdx % GROUP_HEADER_ACCENTS.length];
          const isDropTarget = dragOverTarget === gIdx;
          const isTapReady = !isSubmitted && selectedItemIdx !== null;

          // Before submit: show learner's current assignments.
          // After submit: move wrong items into their CORRECT group!
          const groupItemIndices = items
            .map((it, idx) => ({ it, idx }))
            .filter(({ it, idx }) =>
              isSubmitted
                ? it.groupIndex === gIdx
                : assignments[idx] === gIdx,
            )
            .map(({ idx }) => idx);

          return (
            <div
              key={gIdx}
              onDragOver={(e) => {
                if (isSubmitted) return;
                e.preventDefault();
                if (dragOverTarget !== gIdx) setDragOverTarget(gIdx);
              }}
              onDragLeave={() => {
                if (dragOverTarget === gIdx) setDragOverTarget(null);
              }}
              onDrop={(e) => handleDropOnGroup(e, gIdx)}
              onClick={() => handleGroupClick(gIdx)}
              className={`flex min-w-0 flex-col rounded-xl border border-t-4 bg-white transition-all ${accent.split(' ')[0]} ${
                isDropTarget
                  ? 'border-[#0068B8] ring-2 ring-[#0068B8]/30 bg-[#0068B8]/5'
                  : isTapReady
                    ? 'border-[#0068B8]/60 ring-2 ring-[#0068B8]/15 cursor-pointer hover:bg-slate-50'
                    : 'border-slate-200'
              }`}
            >
              <div
                className={`flex min-h-[44px] items-center justify-between gap-2 border-b border-slate-200/80 px-3 py-2 ${accent.split(' ').slice(1).join(' ')}`}
              >
                <h3 className="min-w-0 flex-1 break-words text-[0.94em] font-bold leading-snug">
                  {applyKeepTogether(groupName.trim() || `Nhóm ${gIdx + 1}`)}
                </h3>
                <span className="shrink-0 rounded-md bg-white/80 px-2 py-0.5 text-xs font-bold tabular-nums text-slate-700">
                  {groupItemIndices.length}
                </span>
              </div>

              <div className="flex flex-1 flex-col gap-2 p-2.5 min-h-[84px]">
                {groupItemIndices.map((itemIdx) => {
                  const item = items[itemIdx];
                  const label = item.text.trim() || `Mục #${itemIdx + 1}`;
                  const learnerGroup = assignments[itemIdx];
                  const wasCorrect = learnerGroup === item.groupIndex;
                  const isSelected = !isSubmitted && selectedItemIdx === itemIdx;

                  if (isSubmitted) {
                    const oldGroupName =
                      learnerGroup >= 0 && groups[learnerGroup]
                        ? groups[learnerGroup]
                        : 'Chưa xếp';

                    return (
                      <div
                        key={item.id || itemIdx}
                        className={`flex min-w-0 flex-col gap-1.5 rounded-lg border-2 p-2.5 ${
                          wasCorrect
                            ? 'border-[#53833A] bg-emerald-50/70'
                            : 'border-[#C8102E] bg-red-50/70'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {wasCorrect ? (
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 text-[#53833A]"
                              aria-hidden="true"
                            />
                          ) : (
                            <XCircle
                              className="h-4 w-4 shrink-0 text-[#C8102E]"
                              aria-hidden="true"
                            />
                          )}
                          <ItemThumbnail
                            imagePath={item.image}
                            alt={label}
                            onZoom={(src, alt) => setZoomImage({ src, alt })}
                          />
                          <span className="min-w-0 flex-1 break-words text-[0.9em] font-medium leading-snug text-slate-900">
                            {item.text.trim() ? (
                              <RichText text={item.text} inline />
                            ) : (
                              <span className="text-slate-600">
                                Mục #{itemIdx + 1}
                              </span>
                            )}
                          </span>
                        </div>
                        <p
                          className={`pl-6 text-[0.78em] font-semibold ${
                            wasCorrect ? 'text-[#2F5A1E]' : 'text-[#C8102E]'
                          }`}
                        >
                          {wasCorrect
                            ? 'Đúng'
                            : applyKeepTogether(
                                `Sai – bạn đã xếp vào "${oldGroupName}" (đã chuyển về nhóm đúng)`,
                              )}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={item.id || itemIdx}
                      draggable
                      onDragStart={(e) => handleDragStart(e, itemIdx)}
                      onDragEnd={handleDragEnd}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleItemClick(itemIdx);
                      }}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          handleItemClick(itemIdx);
                        }
                      }}
                      className={`flex min-h-[48px] min-w-0 items-center gap-2 rounded-lg border-2 bg-slate-50 px-2.5 py-2 select-none cursor-grab active:cursor-grabbing ${
                        isSelected
                          ? 'border-[#0068B8] bg-[#0068B8]/5 ring-2 ring-[#0068B8]/25'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <ItemThumbnail
                        imagePath={item.image}
                        alt={label}
                        onZoom={(src, alt) => setZoomImage({ src, alt })}
                      />
                      <span className="min-w-0 flex-1 break-words text-[0.9em] font-medium leading-snug text-slate-800">
                        {item.text.trim() ? (
                          <RichText text={item.text} inline />
                        ) : (
                          <span className="text-slate-500">
                            Mục #{itemIdx + 1}
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          assignItem(itemIdx, -1);
                        }}
                        aria-label={`Đưa "${label}" lại khay`}
                        title="Đưa lại khay"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-[#C8102E] cursor-pointer"
                      >
                        <Undo2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}

                {!isSubmitted && isTapReady && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleGroupClick(gIdx);
                    }}
                    className="mt-auto inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-dashed border-[#0068B8] bg-[#0068B8]/8 px-3 py-2 text-[0.84em] font-semibold text-[#004E8A] hover:bg-[#0068B8]/15 cursor-pointer"
                  >
                    + Xếp vào nhóm này
                  </button>
                )}

                {groupItemIndices.length === 0 && !isTapReady && (
                  <p className="my-auto py-3 text-center text-[0.82em] text-slate-400">
                    {isSubmitted ? 'Không có mục nào' : 'Kéo hoặc chạm để xếp'}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Submit button */}
      {!isSubmitted && (
        <div className="mt-4">
          <button
            type="button"
            disabled={!allPlaced}
            onClick={handleSubmit}
            style={
              allPlaced ? { backgroundColor: 'var(--color-primary)' } : undefined
            }
            className={`inline-flex min-h-[48px] w-full items-center justify-center rounded-xl px-5 py-3 text-[1em] font-semibold transition-transform ${
              allPlaced
                ? 'text-white active:scale-[0.99] cursor-pointer shadow-sm'
                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
          >
            {allPlaced
              ? 'Kiểm tra'
              : `Kiểm tra (còn ${totalCount - placedCount} mục chưa xếp)`}
          </button>
        </div>
      )}

      {/* Post-submit summary + explanation */}
      {isSubmitted && (
        <div
          role="status"
          className={`mt-4 rounded-xl border p-4 @lg:p-5 ${
            isAllCorrect
              ? 'border-emerald-300 bg-emerald-50/70'
              : isPartial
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
            ) : isPartial ? (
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
              <p className="text-[1.02em] font-bold text-slate-900 tabular-nums">
                {isAllCorrect
                  ? `Chính xác! Đúng ${correctCount}/${totalCount} mục (100%).`
                  : `Bạn xếp đúng ${correctCount}/${totalCount} mục (${scorePercent}%). Các mục sai đã được chuyển về đúng nhóm.`}
              </p>
              <p className="mt-0.5 text-[0.9em] font-medium text-slate-700 tabular-nums">
                Điểm đạt được: {formatOrderingPoints(pointsEarned)}/
                {formatOrderingPoints(maxPoints)} điểm
              </p>
            </div>
          </div>

          {card.explain?.trim() && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-white/90 p-3 @lg:p-3.5">
              <p className="text-[0.86em] font-bold text-slate-800">
                Giải thích:
              </p>
              <RichText
                text={card.explain}
                className="mt-1 text-[0.92em] leading-relaxed text-slate-700"
              />
            </div>
          )}
        </div>
      )}

      {/* Small image lightbox */}
      {zoomImage && (
        <ImageLightbox
          src={zoomImage.src}
          alt={zoomImage.alt}
          onClose={() => setZoomImage(null)}
        />
      )}
    </article>
  );
}
