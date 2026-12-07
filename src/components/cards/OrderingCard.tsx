import { useCallback, useEffect, useRef, useState } from 'react';
import Sortable from 'sortablejs';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GripVertical,
  XCircle,
} from 'lucide-react';
import { OrderingAnswerState, OrderingCardData } from '../../types/lesson';
import { RichText } from '../RichText';
import { stripRichTextMarkers } from '../../utils/richText';
import {
  formatOrderingPoints,
  getValidOrderingOrder,
} from '../../utils/orderingUtils';
import { CardHeader } from './CardHeader';

interface OrderingCardProps {
  card: OrderingCardData;
  answerState?: OrderingAnswerState;
  onChangeOrder: (nextOrder: number[]) => void;
  onSubmitOrder: (finalOrder: number[]) => void;
}

export function OrderingCard({
  card,
  answerState,
  onChangeOrder,
  onSubmitOrder,
}: OrderingCardProps) {
  const isSubmitted = Boolean(answerState?.submitted);
  const itemCount = card.items.length;

  const [movedOrigIdx, setMovedOrigIdx] = useState<number | null>(null);
  const movedTimerRef = useRef<number | null>(null);

  const flashMovedItem = useCallback((origIdx: number) => {
    setMovedOrigIdx(origIdx);
    if (movedTimerRef.current !== null) {
      window.clearTimeout(movedTimerRef.current);
    }
    movedTimerRef.current = window.setTimeout(() => {
      setMovedOrigIdx(null);
      movedTimerRef.current = null;
    }, 500);
  }, []);

  useEffect(() => {
    return () => {
      if (movedTimerRef.current !== null) {
        window.clearTimeout(movedTimerRef.current);
      }
    };
  }, []);

  const fallbackOrderRef = useRef<{ count: number; order: number[] } | null>(
    null,
  );
  if (
    !fallbackOrderRef.current ||
    fallbackOrderRef.current.count !== itemCount
  ) {
    fallbackOrderRef.current = {
      count: itemCount,
      order: getValidOrderingOrder(itemCount, card.itemOrder),
    };
  }

  const currentOrder =
    answerState?.currentOrder && answerState.currentOrder.length === itemCount
      ? getValidOrderingOrder(itemCount, answerState.currentOrder)
      : card.itemOrder && card.itemOrder.length === itemCount
        ? getValidOrderingOrder(itemCount, card.itemOrder)
        : fallbackOrderRef.current.order;

  const listRef = useRef<HTMLOListElement | null>(null);
  const orderRef = useRef<number[]>(currentOrder);
  orderRef.current = currentOrder;
  const onChangeOrderRef = useRef(onChangeOrder);
  onChangeOrderRef.current = onChangeOrder;

  useEffect(() => {
    const el = listRef.current;
    if (!el || isSubmitted) return;

    const sortable = Sortable.create(el, {
      animation: 150,
      filter: 'button',
      preventOnFilter: false,
      delay: 80,
      delayOnTouchOnly: true,
      touchStartThreshold: 4,
      ghostClass: 'sortable-drop-ghost',
      chosenClass: 'sortable-chosen-card',
      scroll: true,
      forceAutoScrollFallback: true,
      scrollSensitivity: 55,
      scrollSpeed: 12,
      bubbleScroll: true,
      onEnd(evt) {
        const { oldIndex, newIndex, from, item } = evt;
        if (
          oldIndex === undefined ||
          newIndex === undefined ||
          oldIndex === newIndex
        ) {
          return;
        }
        // Revert SortableJS DOM mutation so React reconciles cleanly
        from.removeChild(item);
        if (oldIndex < from.children.length) {
          from.insertBefore(item, from.children[oldIndex]);
        } else {
          from.appendChild(item);
        }

        const next = [...orderRef.current];
        const [moved] = next.splice(oldIndex, 1);
        next.splice(newIndex, 0, moved);
        flashMovedItem(moved);
        onChangeOrderRef.current(next);
      },
    });

    return () => {
      sortable.destroy();
    };
  }, [flashMovedItem, isSubmitted, itemCount]);

  const handleMove = (pos: number, delta: -1 | 1) => {
    if (isSubmitted) return;
    const target = pos + delta;
    if (target < 0 || target >= currentOrder.length) return;
    const next = [...currentOrder];
    const movedItem = next[pos];
    [next[pos], next[target]] = [next[target], next[pos]];
    flashMovedItem(movedItem);
    onChangeOrder(next);
  };

  const handleCheck = () => {
    if (isSubmitted || itemCount === 0) return;
    setMovedOrigIdx(null);
    onSubmitOrder([...currentOrder]);
  };

  const correctCount = answerState?.correctCount ?? 0;
  const totalCount = answerState?.totalCount ?? itemCount;
  const isAllCorrect = Boolean(answerState?.isCorrect);
  const scorePercent =
    totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const maxPoints = card.points ?? 1;
  const pointsEarned = answerState?.pointsEarned ?? 0;
  const isPartial =
    isSubmitted &&
    !isAllCorrect &&
    Boolean(card.partialCredit) &&
    correctCount > 0;

  return (
    <article className="flex h-full min-w-0 flex-col justify-center rounded-2xl border border-slate-200 bg-white p-3 @lg:p-7 shadow-sm">
      <CardHeader
        title={card.question}
        points={maxPoints}
        className="mb-4 @lg:mb-5"
        titleClassName="text-[1.18em] @lg:text-[1.36em] font-bold leading-snug"
        instruction={
          !isSubmitted ? (
            <p className="mt-2 text-[0.88em] leading-snug text-slate-600">
              Sắp xếp các bước từ trên xuống dưới (kéo hoặc bấm ▲▼), rồi bấm Kiểm tra.
            </p>
          ) : undefined
        }
      />

      <ol
        ref={listRef}
        aria-label={stripRichTextMarkers(card.question)}
        className="flex min-w-0 flex-col gap-2"
      >
        {currentOrder.map((origIdx, pos) => {
          const text = card.items[origIdx] ?? '';
          const isStepCorrect = origIdx === pos;
          const isFirst = pos === 0;
          const isLast = pos === currentOrder.length - 1;
          const isJustMoved = !isSubmitted && movedOrigIdx === origIdx;

          let rowClasses = isJustMoved
            ? 'border-[#C8102E]/40 bg-[#FDECEE]/75 text-slate-900'
            : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-300';
          let rowStyle: React.CSSProperties | undefined;
          let badgeBg = '#C8102E';

          if (isSubmitted) {
            if (isStepCorrect) {
              rowClasses = 'bg-emerald-50/75 text-slate-900';
              rowStyle = { borderColor: 'var(--color-success)' };
              badgeBg = 'var(--color-success)';
            } else {
              rowClasses = 'bg-red-50/75 text-slate-900';
              rowStyle = { borderColor: 'var(--color-primary)' };
              badgeBg = 'var(--color-primary)';
            }
          }

          return (
            <li
              key={origIdx}
              data-orig-index={origIdx}
              style={rowStyle}
              className={`flex min-w-0 items-center gap-2 @lg:gap-3 rounded-xl border-2 px-2.5 py-2 @lg:px-3.5 @lg:py-2.5 transition-colors duration-300 ${rowClasses} ${
                isSubmitted
                  ? 'cursor-default'
                  : 'select-none cursor-grab active:cursor-grabbing'
              }`}
            >
              {/* Icon kéo 16px */}
              {!isSubmitted && (
                <span
                  className="shrink-0 touch-none text-slate-400"
                  aria-hidden="true"
                >
                  <GripVertical className="h-4 w-4" />
                </span>
              )}

              {/* Số thứ tự hình tròn 24px */}
              <span
                style={{ backgroundColor: badgeBg }}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums text-white"
              >
                {pos + 1}
              </span>

              {/* Cột chữ: flex-1, min-w-0, xuống dòng theo từ (không break-all) */}
              <div className="min-w-0 flex-1">
                <p className="break-normal [overflow-wrap:break-word] text-[1em] font-medium leading-snug">
                  <RichText text={text} inline />
                </p>
                {isSubmitted && !isStepCorrect && (
                  <p className="mt-1 text-[0.78em] font-semibold text-[#C8102E]">
                    Vị trí đúng: {origIdx + 1}
                  </p>
                )}
              </div>

              {/* Cột nút ▲▼ xếp chồng dọc (~36px) hoặc biểu tượng kết quả */}
              {!isSubmitted ? (
                <div className="flex w-9 shrink-0 flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => handleMove(pos, -1)}
                    disabled={isFirst}
                    aria-label="Đưa lên"
                    title="Đưa lên"
                    className={`flex h-8 w-9 items-center justify-center rounded-md touch-manipulation transition-colors ${
                      isFirst
                        ? 'bg-slate-100 text-slate-300 cursor-not-allowed'
                        : 'bg-[#FDECEE] text-[#C8102E] hover:bg-[#FAD6DB] active:bg-[#F6C0C8] cursor-pointer'
                    }`}
                  >
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(pos, 1)}
                    disabled={isLast}
                    aria-label="Đưa xuống"
                    title="Đưa xuống"
                    className={`flex h-8 w-9 items-center justify-center rounded-md touch-manipulation transition-colors ${
                      isLast
                        ? 'bg-slate-100 text-slate-300 cursor-not-allowed'
                        : 'bg-[#FDECEE] text-[#C8102E] hover:bg-[#FAD6DB] active:bg-[#F6C0C8] cursor-pointer'
                    }`}
                  >
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : isStepCorrect ? (
                <CheckCircle2
                  className="h-5 w-5 shrink-0"
                  style={{ color: 'var(--color-success)' }}
                  aria-label="Đúng vị trí"
                />
              ) : (
                <XCircle
                  className="h-5 w-5 shrink-0"
                  style={{ color: 'var(--color-primary)' }}
                  aria-label="Sai vị trí"
                />
              )}
            </li>
          );
        })}
      </ol>

      {!isSubmitted && (
        <button
          type="button"
          onClick={handleCheck}
          disabled={itemCount === 0}
          className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl px-5 py-3 text-[0.98em] font-semibold text-white transition-transform active:scale-[0.99] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: 'var(--color-primary)' }}
        >
          Kiểm tra
        </button>
      )}

      {isSubmitted && (
        <div
          role="status"
          className={`mt-5 rounded-xl border p-4 @lg:p-5 ${
            isAllCorrect
              ? 'bg-emerald-50/70'
              : isPartial
                ? 'bg-amber-50/80 border-amber-400'
                : 'bg-red-50/70'
          }`}
          style={
            isAllCorrect
              ? { borderColor: 'var(--color-success)' }
              : isPartial
                ? undefined
                : { borderColor: 'var(--color-primary)' }
          }
        >
          <div className="flex items-start gap-2.5">
            {isAllCorrect ? (
              <CheckCircle2
                className="mt-0.5 h-6 w-6 shrink-0"
                style={{ color: 'var(--color-success)' }}
                aria-hidden="true"
              />
            ) : (
              <XCircle
                className="mt-0.5 h-6 w-6 shrink-0"
                style={{
                  color: isPartial ? '#B45309' : 'var(--color-primary)',
                }}
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 flex-1">
              <p
                className="text-[1.04em] font-bold leading-snug"
                style={{
                  color: isAllCorrect
                    ? 'var(--color-success)'
                    : isPartial
                      ? '#92400E'
                      : 'var(--color-primary)',
                }}
              >
                {isAllCorrect
                  ? `Chính xác! Đúng ${correctCount}/${totalCount} bước`
                  : isPartial
                    ? `Đúng một phần: ${correctCount}/${totalCount} bước (${scorePercent}%)`
                    : `Chưa chính xác – Đúng ${correctCount}/${totalCount} bước`}
              </p>
              <p className="mt-0.5 text-[0.88em] font-medium tabular-nums text-slate-700">
                Điểm đạt được: {formatOrderingPoints(pointsEarned)}/{formatOrderingPoints(maxPoints)} điểm
              </p>
            </div>
          </div>

          <div className="mt-3.5 rounded-lg border border-slate-200 bg-white/90 p-3 @lg:p-3.5">
            <p className="text-[0.88em] font-bold text-slate-800">
              Thứ tự đúng:
            </p>
            <ol className="mt-2 flex flex-col gap-1.5">
              {card.items.map((stepText, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-[0.92em] leading-snug text-slate-800"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#53833A] text-[0.78em] font-bold tabular-nums text-white">
                    {idx + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-normal [overflow-wrap:break-word]">
                    <RichText text={stepText} inline />
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {card.explain && (
            <div className="mt-3 text-[0.94em] leading-relaxed text-slate-800">
              <RichText text={card.explain} />
            </div>
          )}
        </div>
      )}
    </article>
  );
}
