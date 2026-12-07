import { useRef } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CategorizeCardData, CategorizeItem } from '../../types/lesson';
import { BLOOM_LEVELS, isValidBloomLevel } from '../../utils/bloom';
import {
  MAX_CATEGORIZE_GROUPS,
  MAX_CATEGORIZE_ITEMS,
  MIN_CATEGORIZE_GROUPS,
  MIN_CATEGORIZE_ITEMS,
  createCategorizeItemId,
  filterVisibleCategorizeCard,
  getVisibleCategorizeGroupCount,
  isCategorizeGroupHidden,
} from '../../utils/categorizeUtils';
import { RichTextarea } from './RichTextarea';

interface CategorizeInspectorProps {
  card: CategorizeCardData;
  assetUrls?: Record<string, string>;
  isProcessingMedia: boolean;
  onUploadImage: (file: File, onPathReady: (relPath: string) => void) => void;
  onUpdateCard: (next: CategorizeCardData) => void;
}

export function CategorizeInspector({
  card,
  assetUrls,
  isProcessingMedia,
  onUploadImage,
  onUpdateCard,
}: CategorizeInspectorProps) {
  const groups = Array.isArray(card.groups) ? card.groups : [];
  const items = Array.isArray(card.items) ? card.items : [];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetIdxRef = useRef<number | null>(null);

  const bloomValue = card.bloom ?? 'HIỂU';
  const bloomIsUnknown = !isValidBloomLevel(card.bloom);

  const resolveThumbUrl = (relPath?: string): string | undefined => {
    if (!relPath) return undefined;
    if (assetUrls?.[relPath]) return assetUrls[relPath];
    if (
      relPath.startsWith('data:') ||
      relPath.startsWith('blob:') ||
      relPath.startsWith('http')
    ) {
      return relPath;
    }
    return `./${relPath}`;
  };

  const visibleGroupCount = getVisibleCategorizeGroupCount(card);
  const hasHiddenGroup = visibleGroupCount < groups.length;
  const visibleItemCount = hasHiddenGroup
    ? filterVisibleCategorizeCard(card).items.length
    : items.length;

  const normalizeHiddenGroups = (flags: boolean[]): boolean[] | undefined =>
    flags.some(Boolean) ? flags : undefined;

  const handleAddGroup = () => {
    if (groups.length >= MAX_CATEGORIZE_GROUPS) return;
    const nextHidden = card.hiddenGroups
      ? normalizeHiddenGroups([
          ...groups.map((_, i) => isCategorizeGroupHidden(card, i)),
          false,
        ])
      : undefined;
    onUpdateCard({
      ...card,
      groups: [...groups, `Nhóm ${groups.length + 1}`],
      hiddenGroups: nextHidden,
    });
  };

  const handleUpdateGroup = (gIdx: number, name: string) => {
    const next = groups.map((g, i) => (i === gIdx ? name : g));
    onUpdateCard({ ...card, groups: next });
  };

  const handleToggleHideGroup = (gIdx: number) => {
    const currentlyHidden = isCategorizeGroupHidden(card, gIdx);
    if (!currentlyHidden && visibleGroupCount <= MIN_CATEGORIZE_GROUPS) {
      return;
    }
    const nextFlags = groups.map((_, i) =>
      i === gIdx ? !currentlyHidden : isCategorizeGroupHidden(card, i),
    );
    onUpdateCard({
      ...card,
      hiddenGroups: normalizeHiddenGroups(nextFlags),
    });
  };

  const handleRemoveGroup = (gIdx: number) => {
    if (groups.length <= MIN_CATEGORIZE_GROUPS) return;
    const nextGroups = groups.filter((_, i) => i !== gIdx);
    let nextFlags = groups
      .map((_, i) => isCategorizeGroupHidden(card, i))
      .filter((_, i) => i !== gIdx);
    // Keep at least MIN_CATEGORIZE_GROUPS visible after deletion
    const remainingVisible = nextFlags.filter((h) => !h).length;
    if (remainingVisible < MIN_CATEGORIZE_GROUPS) {
      nextFlags = nextFlags.map(() => false);
    }
    const nextItems = items.map((item) => {
      if (item.groupIndex === gIdx) {
        return { ...item, groupIndex: 0 };
      }
      if (item.groupIndex > gIdx) {
        return { ...item, groupIndex: item.groupIndex - 1 };
      }
      return item;
    });
    onUpdateCard({
      ...card,
      groups: nextGroups,
      hiddenGroups: normalizeHiddenGroups(nextFlags),
      items: nextItems,
    });
  };

  const handleAddItem = () => {
    if (items.length >= MAX_CATEGORIZE_ITEMS) return;
    const nextItem: CategorizeItem = {
      id: createCategorizeItemId(),
      text: '',
      groupIndex: items.length % Math.max(1, groups.length),
    };
    onUpdateCard({ ...card, items: [...items, nextItem] });
  };

  const handleUpdateItem = (iIdx: number, patch: Partial<CategorizeItem>) => {
    const next = items.map((it, i) => (i === iIdx ? { ...it, ...patch } : it));
    onUpdateCard({ ...card, items: next });
  };

  const handleRemoveItem = (iIdx: number) => {
    if (items.length <= MIN_CATEGORIZE_ITEMS) return;
    onUpdateCard({
      ...card,
      items: items.filter((_, i) => i !== iIdx),
    });
  };

  const triggerItemImageUpload = (iIdx: number) => {
    uploadTargetIdxRef.current = iIdx;
    fileInputRef.current?.click();
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          const targetIdx = uploadTargetIdxRef.current;
          if (f && targetIdx !== null) {
            onUploadImage(f, (relPath) =>
              handleUpdateItem(targetIdx, { image: relPath }),
            );
          }
        }}
      />

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Đề bài / Câu hỏi
        </label>
        <RichTextarea
          minRows={2}
          value={card.question}
          onChange={(next) => onUpdateCard({ ...card, question: next })}
          className="mt-1.5"
        />
      </div>

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Hướng dẫn ngắn (tùy chọn)
        </label>
        <input
          type="text"
          value={card.instruction ?? ''}
          onChange={(e) =>
            onUpdateCard({
              ...card,
              instruction: e.target.value ? e.target.value : undefined,
            })
          }
          placeholder="Kéo thả mục vào nhóm phù hợp, hoặc chạm chọn mục rồi chạm vào nhóm."
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
        />
      </div>

      {/* Groups (2-3) */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-base font-semibold text-slate-900">
            Các nhóm phân loại ({groups.length}/{MAX_CATEGORIZE_GROUPS})
          </span>
          {groups.length < MAX_CATEGORIZE_GROUPS && (
            <button
              type="button"
              onClick={handleAddGroup}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm nhóm</span>
            </button>
          )}
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Từ 2 đến 3 nhóm (ví dụ: Đúng chuẩn / Sai chuẩn). Bấm biểu tượng mắt để ẩn/hiện nhóm với học viên (giữ tối thiểu 2 nhóm hiển thị).
        </p>

        <div className="mt-3 flex flex-col gap-2">
          {groups.map((groupName, gIdx) => {
            const isHidden = isCategorizeGroupHidden(card, gIdx);
            const canHide = isHidden || visibleGroupCount > MIN_CATEGORIZE_GROUPS;
            return (
              <div
                key={gIdx}
                className={`flex items-center gap-2 ${isHidden ? 'opacity-70' : ''}`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white ${
                    isHidden ? 'bg-slate-400' : 'bg-[#0068B8]'
                  }`}
                >
                  {gIdx + 1}
                </span>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => handleUpdateGroup(gIdx, e.target.value)}
                  placeholder={`Tên nhóm ${gIdx + 1}`}
                  className={`min-h-[44px] min-w-0 flex-1 rounded-xl border px-3 py-1.5 text-base ${
                    isHidden
                      ? 'border-dashed border-slate-300 bg-slate-100 text-slate-600'
                      : 'border-slate-300 bg-white text-slate-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => handleToggleHideGroup(gIdx)}
                  disabled={!canHide}
                  aria-label={
                    isHidden
                      ? `Hiện nhóm ${gIdx + 1}`
                      : canHide
                        ? `Ẩn nhóm ${gIdx + 1}`
                        : `Không thể ẩn nhóm ${gIdx + 1} (cần giữ ít nhất 2 nhóm hiển thị)`
                  }
                  title={
                    isHidden
                      ? 'Đang ẩn với học viên — bấm để hiện lại'
                      : canHide
                        ? 'Ẩn nhóm này (và các mục thuộc nhóm) với học viên'
                        : 'Cần giữ ít nhất 2 nhóm hiển thị cho học viên'
                  }
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                    isHidden
                      ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 cursor-pointer'
                      : canHide
                        ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer'
                        : 'border-slate-200 bg-slate-100 text-slate-300 cursor-not-allowed'
                  }`}
                >
                  {isHidden ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                {groups.length > MIN_CATEGORIZE_GROUPS && (
                  <button
                    type="button"
                    onClick={() => handleRemoveGroup(gIdx)}
                    aria-label={`Xóa nhóm ${gIdx + 1}`}
                    title="Xóa nhóm"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-[#C8102E] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Items (4-10) */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-base font-semibold text-slate-900">
            Các mục cần xếp ({items.length}/{MAX_CATEGORIZE_ITEMS}
            {hasHiddenGroup ? ` · hiện ${visibleItemCount}` : ''})
          </span>
          {items.length < MAX_CATEGORIZE_ITEMS && (
            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm mục</span>
            </button>
          )}
        </div>

        {hasHiddenGroup && visibleItemCount < MIN_CATEGORIZE_ITEMS && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-900"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <span>
              Hiện chỉ còn {visibleItemCount} mục hiển thị với học viên. Cần ít nhất {MIN_CATEGORIZE_ITEMS} mục hiển thị để xuất bài học.
            </span>
          </div>
        )}

        {items.map((item, iIdx) => {
          const thumbUrl = resolveThumbUrl(item.image);
          const itemHiddenByGroup = isCategorizeGroupHidden(card, item.groupIndex);
          return (
            <div
              key={item.id || iIdx}
              className={`rounded-xl border p-3 ${
                itemHiddenByGroup
                  ? 'border-dashed border-slate-300 bg-slate-50 opacity-75'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-700">
                    Mục #{iIdx + 1}
                  </span>
                  {itemHiddenByGroup && (
                    <span className="text-xs font-medium text-amber-800">
                      (Ẩn theo nhóm)
                    </span>
                  )}
                </div>
                {items.length > MIN_CATEGORIZE_ITEMS && (
                  <button
                    type="button"
                    onClick={() => handleRemoveItem(iIdx)}
                    aria-label={`Xóa mục ${iIdx + 1}`}
                    title="Xóa mục"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-[#C8102E] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <input
                type="text"
                value={item.text}
                onChange={(e) =>
                  handleUpdateItem(iIdx, { text: e.target.value })
                }
                placeholder="Nội dung mục (chữ, hoặc để trống nếu chỉ dùng ảnh)"
                className="mt-2 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {thumbUrl ? (
                    <div className="relative h-11 w-11 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                      <img
                        src={thumbUrl}
                        alt={`Ảnh mục ${iIdx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateItem(iIdx, { image: undefined })
                        }
                        aria-label={`Gỡ ảnh mục ${iIdx + 1}`}
                        title="Gỡ ảnh"
                        className="absolute right-0 top-0 flex h-5 w-5 items-center justify-center rounded-bl bg-black/70 text-white hover:bg-[#C8102E] cursor-pointer"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    disabled={isProcessingMedia}
                    onClick={() => triggerItemImageUpload(iIdx)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {thumbUrl ? (
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{thumbUrl ? 'Đổi ảnh' : 'Thêm ảnh nhỏ'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <label className="text-xs font-medium text-slate-600">
                    Thuộc nhóm:
                  </label>
                  <select
                    value={item.groupIndex}
                    onChange={(e) =>
                      handleUpdateItem(iIdx, {
                        groupIndex: Number(e.target.value),
                      })
                    }
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-medium text-slate-800"
                  >
                    {groups.map((g, gIdx) => (
                      <option key={gIdx} value={gIdx}>
                        {gIdx + 1}. {g.trim() || `Nhóm ${gIdx + 1}`}
                        {isCategorizeGroupHidden(card, gIdx) ? ' (đang ẩn)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* General explanation */}
      <div>
        <label className="block text-base font-semibold text-slate-900">
          Giải thích chung (hiện sau khi kiểm tra)
        </label>
        <RichTextarea
          minRows={3}
          value={card.explain ?? ''}
          onChange={(next) => onUpdateCard({ ...card, explain: next })}
          className="mt-1.5"
        />
      </div>

      {/* Points & Bloom */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-base font-semibold text-slate-900">
            Điểm thẻ
          </label>
          <input
            type="number"
            min={0.5}
            max={100}
            step={0.5}
            value={card.points ?? 1}
            onChange={(e) => {
              const v = Number(e.target.value);
              onUpdateCard({
                ...card,
                points: Number.isFinite(v) && v > 0 ? v : 1,
              });
            }}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base tabular-nums"
          />
        </div>

        <div>
          <label className="block text-base font-semibold text-slate-900">
            Mức độ Bloom
          </label>
          <select
            value={bloomIsUnknown ? '' : bloomValue}
            onChange={(e) =>
              onUpdateCard({
                ...card,
                bloom: e.target.value || undefined,
              })
            }
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
          >
            {bloomIsUnknown && (
              <option value="">(Giá trị lạ: {card.bloom})</option>
            )}
            {BLOOM_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </div>
      </div>

      {bloomIsUnknown && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Mức Bloom &ldquo;{card.bloom}&rdquo; không nằm trong 6 mức chuẩn. Vui lòng chọn lại.
          </span>
        </div>
      )}

      <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
        Cách tính điểm: <strong>Số mục xếp đúng ÷ Tổng số mục × Điểm thẻ</strong>. Sau khi bấm Kiểm tra, các mục sai sẽ tự chuyển về đúng nhóm.
      </p>
    </>
  );
}
