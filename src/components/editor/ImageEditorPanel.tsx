import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  Undo2,
} from 'lucide-react';
import {
  ImageCropAspect,
  ImageCropRect,
  ImageEditParams,
  MediaAssetMeta,
} from '../../types/lesson';
import { StoredAssetRecord, saveProjectAsset } from '../../utils/editorStorage';
import {
  DEFAULT_IMAGE_EDIT,
  renderEditedImageToWebP,
  renderImagePreviewBlob,
} from '../../utils/mediaProcessor';

interface ImageEditorPanelProps {
  projectId: string;
  relPath: string;
  asset?: StoredAssetRecord;
  meta?: MediaAssetMeta;
  onPreviewUrlChange: (relPath: string, previewUrl: string) => void;
  onAssetApplied: (record: StoredAssetRecord, meta: MediaAssetMeta) => void;
  onError: (message: string) => void;
}

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

const ASPECT_OPTIONS: Array<{ value: ImageCropAspect; label: string }> = [
  { value: 'free', label: 'Tự do' },
  { value: '16:9', label: '16:9' },
  { value: '4:3', label: '4:3' },
  { value: '1:1', label: '1:1' },
];

function getAspectRatioNumber(aspect?: ImageCropAspect): number | null {
  switch (aspect) {
    case '16:9':
      return 16 / 9;
    case '4:3':
      return 4 / 3;
    case '1:1':
      return 1;
    default:
      return null;
  }
}

function fitCropRectToAspect(
  rect: ImageCropRect,
  aspect: ImageCropAspect,
  stageW: number,
  stageH: number,
): ImageCropRect {
  const ratio = getAspectRatioNumber(aspect);
  if (!ratio || stageW <= 0 || stageH <= 0) return rect;

  const pxCx = (rect.x + rect.width / 2) * stageW;
  const pxCy = (rect.y + rect.height / 2) * stageH;
  let pxW = rect.width * stageW;
  let pxH = pxW / ratio;

  if (pxH > stageH) {
    pxH = stageH * 0.9;
    pxW = pxH * ratio;
  }
  if (pxW > stageW) {
    pxW = stageW * 0.9;
    pxH = pxW / ratio;
  }

  const normW = Math.max(0.1, Math.min(1, pxW / stageW));
  const normH = Math.max(0.1, Math.min(1, pxH / stageH));
  const normX = Math.max(0, Math.min(1 - normW, pxCx / stageW - normW / 2));
  const normY = Math.max(0, Math.min(1 - normH, pxCy / stageH - normH / 2));

  return { x: normX, y: normY, width: normW, height: normH };
}

function normalizeEditSnapshot(edit?: ImageEditParams): ImageEditParams {
  if (!edit) return { ...DEFAULT_IMAGE_EDIT };
  return {
    rotation: edit.rotation ?? 0,
    flipH: Boolean(edit.flipH),
    flipV: Boolean(edit.flipV),
    crop: edit.crop ? { ...edit.crop } : undefined,
    aspect: edit.aspect ?? 'free',
  };
}

export function ImageEditorPanel({
  projectId,
  relPath,
  asset,
  meta,
  onPreviewUrlChange,
  onAssetApplied,
  onError,
}: ImageEditorPanelProps) {
  const initialSavedEdit = useMemo(
    () => normalizeEditSnapshot(asset?.editParams ?? meta?.editParams),
    [asset?.editParams, meta?.editParams],
  );

  const [edit, setEdit] = useState<ImageEditParams>(initialSavedEdit);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(initialSavedEdit),
  );
  const [isCropping, setIsCropping] = useState(false);
  const [cropStageUrl, setCropStageUrl] = useState<string | null>(null);
  const [cropStageSize, setCropStageSize] = useState<{
    width: number;
    height: number;
  }>({ width: 1, height: 1 });
  const [isApplying, setIsApplying] = useState(false);

  const previewUrlRef = useRef<string | null>(null);
  const cropStageUrlRef = useRef<string | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const latestEditRef = useRef<ImageEditParams>(edit);
  latestEditRef.current = edit;
  const dragStateRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startRect: ImageCropRect;
  } | null>(null);

  const sourceBlob = asset?.originalBlob ?? asset?.blob ?? null;

  useEffect(() => {
    const synced = normalizeEditSnapshot(asset?.editParams ?? meta?.editParams);
    setEdit(synced);
    setSavedSnapshot(JSON.stringify(synced));
    setIsCropping(false);
  }, [relPath, asset?.editParams, meta?.editParams]);

  useEffect(() => {
    return () => {
      if (cropStageUrlRef.current) {
        URL.revokeObjectURL(cropStageUrlRef.current);
        cropStageUrlRef.current = null;
      }
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const refreshPhonePreview = useCallback(
    async (nextEdit: ImageEditParams) => {
      if (!sourceBlob) return;
      try {
        const { blob } = await renderImagePreviewBlob(sourceBlob, nextEdit, true);
        const nextUrl = URL.createObjectURL(blob);
        if (previewUrlRef.current) {
          URL.revokeObjectURL(previewUrlRef.current);
        }
        previewUrlRef.current = nextUrl;
        onPreviewUrlChange(relPath, nextUrl);
      } catch {
        // Ignore transient preview errors
      }
    },
    [onPreviewUrlChange, relPath, sourceBlob],
  );

  // Keep crop stage image synced with rotation & flips (without crop) while cropping
  useEffect(() => {
    if (!isCropping || !sourceBlob) return;
    let active = true;
    renderImagePreviewBlob(sourceBlob, edit, false)
      .then(({ blob, width, height }) => {
        if (!active) return;
        const nextUrl = URL.createObjectURL(blob);
        if (cropStageUrlRef.current) {
          URL.revokeObjectURL(cropStageUrlRef.current);
        }
        cropStageUrlRef.current = nextUrl;
        setCropStageUrl(nextUrl);
        setCropStageSize({ width, height });
      })
      .catch(() => {
        // Safe fallback
      });
    return () => {
      active = false;
    };
  }, [edit.flipH, edit.flipV, edit.rotation, isCropping, sourceBlob]);

  if (!sourceBlob) {
    return null;
  }

  const hasUnappliedChanges = JSON.stringify(edit) !== savedSnapshot;
  const activeCropRect: ImageCropRect = edit.crop ?? {
    x: 0.1,
    y: 0.1,
    width: 0.8,
    height: 0.8,
  };

  const updateEditAndPreview = (updater: (prev: ImageEditParams) => ImageEditParams) => {
    setEdit((prev) => {
      const next = updater(prev);
      void refreshPhonePreview(next);
      return next;
    });
  };

  const handleRotateLeft = () => {
    updateEditAndPreview((prev) => {
      const delta = prev.flipH !== prev.flipV ? 90 : 270;
      const nextRot = ((prev.rotation + delta) % 360) as 0 | 90 | 180 | 270;
      const nextCrop = prev.crop
        ? {
            x: prev.crop.y,
            y: 1 - (prev.crop.x + prev.crop.width),
            width: prev.crop.height,
            height: prev.crop.width,
          }
        : undefined;
      return { ...prev, rotation: nextRot, crop: nextCrop };
    });
  };

  const handleRotateRight = () => {
    updateEditAndPreview((prev) => {
      const delta = prev.flipH !== prev.flipV ? 270 : 90;
      const nextRot = ((prev.rotation + delta) % 360) as 0 | 90 | 180 | 270;
      const nextCrop = prev.crop
        ? {
            x: 1 - (prev.crop.y + prev.crop.height),
            y: prev.crop.x,
            width: prev.crop.height,
            height: prev.crop.width,
          }
        : undefined;
      return { ...prev, rotation: nextRot, crop: nextCrop };
    });
  };

  const handleFlipH = () => {
    updateEditAndPreview((prev) => ({
      ...prev,
      flipH: !prev.flipH,
      crop: prev.crop
        ? { ...prev.crop, x: 1 - (prev.crop.x + prev.crop.width) }
        : undefined,
    }));
  };

  const handleFlipV = () => {
    updateEditAndPreview((prev) => ({
      ...prev,
      flipV: !prev.flipV,
      crop: prev.crop
        ? { ...prev.crop, y: 1 - (prev.crop.y + prev.crop.height) }
        : undefined,
    }));
  };

  const handleToggleCrop = () => {
    if (!isCropping) {
      setIsCropping(true);
      if (!edit.crop) {
        const initRect: ImageCropRect = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
        updateEditAndPreview((prev) => ({
          ...prev,
          crop: initRect,
        }));
      }
    } else {
      setIsCropping(false);
    }
  };

  const handleAspectChange = (aspect: ImageCropAspect) => {
    updateEditAndPreview((prev) => {
      const base = prev.crop ?? { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
      const fitted = fitCropRectToAspect(
        base,
        aspect,
        cropStageSize.width,
        cropStageSize.height,
      );
      return {
        ...prev,
        aspect,
        crop: fitted,
      };
    });
  };

  const handleResetOriginal = () => {
    const resetEdit: ImageEditParams = { ...DEFAULT_IMAGE_EDIT };
    setIsCropping(false);
    setEdit(resetEdit);
    void refreshPhonePreview(resetEdit);
  };

  const handleApply = async () => {
    setIsApplying(true);
    try {
      const processed = await renderEditedImageToWebP(sourceBlob, edit);
      const originalMimeType =
        asset?.originalMimeType || meta?.originalMimeType || sourceBlob.type;
      const originalName = asset?.originalName || meta?.originalName || asset?.name || relPath;
      const nextEdit = normalizeEditSnapshot(edit);

      const nextMeta: MediaAssetMeta = {
        relPath,
        name: asset?.name || meta?.name || relPath,
        mimeType: processed.mimeType,
        sizeBytes: processed.sizeBytes,
        width: processed.width,
        height: processed.height,
        originalMimeType,
        originalName,
        editParams: nextEdit,
      };

      const savedRecord = await saveProjectAsset(projectId, {
        relPath,
        name: nextMeta.name,
        mimeType: processed.mimeType,
        sizeBytes: processed.sizeBytes,
        width: processed.width,
        height: processed.height,
        blob: processed.blob,
        dataUrl: processed.dataUrl,
        originalBlob: sourceBlob,
        originalMimeType,
        originalName,
        editParams: nextEdit,
      });

      setSavedSnapshot(JSON.stringify(nextEdit));
      setIsCropping(false);
      onAssetApplied(savedRecord, nextMeta);
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'Không thể áp dụng chỉnh sửa ảnh.',
      );
    } finally {
      setIsApplying(false);
    }
  };

  const startDrag = (handle: DragHandle, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startRect: { ...activeCropRect },
    };
  };

  const moveDrag = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    const stageEl = stageBoxRef.current;
    if (!drag || !stageEl) return;

    const bounds = stageEl.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const dx = (e.clientX - drag.startX) / bounds.width;
    const dy = (e.clientY - drag.startY) / bounds.height;
    const r = drag.startRect;
    const minSize = 0.12;
    const ratio = getAspectRatioNumber(edit.aspect);

    let nextRect: ImageCropRect = { ...r };

    if (drag.handle === 'move') {
      nextRect.x = Math.max(0, Math.min(1 - r.width, r.x + dx));
      nextRect.y = Math.max(0, Math.min(1 - r.height, r.y + dy));
    } else {
      let left = r.x;
      let top = r.y;
      let right = r.x + r.width;
      let bottom = r.y + r.height;

      if (drag.handle === 'nw' || drag.handle === 'sw') {
        left = Math.max(0, Math.min(right - minSize, r.x + dx));
      }
      if (drag.handle === 'ne' || drag.handle === 'se') {
        right = Math.min(1, Math.max(left + minSize, r.x + r.width + dx));
      }
      if (drag.handle === 'nw' || drag.handle === 'ne') {
        top = Math.max(0, Math.min(bottom - minSize, r.y + dy));
      }
      if (drag.handle === 'sw' || drag.handle === 'se') {
        bottom = Math.min(1, Math.max(top + minSize, r.y + r.height + dy));
      }

      if (ratio) {
        const imgAspect = bounds.width / bounds.height;
        const normRatio = ratio / imgAspect;
        let w = right - left;
        let h = w / normRatio;

        if (drag.handle === 'nw' || drag.handle === 'ne') {
          if (bottom - h < 0) {
            h = bottom;
            w = h * normRatio;
          }
          top = bottom - h;
        } else {
          if (top + h > 1) {
            h = 1 - top;
            w = h * normRatio;
          }
          bottom = top + h;
        }

        if (drag.handle === 'nw' || drag.handle === 'sw') {
          if (right - w < 0) {
            w = right;
            h = w / normRatio;
            if (drag.handle === 'nw') top = bottom - h;
            else bottom = top + h;
          }
          left = right - w;
        } else {
          if (left + w > 1) {
            w = 1 - left;
            h = w / normRatio;
            if (drag.handle === 'ne') top = bottom - h;
            else bottom = top + h;
          }
          right = left + w;
        }
      }

      nextRect = {
        x: Math.max(0, left),
        y: Math.max(0, top),
        width: Math.max(minSize, right - left),
        height: Math.max(minSize, bottom - top),
      };
    }

    const nextEdit = { ...latestEditRef.current, crop: nextRect };
    latestEditRef.current = nextEdit;
    setEdit(nextEdit);
  };

  const endDrag = () => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    void refreshPhonePreview(latestEditRef.current);
  };

  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
      <p className="mb-2 text-base font-semibold text-slate-800">
        Chỉnh sửa ảnh
      </p>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={handleRotateLeft}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-base font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Xoay trái 90°</span>
        </button>

        <button
          type="button"
          onClick={handleRotateRight}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-base font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
        >
          <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Xoay phải 90°</span>
        </button>

        <button
          type="button"
          onClick={handleFlipH}
          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-base font-medium cursor-pointer ${
            edit.flipH
              ? 'border-[#0068B8] bg-blue-50 text-[#0068B8]'
              : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
          }`}
        >
          <FlipHorizontal2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Lật ngang</span>
        </button>

        <button
          type="button"
          onClick={handleFlipV}
          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-base font-medium cursor-pointer ${
            edit.flipV
              ? 'border-[#0068B8] bg-blue-50 text-[#0068B8]'
              : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
          }`}
        >
          <FlipVertical2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Lật dọc</span>
        </button>

        <button
          type="button"
          onClick={handleToggleCrop}
          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-base font-medium cursor-pointer ${
            isCropping || edit.crop
              ? 'border-[#0068B8] bg-blue-50 text-[#0068B8]'
              : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
          }`}
        >
          <Crop className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Cắt ảnh</span>
        </button>

        <button
          type="button"
          onClick={handleResetOriginal}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-base font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
        >
          <Undo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Khôi phục ảnh gốc</span>
        </button>
      </div>

      {/* Interactive Crop Box */}
      {isCropping && (
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {ASPECT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleAspectChange(opt.value)}
                className={`min-h-[38px] rounded-lg border px-2.5 py-1 text-base font-medium cursor-pointer ${
                  (edit.aspect ?? 'free') === opt.value
                    ? 'border-[#0068B8] bg-[#0068B8] text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {cropStageUrl && (
            <div className="flex justify-center rounded-lg bg-slate-900 p-2">
              <div
                ref={stageBoxRef}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className="relative inline-block max-w-full select-none touch-none overflow-hidden"
              >
                <img
                  src={cropStageUrl}
                  alt="Khung cắt ảnh"
                  draggable={false}
                  className="block max-h-60 w-auto select-none pointer-events-none"
                />

                {/* Dimmed backdrop + draggable selection frame */}
                <div
                  onPointerDown={(e) => startDrag('move', e)}
                  style={{
                    left: `${activeCropRect.x * 100}%`,
                    top: `${activeCropRect.y * 100}%`,
                    width: `${activeCropRect.width * 100}%`,
                    height: `${activeCropRect.height * 100}%`,
                    boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.55)',
                  }}
                  className="absolute cursor-move border-2 border-white"
                >
                  {/* 4 corner handles */}
                  <button
                    type="button"
                    aria-label="Kéo góc trên trái"
                    onPointerDown={(e) => startDrag('nw', e)}
                    className="absolute -left-2 -top-2 h-5 w-5 rounded-full border-2 border-[#0068B8] bg-white cursor-nwse-resize"
                  />
                  <button
                    type="button"
                    aria-label="Kéo góc trên phải"
                    onPointerDown={(e) => startDrag('ne', e)}
                    className="absolute -right-2 -top-2 h-5 w-5 rounded-full border-2 border-[#0068B8] bg-white cursor-nesw-resize"
                  />
                  <button
                    type="button"
                    aria-label="Kéo góc dưới trái"
                    onPointerDown={(e) => startDrag('sw', e)}
                    className="absolute -left-2 -bottom-2 h-5 w-5 rounded-full border-2 border-[#0068B8] bg-white cursor-nesw-resize"
                  />
                  <button
                    type="button"
                    aria-label="Kéo góc dưới phải"
                    onPointerDown={(e) => startDrag('se', e)}
                    className="absolute -right-2 -bottom-2 h-5 w-5 rounded-full border-2 border-[#0068B8] bg-white cursor-nwse-resize"
                  />
                </div>
              </div>
            </div>
          )}

          <p className="mt-2 text-center text-base text-slate-600">
            Kéo khung hoặc 4 góc để chọn vùng cắt
          </p>
        </div>
      )}

      {/* Apply button: bakes WebP <= 1280px from originalBlob */}
      <div className="mt-3 flex flex-col gap-2">
        {hasUnappliedChanges && (
          <p className="text-base font-medium text-amber-800">
            Đã xem trước trên khung điện thoại — bấm Áp dụng để lưu bản WebP xuất gói.
          </p>
        )}
        <button
          type="button"
          disabled={isApplying}
          onClick={handleApply}
          className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-base font-semibold transition-colors cursor-pointer ${
            hasUnappliedChanges
              ? 'bg-[#C8102E] text-white hover:opacity-95'
              : 'border border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
          }`}
        >
          <Check className="h-5 w-5" aria-hidden="true" />
          <span>{isApplying ? 'Đang tạo ảnh WebP...' : 'Áp dụng'}</span>
        </button>
      </div>
    </div>
  );
}
