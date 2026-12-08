import { AlertTriangle, ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { OrderingCardData } from '../../types/lesson';
import { BLOOM_LEVELS, isValidBloomLevel } from '../../utils/bloom';
import {
  MAX_ORDERING_ITEMS,
  MIN_ORDERING_ITEMS,
} from '../../utils/orderingUtils';
import { LONG_QUESTION_HINT, isLongQuestion } from '../../utils/typography';
import { RichTextarea } from './RichTextarea';

interface OrderingInspectorProps {
  card: OrderingCardData;
  onUpdateCard: (next: OrderingCardData) => void;
}

export function OrderingInspector({
  card,
  onUpdateCard,
}: OrderingInspectorProps) {
  const items = card.items ?? [];
  const canAdd = items.length < MAX_ORDERING_ITEMS;
  const canRemove = items.length > MIN_ORDERING_ITEMS;
  const bloomIsUnknown = !isValidBloomLevel(card.bloom);

  const handleUpdateItem = (index: number, value: string) => {
    const next = [...items];
    next[index] = value;
    onUpdateCard({ ...card, items: next });
  };

  const handleMoveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    onUpdateCard({ ...card, items: next });
  };

  const handleAddItem = () => {
    if (!canAdd) return;
    onUpdateCard({ ...card, items: [...items, ''] });
  };

  const handleRemoveItem = (index: number) => {
    if (!canRemove) return;
    const next = items.filter((_, i) => i !== index);
    onUpdateCard({ ...card, items: next });
  };

  return (
    <>
      <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 text-sm text-slate-700">
        Nhập các bước theo <strong>ĐÚNG thứ tự</strong> từ 1 đến {items.length}. Khi học viên mở thẻ, hệ thống tự động xáo trộn (không trùng thứ tự đúng).
      </div>

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Bối cảnh (không bắt buộc)
        </label>
        <RichTextarea
          minRows={2}
          value={card.context ?? ''}
          onChange={(next) =>
            onUpdateCard({
              ...card,
              context: next.trim() ? next : undefined,
            })
          }
          ariaLabel="Bối cảnh câu hỏi sắp xếp thứ tự"
          placeholder="Mô tả tình huống hoặc thông tin nền trước đề bài..."
          className="mt-1.5"
        />
      </div>

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Đề bài
        </label>
        <RichTextarea
          minRows={3}
          value={card.question}
          onChange={(next) => onUpdateCard({ ...card, question: next })}
          ariaLabel="Đề bài sắp xếp thứ tự"
          placeholder="Ví dụ: Hãy sắp xếp đúng quy trình xử lý hàng cận date tại Trung tâm MM."
          className="mt-1.5"
        />
        {isLongQuestion(card.question) && (
          <p className="mt-1.5 text-sm font-medium text-amber-700">
            {LONG_QUESTION_HINT}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-semibold text-slate-800">
            Điểm câu hỏi
          </label>
          <input
            type="number"
            min={0}
            max={100}
            step={0.5}
            value={card.points ?? 1}
            onChange={(e) => {
              const parsed = parseFloat(e.target.value);
              onUpdateCard({
                ...card,
                points:
                  Number.isFinite(parsed) && parsed >= 0 ? parsed : 1,
              });
            }}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 tabular-nums focus:border-[#0068B8] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800">
            Mức độ Bloom
          </label>
          <select
            value={card.bloom ?? ''}
            onChange={(e) =>
              onUpdateCard({
                ...card,
                bloom: e.target.value || undefined,
              })
            }
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-[#0068B8] focus:outline-none"
          >
            <option value="">-- Không chọn --</option>
            {bloomIsUnknown && card.bloom && (
              <option value={card.bloom}>{card.bloom} (không chuẩn)</option>
            )}
            {BLOOM_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </div>
      </div>

      {bloomIsUnknown && card.bloom && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <span>
            Mức độ Bloom &ldquo;{card.bloom}&rdquo; không nằm trong 6 mức chuẩn. Vui lòng chọn lại.
          </span>
        </div>
      )}

      <label className="flex min-h-[44px] items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 cursor-pointer">
        <div className="min-w-0">
          <span className="block text-base font-medium text-slate-900">
            Chấm từng phần
          </span>
          <span className="mt-0.5 block text-sm text-slate-500">
            Bật: điểm = % bước xếp đúng vị trí. Tắt: phải đúng tất cả mới được điểm.
          </span>
        </div>
        <input
          type="checkbox"
          checked={Boolean(card.partialCredit)}
          onChange={(e) =>
            onUpdateCard({
              ...card,
              partialCredit: e.target.checked,
            })
          }
          className="mt-1 h-5 w-5 shrink-0 accent-[#C8102E] cursor-pointer"
        />
      </label>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <label className="text-base font-semibold text-slate-900">
            Các bước theo ĐÚNG thứ tự ({items.length}/{MAX_ORDERING_ITEMS})
          </label>
          <span className="text-xs font-medium text-slate-500">
            {MIN_ORDERING_ITEMS}–{MAX_ORDERING_ITEMS} bước
          </span>
        </div>

        <div className="flex flex-col gap-2.5">
          {items.map((stepText, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === items.length - 1;
            return (
              <div
                key={idx}
                className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5"
              >
                <span className="mt-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0068B8] text-sm font-bold tabular-nums text-white">
                  {idx + 1}
                </span>

                <textarea
                  rows={2}
                  value={stepText}
                  onChange={(e) => handleUpdateItem(idx, e.target.value)}
                  placeholder={`Nhập nội dung bước ${idx + 1}...`}
                  aria-label={`Nội dung bước ${idx + 1}`}
                  className="min-h-[44px] min-w-0 flex-1 resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-snug text-slate-900 focus:border-[#0068B8] focus:outline-none"
                />

                <div className="flex shrink-0 flex-col gap-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMoveItem(idx, -1)}
                      disabled={isFirst}
                      aria-label={`Di chuyển bước ${idx + 1} lên`}
                      title="Di chuyển lên"
                      className={`flex h-8 w-8 min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 ${
                        isFirst
                          ? 'opacity-30 cursor-not-allowed'
                          : 'hover:bg-slate-100 cursor-pointer'
                      }`}
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveItem(idx, 1)}
                      disabled={isLast}
                      aria-label={`Di chuyển bước ${idx + 1} xuống`}
                      title="Di chuyển xuống"
                      className={`flex h-8 w-8 min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 ${
                        isLast
                          ? 'opacity-30 cursor-not-allowed'
                          : 'hover:bg-slate-100 cursor-pointer'
                      }`}
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveItem(idx)}
                    disabled={!canRemove}
                    aria-label={`Xóa bước ${idx + 1}`}
                    title={
                      canRemove
                        ? 'Xóa bước này'
                        : `Cần tối thiểu ${MIN_ORDERING_ITEMS} bước`
                    }
                    className={`flex h-8 w-full min-h-[32px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 ${
                      !canRemove
                        ? 'opacity-30 cursor-not-allowed'
                        : 'hover:border-red-200 hover:bg-red-50 hover:text-[#C8102E] cursor-pointer'
                    }`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleAddItem}
          disabled={!canAdd}
          className={`mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 ${
            canAdd
              ? 'hover:border-[#0068B8] hover:text-[#0068B8] cursor-pointer'
              : 'opacity-45 cursor-not-allowed'
          }`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>
            {canAdd
              ? 'Thêm bước'
              : `Đã đạt tối đa ${MAX_ORDERING_ITEMS} bước`}
          </span>
        </button>
      </div>

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Giải thích sau khi kiểm tra (không bắt buộc)
        </label>
        <RichTextarea
          minRows={3}
          value={card.explain ?? ''}
          onChange={(next) => onUpdateCard({ ...card, explain: next })}
          ariaLabel="Giải thích thứ tự đúng"
          placeholder="Giải thích ngắn gọn vì sao cần thực hiện đúng trình tự này..."
          className="mt-1.5"
        />
      </div>
    </>
  );
}
