import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Film,
  HelpCircle,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  LessonCard,
  LessonContent,
  MediaAssetMeta,
} from '../../types/lesson';
import {
  DEFAULT_IMAGE_EDIT,
  compressImageToMax1280,
  formatDurationShort,
  formatFileSize,
  inspectMp4Video,
} from '../../utils/mediaProcessor';
import { StoredAssetRecord, saveProjectAsset } from '../../utils/editorStorage';
import { calculateTotalPackageBytes } from '../../utils/scormExporter';
import { ImageEditorPanel } from './ImageEditorPanel';

interface CardInspectorProps {
  projectId: string;
  lesson: LessonContent;
  card: LessonCard;
  cardIndex: number;
  assetMetas: Record<string, MediaAssetMeta>;
  assets: Record<string, StoredAssetRecord>;
  onUpdateCard: (updated: LessonCard) => void;
  onAssetStored: (record: StoredAssetRecord, meta: MediaAssetMeta) => void;
  onPreviewAssetUrl: (relPath: string, previewUrl: string) => void;
  onOpenVideoGuide: () => void;
}

const LIST_ICONS = [
  { value: 'check-circle', label: 'Dấu tích' },
  { value: 'tag', label: 'Thẻ giá' },
  { value: 'layers', label: 'Xếp lớp' },
  { value: 'sparkles', label: 'Nổi bật' },
  { value: 'star', label: 'Ngôi sao' },
  { value: 'shield', label: 'An toàn' },
  { value: 'clock', label: 'Thời gian' },
  { value: 'package', label: 'Hàng hóa' },
  { value: 'award', label: 'Chất lượng' },
  { value: 'alert-circle', label: 'Lưu ý' },
];

const BLOOM_LEVELS = [
  'NHỚ',
  'HIỂU',
  'ÁP DỤNG',
  'PHÂN TÍCH',
  'ĐÁNH GIÁ',
  'SÁNG TẠO',
];

export function CardInspector({
  projectId,
  lesson,
  card,
  assetMetas,
  assets,
  onUpdateCard,
  onAssetStored,
  onPreviewAssetUrl,
  onOpenVideoGuide,
}: CardInspectorProps) {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const posterInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const handleImageUpload = async (
    file: File,
    onPathReady: (relPath: string) => void,
  ) => {
    setUploadError(null);
    setIsProcessingMedia(true);
    try {
      const processed = await compressImageToMax1280(file);
      const relPath = `media/img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${processed.ext}`;
      const defaultEdit = { ...DEFAULT_IMAGE_EDIT };
      const meta: MediaAssetMeta = {
        relPath,
        name: file.name,
        mimeType: processed.mimeType,
        sizeBytes: processed.sizeBytes,
        width: processed.width,
        height: processed.height,
        originalMimeType: file.type,
        originalName: file.name,
        editParams: defaultEdit,
      };
      const record = await saveProjectAsset(projectId, {
        relPath,
        name: file.name,
        mimeType: processed.mimeType,
        sizeBytes: processed.sizeBytes,
        width: processed.width,
        height: processed.height,
        blob: processed.blob,
        dataUrl: processed.dataUrl,
        originalBlob: file,
        originalMimeType: file.type,
        originalName: file.name,
        editParams: defaultEdit,
      });
      onAssetStored(record, meta);
      onPathReady(relPath);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Không thể xử lý hình ảnh này.',
      );
    } finally {
      setIsProcessingMedia(false);
    }
  };

  const handleVideoUpload = async (file: File) => {
    if (card.type !== 'video') return;
    setUploadError(null);
    setIsProcessingMedia(true);
    try {
      const inspected = await inspectMp4Video(file);
      const relPath = `media/vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp4`;
      const meta: MediaAssetMeta = {
        relPath,
        name: file.name,
        mimeType: 'video/mp4',
        sizeBytes: inspected.sizeBytes,
        durationSeconds: inspected.durationSeconds,
      };
      const record = await saveProjectAsset(projectId, {
        relPath,
        name: file.name,
        mimeType: 'video/mp4',
        sizeBytes: inspected.sizeBytes,
        durationSeconds: inspected.durationSeconds,
        blob: inspected.blob,
      });
      onAssetStored(record, meta);
      onUpdateCard({ ...card, src: relPath });
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Không thể xử lý tệp video MP4.',
      );
    } finally {
      setIsProcessingMedia(false);
    }
  };

  const renderImageUploader = (
    label: string,
    currentPath: string | undefined,
    onPathChange: (relPath: string) => void,
    inputRef: React.RefObject<HTMLInputElement | null>,
  ) => {
    const meta = currentPath ? assetMetas[currentPath] : undefined;
    const isOver500KB = meta ? meta.sizeBytes > 500 * 1024 : false;

    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-base font-semibold text-slate-900">{label}</span>
          {meta && (
            <span className="text-base tabular-nums text-slate-600">
              {formatFileSize(meta.sizeBytes)}
              {meta.width ? ` · ${meta.width}px` : ''}
            </span>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) handleImageUpload(f, onPathChange);
          }}
        />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isProcessingMedia}
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <Upload className="h-5 w-5" aria-hidden="true" />
            <span>{currentPath ? 'Đổi ảnh từ máy' : 'Chọn ảnh từ máy'}</span>
          </button>

          {currentPath && (
            <button
              type="button"
              onClick={() => onPathChange('')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-base font-medium text-slate-600 hover:text-[#C8102E] cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Gỡ ảnh</span>
            </button>
          )}
        </div>

        <p className="mt-2 text-base text-slate-500">
          Tự động nén chiều rộng tối đa 1280px (WebP/JPG).
        </p>

        {isOver500KB && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-base text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              Ảnh sau nén vẫn lớn hơn 500 KB ({formatFileSize(meta!.sizeBytes)}). Nên chọn ảnh nhẹ hơn để tải nhanh trên điện thoại.
            </span>
          </div>
        )}

        {currentPath && (
          <ImageEditorPanel
            projectId={projectId}
            relPath={currentPath}
            asset={assets[currentPath]}
            meta={meta}
            onPreviewUrlChange={onPreviewAssetUrl}
            onAssetApplied={onAssetStored}
            onError={setUploadError}
          />
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {uploadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-base font-medium text-[#C8102E]"
        >
          {uploadError}
        </div>
      )}

      {card.type === 'title' && (
        <>
          <div>
            <label className="block text-base font-semibold text-slate-900">
              Tiêu đề mở đầu
            </label>
            <input
              type="text"
              value={card.title}
              onChange={(e) => onUpdateCard({ ...card, title: e.target.value })}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
            />
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Phụ đề
            </label>
            <textarea
              rows={2}
              value={card.subtitle ?? ''}
              onChange={(e) => onUpdateCard({ ...card, subtitle: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
            />
          </div>

          {renderImageUploader(
            'Ảnh nền thẻ mở đầu',
            card.image,
            (relPath) => onUpdateCard({ ...card, image: relPath }),
            imageInputRef,
          )}
        </>
      )}

      {card.type === 'text_image' && (
        <>
          <div>
            <label className="block text-base font-semibold text-slate-900">
              Tiêu đề thẻ
            </label>
            <input
              type="text"
              value={card.title}
              onChange={(e) => onUpdateCard({ ...card, title: e.target.value })}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-base font-semibold text-slate-900">
                Nội dung (khuyên ≤ 60 từ)
              </label>
              <span className="text-base tabular-nums text-slate-500">
                {card.body.trim() ? card.body.trim().split(/\s+/).length : 0} từ
              </span>
            </div>
            <textarea
              rows={4}
              value={card.body}
              onChange={(e) => onUpdateCard({ ...card, body: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
            />
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Vị trí ảnh
            </label>
            <select
              value={card.imagePosition ?? 'top'}
              onChange={(e) =>
                onUpdateCard({
                  ...card,
                  imagePosition: e.target.value as 'top' | 'bottom' | 'left' | 'right',
                })
              }
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
            >
              <option value="top">Ảnh ở trên</option>
              <option value="bottom">Ảnh ở dưới</option>
              <option value="left">Ảnh bên trái</option>
              <option value="right">Ảnh bên phải</option>
            </select>
          </div>

          {renderImageUploader(
            'Hình ảnh minh họa',
            card.image,
            (relPath) => onUpdateCard({ ...card, image: relPath }),
            imageInputRef,
          )}
        </>
      )}

      {card.type === 'list' && (
        <>
          <div>
            <label className="block text-base font-semibold text-slate-900">
              Tiêu đề danh sách
            </label>
            <input
              type="text"
              value={card.title}
              onChange={(e) => onUpdateCard({ ...card, title: e.target.value })}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
            />
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-slate-900">
                Các ý chính ({card.items.length}/6)
              </span>
              {card.items.length < 6 && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCard({
                      ...card,
                      items: [
                        ...card.items,
                        { icon: 'check-circle', text: 'Ý mới' },
                      ],
                    })
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-semibold text-[#0068B8] hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Thêm ý</span>
                </button>
              )}
            </div>

            {card.items.map((rawItem, idx) => {
              const item =
                typeof rawItem === 'string'
                  ? { icon: 'check-circle', text: rawItem }
                  : rawItem;

              return (
                <div
                  key={idx}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={item.icon || 'check-circle'}
                      onChange={(e) => {
                        const next = [...card.items];
                        next[idx] = { ...item, icon: e.target.value };
                        onUpdateCard({ ...card, items: next });
                      }}
                      className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                    >
                      {LIST_ICONS.map((ic) => (
                        <option key={ic.value} value={ic.value}>
                          {ic.label}
                        </option>
                      ))}
                    </select>
                    {card.items.length > 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = card.items.filter((_, i) => i !== idx);
                          onUpdateCard({ ...card, items: next });
                        }}
                        aria-label={`Xóa ý ${idx + 1}`}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                      >
                        <Trash2 className="h-5 w-5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={item.text}
                    onChange={(e) => {
                      const next = [...card.items];
                      next[idx] = { ...item, text: e.target.value };
                      onUpdateCard({ ...card, items: next });
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
                  />
                </div>
              );
            })}
          </div>
        </>
      )}

      {card.type === 'flip' && (
        <>
          <div>
            <label className="block text-base font-semibold text-slate-900">
              Tiêu đề nhóm thẻ lật
            </label>
            <input
              type="text"
              value={card.title}
              onChange={(e) => onUpdateCard({ ...card, title: e.target.value })}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
            />
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-slate-900">
                Các cặp thẻ ({card.items.length}/6)
              </span>
              {card.items.length < 6 && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCard({
                      ...card,
                      items: [
                        ...card.items,
                        { front: 'Thuật ngữ mới', back: 'Giải thích mặt sau' },
                      ],
                    })
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-semibold text-[#0068B8] hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Thêm cặp</span>
                </button>
              )}
            </div>

            {card.items.map((pair, idx) => (
              <div
                key={idx}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-semibold text-slate-700">
                    Cặp thẻ {idx + 1}
                  </span>
                  {card.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCard({
                          ...card,
                          items: card.items.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label={`Xóa cặp thẻ ${idx + 1}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                    >
                      <Trash2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="Mặt trước"
                  value={pair.front}
                  onChange={(e) => {
                    const next = [...card.items];
                    next[idx] = { ...pair, front: e.target.value };
                    onUpdateCard({ ...card, items: next });
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
                />
                <textarea
                  rows={2}
                  placeholder="Mặt sau"
                  value={pair.back}
                  onChange={(e) => {
                    const next = [...card.items];
                    next[idx] = { ...pair, back: e.target.value };
                    onUpdateCard({ ...card, items: next });
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
                />
              </div>
            ))}
          </div>
        </>
      )}

      {card.type === 'steps' && (
        <>
          <div>
            <label className="block text-base font-semibold text-slate-900">
              Tiêu đề quy trình
            </label>
            <input
              type="text"
              value={card.title}
              onChange={(e) => onUpdateCard({ ...card, title: e.target.value })}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
            />
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-slate-900">
                Các bước ({card.steps.length}/8)
              </span>
              {card.steps.length < 8 && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCard({
                      ...card,
                      steps: [
                        ...card.steps,
                        {
                          title: `Bước ${card.steps.length + 1}`,
                          description: 'Mô tả thao tác cần thực hiện.',
                        },
                      ],
                    })
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-semibold text-[#0068B8] hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Thêm bước</span>
                </button>
              )}
            </div>

            {card.steps.map((step, idx) => (
              <div
                key={idx}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-semibold text-slate-700">
                    Bước {idx + 1}
                  </span>
                  {card.steps.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCard({
                          ...card,
                          steps: card.steps.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label={`Xóa bước ${idx + 1}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                    >
                      <Trash2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="Tên bước"
                  value={step.title}
                  onChange={(e) => {
                    const next = [...card.steps];
                    next[idx] = { ...step, title: e.target.value };
                    onUpdateCard({ ...card, steps: next });
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
                />
                <textarea
                  rows={2}
                  placeholder="Mô tả chi tiết"
                  value={step.description}
                  onChange={(e) => {
                    const next = [...card.steps];
                    next[idx] = { ...step, description: e.target.value };
                    onUpdateCard({ ...card, steps: next });
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
                />
              </div>
            ))}
          </div>
        </>
      )}

      {card.type === 'video' && (
        <>
          <div>
            <label className="block text-base font-semibold text-slate-900">
              Tiêu đề video
            </label>
            <input
              type="text"
              value={card.title}
              onChange={(e) => onUpdateCard({ ...card, title: e.target.value })}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
            />
          </div>

          {/* Video MP4 only uploader (NO URL input per E-05b) */}
          {(() => {
            const videoMeta = card.src ? assetMetas[card.src] : undefined;
            const totalBytes = calculateTotalPackageBytes(
              lesson.cards,
              assetMetas,
            );
            const maxMB = lesson.settings?.maxPackageMB ?? 50;
            const overTotalLimit = totalBytes > maxMB * 1024 * 1024;
            const clipOver30MB = videoMeta
              ? videoMeta.sizeBytes > 30 * 1024 * 1024
              : false;

            return (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-semibold text-slate-900">
                    Tệp video MP4 (H.264 + AAC)
                  </span>
                  <button
                    type="button"
                    onClick={onOpenVideoGuide}
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-semibold text-[#0068B8] hover:underline cursor-pointer"
                  >
                    <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Hướng dẫn nén video</span>
                  </button>
                </div>

                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/mp4,.mp4"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) handleVideoUpload(f);
                  }}
                />

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isProcessingMedia}
                    onClick={() => videoInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#C8102E] px-4 py-2 text-base font-semibold text-white cursor-pointer"
                  >
                    <Film className="h-5 w-5" aria-hidden="true" />
                    <span>{card.src ? 'Đổi file MP4 từ máy' : 'Tải file MP4 từ máy'}</span>
                  </button>

                  {card.src && (
                    <button
                      type="button"
                      onClick={() => onUpdateCard({ ...card, src: '' })}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-medium text-slate-700 hover:text-[#C8102E] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Gỡ video</span>
                    </button>
                  )}
                </div>

                {videoMeta && (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-base">
                    <p className="truncate font-semibold text-slate-900">
                      {videoMeta.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-slate-700 tabular-nums">
                      <span>Thời lượng: {formatDurationShort(videoMeta.durationSeconds)}</span>
                      <span>·</span>
                      <span>Dung lượng clip: {formatFileSize(videoMeta.sizeBytes)}</span>
                    </div>
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3 text-base">
                  <span className="font-medium text-slate-700">Tổng dung lượng gói:</span>
                  <span
                    className={`font-bold tabular-nums ${
                      overTotalLimit ? 'text-[#C8102E]' : 'text-[#53833A]'
                    }`}
                  >
                    {formatFileSize(totalBytes)} / {maxMB} MB
                  </span>
                </div>

                {clipOver30MB && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-base text-amber-900">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>
                      Video này lớn hơn 30 MB ({formatFileSize(videoMeta!.sizeBytes)}). Nên nén xuống dưới 30 MB để học viên xem mượt trên mạng di động.
                    </span>
                  </div>
                )}

                {overTotalLimit && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-base text-[#C8102E]">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>
                      Tổng dung lượng gói vượt giới hạn {maxMB} MB. Hệ thống sẽ chặn xuất SCORM 1.2 cho tới khi giảm dung lượng.
                    </span>
                  </div>
                )}
              </div>
            );
          })()}

          {renderImageUploader(
            'Ảnh bìa video (Poster)',
            card.poster,
            (relPath) => onUpdateCard({ ...card, poster: relPath }),
            posterInputRef,
          )}

          <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 cursor-pointer">
            <span className="text-base font-medium text-slate-800">
              Bắt buộc xem hết video trước khi đi tiếp
            </span>
            <input
              type="checkbox"
              checked={card.mustWatch ?? Boolean(lesson.settings?.mustWatchVideo)}
              onChange={(e) =>
                onUpdateCard({ ...card, mustWatch: e.target.checked })
              }
              className="h-5 w-5 accent-[#C8102E] cursor-pointer"
            />
          </label>
        </>
      )}

      {card.type === 'mcq' && (
        <>
          <div>
            <label className="block text-base font-semibold text-slate-900">
              Câu hỏi (1 đáp án đúng)
            </label>
            <textarea
              rows={3}
              value={card.question}
              onChange={(e) => onUpdateCard({ ...card, question: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-base font-semibold text-slate-900">
                Mức độ Bloom
              </label>
              <select
                value={card.bloom || 'HIỂU'}
                onChange={(e) => onUpdateCard({ ...card, bloom: e.target.value })}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
              >
                {BLOOM_LEVELS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-base font-semibold text-slate-900">
                Điểm
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={card.points ?? 1}
                onChange={(e) =>
                  onUpdateCard({
                    ...card,
                    points: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-slate-900">
                Các đáp án ({card.options.length}/4)
              </span>
              {card.options.length < 4 && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCard({
                      ...card,
                      options: [...card.options, `Đáp án ${card.options.length + 1}`],
                    })
                  }
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base font-semibold text-[#0068B8] cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Thêm</span>
                </button>
              )}
            </div>

            {card.options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="mcq-correct-answer"
                  checked={card.answer === idx}
                  onChange={() => onUpdateCard({ ...card, answer: idx })}
                  aria-label={`Chọn đáp án ${idx + 1} là đúng`}
                  className="h-5 w-5 shrink-0 accent-[#53833A] cursor-pointer"
                />
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => {
                    const next = [...card.options];
                    next[idx] = e.target.value;
                    onUpdateCard({ ...card, options: next });
                  }}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
                {card.options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextOpts = card.options.filter((_, i) => i !== idx);
                      let nextAns = card.answer;
                      if (idx === card.answer) nextAns = 0;
                      else if (idx < card.answer) nextAns = card.answer - 1;
                      onUpdateCard({
                        ...card,
                        options: nextOpts,
                        answer: nextAns,
                      });
                    }}
                    aria-label={`Xóa đáp án ${idx + 1}`}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                  >
                    <Trash2 className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Giải thích sau khi trả lời
            </label>
            <textarea
              rows={3}
              value={card.explain ?? ''}
              onChange={(e) => onUpdateCard({ ...card, explain: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
            />
          </div>

          <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 cursor-pointer">
            <span className="text-base font-medium text-slate-800">
              Tắt xáo trộn riêng câu này (đáp án số/thứ tự)
            </span>
            <input
              type="checkbox"
              checked={card.shuffle === false}
              onChange={(e) =>
                onUpdateCard({
                  ...card,
                  shuffle: e.target.checked ? false : undefined,
                })
              }
              className="h-5 w-5 accent-[#C8102E] cursor-pointer"
            />
          </label>
        </>
      )}

      {card.type === 'mcq_multi' && (
        <>
          <div>
            <label className="block text-base font-semibold text-slate-900">
              Dạng câu hỏi
            </label>
            <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateCard({
                    ...card,
                    variant: 'multi',
                    options:
                      card.variant === 'true_false'
                        ? ['Lựa chọn 1', 'Lựa chọn 2', 'Lựa chọn 3']
                        : card.options,
                    answers:
                      card.variant === 'true_false' ? [0] : card.answers,
                  })
                }
                className={`min-h-[44px] rounded-lg px-3 py-2 text-base font-semibold cursor-pointer ${
                  card.variant !== 'true_false'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Nhiều đáp án
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateCard({
                    ...card,
                    variant: 'true_false',
                    options: ['Đúng', 'Sai'],
                    answers: [0],
                  })
                }
                className={`min-h-[44px] rounded-lg px-3 py-2 text-base font-semibold cursor-pointer ${
                  card.variant === 'true_false'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Đúng / Sai
              </button>
            </div>
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Câu hỏi
            </label>
            <textarea
              rows={3}
              value={card.question}
              onChange={(e) => onUpdateCard({ ...card, question: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-base font-semibold text-slate-900">
                Mức độ Bloom
              </label>
              <select
                value={card.bloom || 'HIỂU'}
                onChange={(e) => onUpdateCard({ ...card, bloom: e.target.value })}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
              >
                {BLOOM_LEVELS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-base font-semibold text-slate-900">
                Điểm
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={card.points ?? 1}
                onChange={(e) =>
                  onUpdateCard({
                    ...card,
                    points: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-slate-900">
                {card.variant === 'true_false'
                  ? 'Chọn đáp án đúng (Đúng / Sai)'
                  : `Các đáp án (${card.options.length}/6)`}
              </span>
              {card.variant !== 'true_false' && card.options.length < 6 && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCard({
                      ...card,
                      options: [...card.options, `Đáp án ${card.options.length + 1}`],
                    })
                  }
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base font-semibold text-[#0068B8] cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Thêm</span>
                </button>
              )}
            </div>

            {card.options.map((opt, idx) => {
              const isChecked = card.answers.includes(idx);
              return (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type={card.variant === 'true_false' ? 'radio' : 'checkbox'}
                    name="mcq-multi-correct"
                    checked={isChecked}
                    onChange={() => {
                      if (card.variant === 'true_false') {
                        onUpdateCard({ ...card, answers: [idx] });
                      } else {
                        const nextAns = isChecked
                          ? card.answers.filter((a) => a !== idx)
                          : [...card.answers, idx].sort((a, b) => a - b);
                        onUpdateCard({ ...card, answers: nextAns });
                      }
                    }}
                    aria-label={`Đáp án ${idx + 1} đúng`}
                    className="h-5 w-5 shrink-0 accent-[#53833A] cursor-pointer"
                  />
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...card.options];
                      next[idx] = e.target.value;
                      onUpdateCard({ ...card, options: next });
                    }}
                    className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                  {card.variant !== 'true_false' && card.options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextOpts = card.options.filter((_, i) => i !== idx);
                        const nextAns = card.answers
                          .filter((a) => a !== idx)
                          .map((a) => (a > idx ? a - 1 : a));
                        onUpdateCard({
                          ...card,
                          options: nextOpts,
                          answers: nextAns.length > 0 ? nextAns : [0],
                        });
                      }}
                      aria-label={`Xóa đáp án ${idx + 1}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                    >
                      <Trash2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Giải thích sau khi trả lời
            </label>
            <textarea
              rows={3}
              value={card.explain ?? ''}
              onChange={(e) => onUpdateCard({ ...card, explain: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
            />
          </div>

          {card.variant !== 'true_false' && (
            <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 cursor-pointer">
              <span className="text-base font-medium text-slate-800">
                Tắt xáo trộn riêng câu này
              </span>
              <input
                type="checkbox"
                checked={card.shuffle === false}
                onChange={(e) =>
                  onUpdateCard({
                    ...card,
                    shuffle: e.target.checked ? false : undefined,
                  })
                }
                className="h-5 w-5 accent-[#C8102E] cursor-pointer"
              />
            </label>
          )}
        </>
      )}

      {card.type === 'summary' && (
        <>
          <div>
            <label className="block text-base font-semibold text-slate-900">
              Lời kết khi ĐẠT
            </label>
            <textarea
              rows={3}
              value={card.passText ?? ''}
              onChange={(e) =>
                onUpdateCard({ ...card, passText: e.target.value })
              }
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
            />
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Lời kết khi CHƯA ĐẠT
            </label>
            <textarea
              rows={3}
              value={card.failText ?? ''}
              onChange={(e) =>
                onUpdateCard({ ...card, failText: e.target.value })
              }
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-base text-slate-600">
            Thẻ Tổng kết luôn giữ nút Xem lại câu sai và Thoát bài theo quy chuẩn LMS (không có nút Làm lại trong bài).
          </div>
        </>
      )}

      {!card.hidden && card.type !== 'title' && card.type !== 'text_image' && card.type !== 'video' && (
        <div className="hidden">
          <ImageIcon className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}
