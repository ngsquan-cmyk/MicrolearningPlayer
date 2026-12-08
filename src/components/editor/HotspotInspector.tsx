import { PointerEvent as ReactPointerEvent, ReactNode, useRef, useState } from 'react';
import { AlertTriangle, Crosshair, Trash2 } from 'lucide-react';
import { HotspotCardData, HotspotZone } from '../../types/lesson';
import { BLOOM_LEVELS, isValidBloomLevel } from '../../utils/bloom';
import {
  DEFAULT_HOTSPOT_MAX_WRONG_TAPS,
  DEFAULT_HOTSPOT_RADIUS,
  MAX_HOTSPOT_RADIUS,
  MAX_HOTSPOT_WRONG_TAPS,
  MAX_HOTSPOT_ZONES,
  MIN_HOTSPOT_RADIUS,
  MIN_HOTSPOT_WRONG_TAPS,
  clampHotspotCoord,
  clampHotspotRadius,
  createHotspotZoneId,
} from '../../utils/hotspotUtils';
import { RichTextarea } from './RichTextarea';

interface HotspotInspectorProps {
  card: HotspotCardData;
  imageSrc?: string;
  imageUploader: ReactNode;
  onUpdateCard: (next: HotspotCardData) => void;
}

type DragState =
  | {
      mode: 'move';
      index: number;
      pointerId: number;
      offsetX: number; // %
      offsetY: number; // %
    }
  | {
      mode: 'resize';
      index: number;
      pointerId: number;
    };

export function HotspotInspector({
  card,
  imageSrc,
  imageUploader,
  onUpdateCard,
}: HotspotInspectorProps) {
  const zones = Array.isArray(card.zones) ? card.zones : [];
  const [selectedZoneIndex, setSelectedZoneIndex] = useState<number | null>(
    zones.length > 0 ? 0 : null,
  );
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressNextAddRef = useRef(false);

  const bloomValue = card.bloom ?? 'PHÂN TÍCH';
  const bloomIsUnknown = !isValidBloomLevel(card.bloom);
  const maxWrongTaps = card.maxWrongTaps ?? DEFAULT_HOTSPOT_MAX_WRONG_TAPS;

  const updateZone = (index: number, patch: Partial<HotspotZone>) => {
    const next = zones.map((z, idx) => (idx === index ? { ...z, ...patch } : z));
    onUpdateCard({ ...card, zones: next });
  };

  const removeZone = (index: number) => {
    const next = zones.filter((_, idx) => idx !== index);
    onUpdateCard({ ...card, zones: next });
    if (selectedZoneIndex === index) {
      setSelectedZoneIndex(next.length > 0 ? Math.min(index, next.length - 1) : null);
    } else if (selectedZoneIndex !== null && selectedZoneIndex > index) {
      setSelectedZoneIndex(selectedZoneIndex - 1);
    }
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressNextAddRef.current) {
      suppressNextAddRef.current = false;
      return;
    }
    if (zones.length >= MAX_HOTSPOT_ZONES) return;
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const x = clampHotspotCoord(((e.clientX - rect.left) / rect.width) * 100);
    const y = clampHotspotCoord(((e.clientY - rect.top) / rect.height) * 100);

    const newZone: HotspotZone = {
      id: createHotspotZoneId(),
      x,
      y,
      radius: DEFAULT_HOTSPOT_RADIUS,
      name: '',
      explain: '',
    };
    const next = [...zones, newZone];
    onUpdateCard({ ...card, zones: next });
    setSelectedZoneIndex(next.length - 1);
  };

  const handleZonePointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    index: number,
  ) => {
    e.stopPropagation();
    const stage = stageRef.current;
    const zone = zones[index];
    if (!stage || !zone) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const pointerX = ((e.clientX - rect.left) / rect.width) * 100;
    const pointerY = ((e.clientY - rect.top) / rect.height) * 100;

    setSelectedZoneIndex(index);
    suppressNextAddRef.current = true;
    dragRef.current = {
      mode: 'move',
      index,
      pointerId: e.pointerId,
      offsetX: pointerX - zone.x,
      offsetY: pointerY - zone.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleResizePointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    index: number,
  ) => {
    e.stopPropagation();
    setSelectedZoneIndex(index);
    suppressNextAddRef.current = true;
    dragRef.current = {
      mode: 'resize',
      index,
      pointerId: e.pointerId,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const stage = stageRef.current;
    const zone = zones[drag.index];
    if (!stage || !zone) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    if (drag.mode === 'move') {
      const pointerX = ((e.clientX - rect.left) / rect.width) * 100;
      const pointerY = ((e.clientY - rect.top) / rect.height) * 100;
      updateZone(drag.index, {
        x: clampHotspotCoord(pointerX - drag.offsetX),
        y: clampHotspotCoord(pointerY - drag.offsetY),
      });
    } else if (drag.mode === 'resize') {
      const centerX = rect.left + (zone.x / 100) * rect.width;
      const centerY = rect.top + (zone.y / 100) * rect.height;
      const distPx = Math.hypot(e.clientX - centerX, e.clientY - centerY);
      const nextRadius = clampHotspotRadius((distPx / rect.width) * 100);
      updateZone(drag.index, { radius: nextRadius });
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setTimeout(() => {
      suppressNextAddRef.current = false;
    }, 0);
  };

  return (
    <>
      <div>
        <label className="block text-base font-semibold text-slate-900">
          Đề bài / Câu hỏi
        </label>
        <RichTextarea
          minRows={1}
          maxRows={3}
          showToolbar={false}
          value={card.title}
          onChange={(next) => onUpdateCard({ ...card, title: next })}
          placeholder="Ví dụ: Tìm các lỗi trưng bày trên kệ hàng tại Trung tâm MM"
          ariaLabel="Đề bài / Câu hỏi"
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
          placeholder="Chạm trực tiếp vào các vị trí có lỗi trên ảnh."
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
        />
      </div>

      {/* Existing image uploader + rotate/flip/crop panel */}
      {imageUploader}

      {/* Interactive Hotspot Placement Canvas */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
            <Crosshair className="h-4 w-4 text-[#C8102E]" aria-hidden="true" />
            <span>Đặt vùng lỗi trên ảnh</span>
          </div>
          <span className="text-sm font-semibold tabular-nums text-slate-600">
            {zones.length}/{MAX_HOTSPOT_ZONES} vùng
          </span>
        </div>

        <p className="mt-1 text-sm text-slate-600">
          Bấm lên ảnh để thêm vùng lỗi hình tròn (1–6 vùng). Kéo vòng tròn để di chuyển, kéo chấm tròn trên viền để đổi kích thước.
        </p>

        {imageSrc ? (
          <div
            ref={stageRef}
            onClick={handleStageClick}
            className={`relative mt-3 w-full select-none overflow-hidden rounded-xl border border-slate-300 bg-white ${
              zones.length < MAX_HOTSPOT_ZONES
                ? 'cursor-crosshair'
                : 'cursor-default'
            }`}
          >
            <img
              src={imageSrc}
              alt="Ảnh đặt vùng lỗi"
              draggable={false}
              className="block w-full h-auto pointer-events-none select-none"
            />

            {zones.map((zone, idx) => {
              const isSelected = selectedZoneIndex === idx;
              const r = clampHotspotRadius(zone.radius);
              return (
                <div
                  key={zone.id || idx}
                  onPointerDown={(e) => handleZonePointerDown(e, idx)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedZoneIndex(idx);
                  }}
                  style={{
                    left: `${zone.x}%`,
                    top: `${zone.y}%`,
                    width: `${r * 2}%`,
                    aspectRatio: '1 / 1',
                    transform: 'translate(-50%, -50%)',
                    touchAction: 'none',
                  }}
                  title={`Vùng #${idx + 1}${zone.name ? `: ${zone.name}` : ''} – kéo để di chuyển`}
                  className={`absolute rounded-full cursor-move ${
                    isSelected
                      ? 'z-20 border-[3px] border-[#C8102E] bg-[#C8102E]/20 ring-2 ring-white'
                      : 'z-10 border-2 border-[#0068B8] bg-[#0068B8]/15 hover:bg-[#0068B8]/25'
                  }`}
                >
                  <span
                    className={`pointer-events-none absolute left-1/2 top-1/2 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow ${
                      isSelected ? 'bg-[#C8102E]' : 'bg-[#0068B8]'
                    }`}
                  >
                    {idx + 1}
                  </span>

                  {/* Resize handle on circle border */}
                  <div
                    onPointerDown={(e) => handleResizePointerDown(e, idx)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    onClick={(e) => e.stopPropagation()}
                    title="Kéo viền để đổi kích thước vùng lỗi"
                    aria-label={`Đổi kích thước vùng lỗi ${idx + 1}`}
                    style={{ touchAction: 'none' }}
                    className={`absolute right-0 top-1/2 h-5 w-5 translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow cursor-ew-resize ${
                      isSelected ? 'bg-[#C8102E] scale-110' : 'bg-[#0068B8]'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-sm text-slate-500">
            Hãy tải ảnh lên ở mục phía trên trước khi đặt các vùng lỗi.
          </div>
        )}

        {zones.length === 0 && imageSrc && (
          <p className="mt-2 text-sm font-medium text-amber-700">
            Cần đặt ít nhất 1 vùng lỗi trên ảnh.
          </p>
        )}
        {zones.length >= MAX_HOTSPOT_ZONES && (
          <p className="mt-2 text-sm text-slate-500">
            Đã đạt tối đa {MAX_HOTSPOT_ZONES} vùng lỗi. Xóa bớt nếu muốn đặt vùng mới.
          </p>
        )}
      </div>

      {/* Zone details list */}
      {zones.length > 0 && (
        <div className="flex flex-col gap-3">
          <span className="text-base font-semibold text-slate-900">
            Danh sách vùng lỗi ({zones.length})
          </span>

          {zones.map((zone, idx) => {
            const isSelected = selectedZoneIndex === idx;
            return (
              <div
                key={zone.id || idx}
                onClick={() => setSelectedZoneIndex(idx)}
                className={`rounded-xl border p-3.5 transition-colors ${
                  isSelected
                    ? 'border-[#C8102E] bg-[#FDECEE]/30'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white ${
                        isSelected ? 'bg-[#C8102E]' : 'bg-[#0068B8]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-slate-800">
                      Vùng lỗi #{idx + 1}
                    </span>
                    <span className="text-xs tabular-nums text-slate-500">
                      ({zone.x}%, {zone.y}% · r={zone.radius}%)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeZone(idx);
                    }}
                    aria-label={`Xóa vùng lỗi ${idx + 1}`}
                    title="Xóa vùng lỗi"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:text-[#C8102E] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-2.5 flex flex-col gap-2.5">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Tên lỗi
                    </label>
                    <input
                      type="text"
                      value={zone.name}
                      onChange={(e) =>
                        updateZone(idx, { name: e.target.value })
                      }
                      placeholder="Ví dụ: Thiếu bảng giá khuyến mãi"
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Giải thích
                    </label>
                    <textarea
                      rows={2}
                      value={zone.explain}
                      onChange={(e) =>
                        updateZone(idx, { explain: e.target.value })
                      }
                      placeholder="Giải thích vì sao đây là lỗi và cách khắc phục đúng chuẩn tại Trung tâm MM..."
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm leading-relaxed"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Kích thước vòng tròn (bán kính)</span>
                      <span className="font-semibold tabular-nums">
                        {zone.radius}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={MIN_HOTSPOT_RADIUS}
                      max={MAX_HOTSPOT_RADIUS}
                      step={0.5}
                      value={zone.radius}
                      onChange={(e) =>
                        updateZone(idx, {
                          radius: clampHotspotRadius(Number(e.target.value)),
                        })
                      }
                      className="mt-1 w-full accent-[#C8102E]"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Max wrong taps, points, Bloom */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-base font-semibold text-slate-900">
            Chạm sai tối đa
          </label>
          <input
            type="number"
            min={MIN_HOTSPOT_WRONG_TAPS}
            max={MAX_HOTSPOT_WRONG_TAPS}
            step={1}
            value={maxWrongTaps}
            onChange={(e) => {
              const v = Math.round(Number(e.target.value));
              onUpdateCard({
                ...card,
                maxWrongTaps: Number.isFinite(v)
                  ? Math.max(
                      MIN_HOTSPOT_WRONG_TAPS,
                      Math.min(MAX_HOTSPOT_WRONG_TAPS, v),
                    )
                  : DEFAULT_HOTSPOT_MAX_WRONG_TAPS,
              });
            }}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base tabular-nums"
          />
        </div>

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
            <option value="">
              (Giá trị lạ: {card.bloom}) – chọn mức chuẩn
            </option>
          )}
          {BLOOM_LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>
        {bloomIsUnknown && (
          <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Mức Bloom &ldquo;{card.bloom}&rdquo; không nằm trong 6 mức chuẩn. Vui lòng chọn lại.
            </span>
          </div>
        )}
      </div>

      <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
        Cách tính điểm: <strong>Số lỗi tìm được ÷ Tổng số lỗi × Điểm thẻ</strong>. Hết lượt chạm sai hoặc bấm &ldquo;Tôi không tìm thêm được&rdquo; sẽ hiện tất cả lỗi và khóa thẻ.
      </p>
    </>
  );
}
