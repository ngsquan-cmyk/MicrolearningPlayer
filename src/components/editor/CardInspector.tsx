import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Film,
  HelpCircle,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  FontSizePreset,
  LessonCard,
  LessonContent,
  MediaAssetMeta,
  ScenarioChoiceLevel,
} from '../../types/lesson';
import {
  DEFAULT_IMAGE_EDIT,
  VideoOrientationMeta,
  compressImageToMax1280,
  formatDurationShort,
  formatFileSize,
  formatVideoOrientationLabel,
  inspectMp4Video,
} from '../../utils/mediaProcessor';
import { StoredAssetRecord, saveProjectAsset } from '../../utils/editorStorage';
import { calculateTotalPackageBytes } from '../../utils/scormExporter';
import { FONT_SIZE_OPTIONS } from '../../utils/fontSize';
import { LONG_QUESTION_HINT, isLongQuestion } from '../../utils/typography';
import { BLOOM_LEVELS, isValidBloomLevel } from '../../utils/bloom';
import {
  MAX_SCENARIO_CHOICES,
  MAX_SCENARIO_STEPS,
  MIN_SCENARIO_CHOICES,
  analyzeScenarioGraph,
  isSampleAnswerTooSimilarToCorrect,
  isStepSpeakAloudEnabled,
  normalizeScenarioChoiceLevel,
  removeScenarioStep,
  swapScenarioSteps,
} from '../../utils/scenarioUtils';
import { ImageEditorPanel } from './ImageEditorPanel';
import { RichTextarea } from './RichTextarea';
import { OrderingInspector } from './OrderingInspector';
import { HotspotInspector } from './HotspotInspector';
import { CategorizeInspector } from './CategorizeInspector';
import { NumericInspector } from './NumericInspector';
import { RoleplayInspector } from './RoleplayInspector';

interface CardInspectorProps {
  projectId: string;
  lesson: LessonContent;
  card: LessonCard;
  cardIndex: number;
  assetMetas: Record<string, MediaAssetMeta>;
  assets: Record<string, StoredAssetRecord>;
  assetUrls?: Record<string, string>;
  onUpdateCard: (updated: LessonCard) => void;
  onAssetStored: (record: StoredAssetRecord, meta: MediaAssetMeta) => void;
  onPreviewAssetUrl: (relPath: string, previewUrl: string) => void;
  onOpenVideoGuide: () => void;
  detectedVideoMeta?: VideoOrientationMeta | null;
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

export function CardInspector({
  projectId,
  lesson,
  card,
  assetMetas,
  assets,
  assetUrls,
  onUpdateCard,
  onAssetStored,
  onPreviewAssetUrl,
  onOpenVideoGuide,
  detectedVideoMeta,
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
        width: inspected.width > 0 ? inspected.width : undefined,
        height: inspected.height > 0 ? inspected.height : undefined,
      };
      const record = await saveProjectAsset(projectId, {
        relPath,
        name: file.name,
        mimeType: 'video/mp4',
        sizeBytes: inspected.sizeBytes,
        durationSeconds: inspected.durationSeconds,
        width: inspected.width > 0 ? inspected.width : undefined,
        height: inspected.height > 0 ? inspected.height : undefined,
        blob: inspected.blob,
      });
      onAssetStored(record, meta);
      onUpdateCard({
        ...card,
        src: relPath,
        videoWidth: inspected.width > 0 ? inspected.width : undefined,
        videoHeight: inspected.height > 0 ? inspected.height : undefined,
        orientation: inspected.orientation,
        aspectRatio: inspected.aspectRatio,
      });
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

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Cỡ chữ
        </label>
        <select
          value={card.fontSize ?? 'inherit'}
          onChange={(e) => {
            const val = e.target.value;
            onUpdateCard({
              ...card,
              fontSize: val === 'inherit' ? undefined : (val as FontSizePreset),
            });
          }}
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 focus:border-[#0068B8] focus:outline-none"
        >
          <option value="inherit">
            Theo bài (
            {FONT_SIZE_OPTIONS.find(
              (o) => o.value === (lesson.settings?.defaultFontSize ?? 'md'),
            )?.label ?? 'Vừa'}
            )
          </option>
          {FONT_SIZE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label} ({opt.px}px)
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Tiêu đề ngắn hiển thị ở mục lục (không bắt buộc)
        </label>
        <input
          type="text"
          value={card.outlineTitle ?? ''}
          placeholder="Để trống sẽ tự lấy tiêu đề hoặc 40 ký tự đầu câu hỏi"
          onChange={(e) => {
            const val = e.target.value;
            onUpdateCard({
              ...card,
              outlineTitle: val ? val : undefined,
            });
          }}
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 focus:border-[#0068B8] focus:outline-none"
        />
      </div>

      {card.type === 'title' && (
        <>
          <div>
            <label className="block text-base font-semibold text-slate-900">
              Tiêu đề mở đầu
            </label>
            <RichTextarea
              minRows={1}
              maxRows={3}
              showToolbar={false}
              value={card.title}
              onChange={(next) => onUpdateCard({ ...card, title: next })}
              ariaLabel="Tiêu đề mở đầu"
              className="mt-1.5"
            />
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Phụ đề
            </label>
            <RichTextarea
              minRows={2}
              value={card.subtitle ?? ''}
              onChange={(next) => onUpdateCard({ ...card, subtitle: next })}
              className="mt-1.5"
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
            <RichTextarea
              minRows={1}
              maxRows={3}
              showToolbar={false}
              value={card.title}
              onChange={(next) => onUpdateCard({ ...card, title: next })}
              ariaLabel="Tiêu đề thẻ"
              className="mt-1.5"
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
            <RichTextarea
              minRows={4}
              value={card.body}
              onChange={(next) => onUpdateCard({ ...card, body: next })}
              className="mt-1.5"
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
              Nhãn nhỏ (không bắt buộc)
            </label>
            <input
              type="text"
              value={card.label ?? ''}
              placeholder="Ví dụ: Điểm chính, Lưu ý..."
              onChange={(e) => {
                const val = e.target.value;
                onUpdateCard({ ...card, label: val ? val : undefined });
              }}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
            />
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Tiêu đề danh sách
            </label>
            <RichTextarea
              minRows={1}
              maxRows={3}
              showToolbar={false}
              value={card.title}
              onChange={(next) => onUpdateCard({ ...card, title: next })}
              ariaLabel="Tiêu đề danh sách"
              className="mt-1.5"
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
                    <div className="flex items-center gap-1">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...card.items];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            onUpdateCard({ ...card, items: next });
                          }}
                          aria-label={`Di chuyển ý ${idx + 1} lên`}
                          title="Di chuyển lên"
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                        >
                          <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      {idx < card.items.length - 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...card.items];
                            [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                            onUpdateCard({ ...card, items: next });
                          }}
                          aria-label={`Di chuyển ý ${idx + 1} xuống`}
                          title="Di chuyển xuống"
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                        >
                          <ArrowDown className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      {card.items.length > 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = card.items.filter((_, i) => i !== idx);
                            onUpdateCard({ ...card, items: next });
                          }}
                          aria-label={`Xóa ý ${idx + 1}`}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  <RichTextarea
                    minRows={1}
                    value={item.text}
                    onChange={(nextVal) => {
                      const next = [...card.items];
                      next[idx] = { ...item, text: nextVal };
                      onUpdateCard({ ...card, items: next });
                    }}
                    ariaLabel={`Nội dung ý ${idx + 1}`}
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
            <RichTextarea
              minRows={1}
              maxRows={3}
              showToolbar={false}
              value={card.title}
              onChange={(next) => onUpdateCard({ ...card, title: next })}
              ariaLabel="Tiêu đề nhóm thẻ lật"
              className="mt-1.5"
            />
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Hướng dẫn đầu thẻ (không bắt buộc)
            </label>
            <input
              type="text"
              value={card.instruction ?? ''}
              placeholder="Chạm từng thẻ để xem chi tiết"
              onChange={(e) => {
                const val = e.target.value;
                onUpdateCard({
                  ...card,
                  instruction: val ? val : undefined,
                });
              }}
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
                className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-semibold text-slate-700">
                    Cặp thẻ {idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...card.items];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          onUpdateCard({ ...card, items: next });
                        }}
                        aria-label={`Di chuyển cặp thẻ ${idx + 1} lên`}
                        title="Di chuyển lên"
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    {idx < card.items.length - 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...card.items];
                          [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                          onUpdateCard({ ...card, items: next });
                        }}
                        aria-label={`Di chuyển cặp thẻ ${idx + 1} xuống`}
                        title="Di chuyển xuống"
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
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
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-600">
                    Nhãn nhỏ (không bắt buộc)
                  </label>
                  <input
                    type="text"
                    value={pair.label ?? ''}
                    placeholder="Ví dụ: Quy định, Tình huống..."
                    onChange={(e) => {
                      const val = e.target.value;
                      const next = [...card.items];
                      next[idx] = { ...pair, label: val ? val : undefined };
                      onUpdateCard({ ...card, items: next });
                    }}
                    aria-label={`Nhãn nhỏ cặp thẻ ${idx + 1}`}
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <span className="mb-1 block text-sm font-medium text-slate-600">
                    Mặt trước
                  </span>
                  <RichTextarea
                    minRows={1}
                    placeholder="Mặt trước"
                    value={pair.front}
                    onChange={(nextVal) => {
                      const next = [...card.items];
                      next[idx] = { ...pair, front: nextVal };
                      onUpdateCard({ ...card, items: next });
                    }}
                    ariaLabel={`Mặt trước cặp thẻ ${idx + 1}`}
                  />
                </div>

                <div>
                  <span className="mb-1 block text-sm font-medium text-slate-600">
                    Mặt sau
                  </span>
                  <RichTextarea
                    minRows={2}
                    placeholder="Mặt sau"
                    value={pair.back}
                    onChange={(nextVal) => {
                      const next = [...card.items];
                      next[idx] = { ...pair, back: nextVal };
                      onUpdateCard({ ...card, items: next });
                    }}
                    ariaLabel={`Mặt sau cặp thẻ ${idx + 1}`}
                  />
                </div>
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
            <RichTextarea
              minRows={1}
              maxRows={3}
              showToolbar={false}
              value={card.title}
              onChange={(next) => onUpdateCard({ ...card, title: next })}
              ariaLabel="Tiêu đề quy trình"
              className="mt-1.5"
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
                  <div className="flex items-center gap-1">
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...card.steps];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          onUpdateCard({ ...card, steps: next });
                        }}
                        aria-label={`Di chuyển bước ${idx + 1} lên`}
                        title="Di chuyển lên"
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    {idx < card.steps.length - 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...card.steps];
                          [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                          onUpdateCard({ ...card, steps: next });
                        }}
                        aria-label={`Di chuyển bước ${idx + 1} xuống`}
                        title="Di chuyển xuống"
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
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
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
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
                <RichTextarea
                  minRows={2}
                  placeholder="Mô tả chi tiết"
                  value={step.description}
                  onChange={(nextVal) => {
                    const next = [...card.steps];
                    next[idx] = { ...step, description: nextVal };
                    onUpdateCard({ ...card, steps: next });
                  }}
                  ariaLabel={`Mô tả bước ${idx + 1}`}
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
            <RichTextarea
              minRows={1}
              maxRows={3}
              showToolbar={false}
              value={card.title}
              onChange={(next) => onUpdateCard({ ...card, title: next })}
              ariaLabel="Tiêu đề video"
              className="mt-1.5"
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
                      onClick={() =>
                        onUpdateCard({
                          ...card,
                          src: '',
                          videoWidth: undefined,
                          videoHeight: undefined,
                          orientation: undefined,
                          aspectRatio: undefined,
                        })
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-medium text-slate-700 hover:text-[#C8102E] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Gỡ video</span>
                    </button>
                  )}
                </div>

                {(() => {
                  const orientationLabel = card.src
                    ? formatVideoOrientationLabel({
                        width:
                          card.videoWidth ??
                          videoMeta?.width ??
                          detectedVideoMeta?.width,
                        height:
                          card.videoHeight ??
                          videoMeta?.height ??
                          detectedVideoMeta?.height,
                        orientation:
                          card.orientation ?? detectedVideoMeta?.orientation,
                        aspectRatio:
                          card.aspectRatio ?? detectedVideoMeta?.aspectRatio,
                      })
                    : null;

                  return (
                    <>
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
                          {orientationLabel && (
                            <p className="mt-1.5 text-sm font-medium text-[#0068B8]">
                              {orientationLabel}
                            </p>
                          )}
                        </div>
                      )}
                      {!videoMeta && orientationLabel && (
                        <p className="mt-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#0068B8]">
                          {orientationLabel}
                        </p>
                      )}
                    </>
                  );
                })()}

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
              placeholder="Mô tả tình huống, số liệu hoặc thông tin nền trước câu hỏi..."
              ariaLabel="Bối cảnh câu hỏi trắc nghiệm"
              className="mt-1.5"
            />
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Câu hỏi (1 đáp án đúng)
            </label>
            <RichTextarea
              minRows={3}
              value={card.question}
              onChange={(next) => onUpdateCard({ ...card, question: next })}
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
              <label className="block text-base font-semibold text-slate-900">
                Mức độ Bloom
              </label>
              <select
                value={card.bloom || 'HIỂU'}
                onChange={(e) => onUpdateCard({ ...card, bloom: e.target.value })}
                className={`mt-1.5 min-h-[44px] w-full rounded-xl border bg-white px-3 py-2 text-base ${
                  !isValidBloomLevel(card.bloom)
                    ? 'border-amber-400 bg-amber-50/40'
                    : 'border-slate-300'
                }`}
              >
                {card.bloom && !isValidBloomLevel(card.bloom) && (
                  <option value={card.bloom}>
                    {card.bloom} (chưa chuẩn)
                  </option>
                )}
                {BLOOM_LEVELS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              {card.bloom && !isValidBloomLevel(card.bloom) && (
                <p role="alert" className="mt-1 text-xs font-medium text-amber-800">
                  Mức Bloom "{card.bloom}" không nằm trong 6 mức chuẩn. Vui lòng chọn lại.
                </p>
              )}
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
                      optionFeedback: card.optionFeedback
                        ? [...card.optionFeedback, '']
                        : undefined,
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
              const feedbackVal = card.optionFeedback?.[idx] ?? '';
              const normalizeFeedback = (arr: string[]): string[] | undefined =>
                arr.some((s) => s.trim() !== '') ? arr : undefined;
              const getAlignedFeedback = (): string[] =>
                Array.from(
                  { length: card.options.length },
                  (_, i) => card.optionFeedback?.[i] ?? '',
                );

              return (
                <div
                  key={idx}
                  className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                >
                  <div className="flex items-center gap-2">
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
                      className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                    />
                    <div className="flex shrink-0 items-center gap-0.5">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = idx - 1;
                            const nextOpts = [...card.options];
                            [nextOpts[target], nextOpts[idx]] = [
                              nextOpts[idx],
                              nextOpts[target],
                            ];
                            const nextFb = card.optionFeedback
                              ? getAlignedFeedback()
                              : undefined;
                            if (nextFb) {
                              [nextFb[target], nextFb[idx]] = [
                                nextFb[idx],
                                nextFb[target],
                              ];
                            }
                            const nextAns =
                              card.answer === idx
                                ? target
                                : card.answer === target
                                  ? idx
                                  : card.answer;
                            onUpdateCard({
                              ...card,
                              options: nextOpts,
                              optionFeedback: nextFb
                                ? normalizeFeedback(nextFb)
                                : undefined,
                              answer: nextAns,
                              optionOrder: undefined,
                            });
                          }}
                          aria-label={`Di chuyển đáp án ${idx + 1} lên`}
                          title="Di chuyển lên"
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                        >
                          <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      {idx < card.options.length - 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = idx + 1;
                            const nextOpts = [...card.options];
                            [nextOpts[idx], nextOpts[target]] = [
                              nextOpts[target],
                              nextOpts[idx],
                            ];
                            const nextFb = card.optionFeedback
                              ? getAlignedFeedback()
                              : undefined;
                            if (nextFb) {
                              [nextFb[idx], nextFb[target]] = [
                                nextFb[target],
                                nextFb[idx],
                              ];
                            }
                            const nextAns =
                              card.answer === idx
                                ? target
                                : card.answer === target
                                  ? idx
                                  : card.answer;
                            onUpdateCard({
                              ...card,
                              options: nextOpts,
                              optionFeedback: nextFb
                                ? normalizeFeedback(nextFb)
                                : undefined,
                              answer: nextAns,
                              optionOrder: undefined,
                            });
                          }}
                          aria-label={`Di chuyển đáp án ${idx + 1} xuống`}
                          title="Di chuyển xuống"
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                        >
                          <ArrowDown className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      {card.options.length > 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextOpts = card.options.filter((_, i) => i !== idx);
                            const nextFb = card.optionFeedback
                              ? getAlignedFeedback().filter((_, i) => i !== idx)
                              : undefined;
                            let nextAns = card.answer;
                            if (idx === card.answer) nextAns = 0;
                            else if (idx < card.answer) nextAns = card.answer - 1;
                            onUpdateCard({
                              ...card,
                              options: nextOpts,
                              optionFeedback: nextFb
                                ? normalizeFeedback(nextFb)
                                : undefined,
                              answer: nextAns,
                              optionOrder: undefined,
                            });
                          }}
                          aria-label={`Xóa đáp án ${idx + 1}`}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="pl-7">
                    <input
                      type="text"
                      value={feedbackVal}
                      placeholder="Phản hồi riêng (không bắt buộc — để trống dùng giải thích chung)"
                      aria-label={`Phản hồi riêng cho đáp án ${idx + 1}`}
                      onChange={(e) => {
                        const nextFb = getAlignedFeedback();
                        nextFb[idx] = e.target.value;
                        onUpdateCard({
                          ...card,
                          optionFeedback: normalizeFeedback(nextFb),
                        });
                      }}
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 placeholder:text-slate-400"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Giải thích sau khi trả lời
            </label>
            <RichTextarea
              minRows={3}
              value={card.explain ?? ''}
              onChange={(next) => onUpdateCard({ ...card, explain: next })}
              className="mt-1.5"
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
              placeholder="Mô tả tình huống, số liệu hoặc thông tin nền trước câu hỏi..."
              ariaLabel="Bối cảnh câu hỏi chọn nhiều"
              className="mt-1.5"
            />
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Câu hỏi
            </label>
            <RichTextarea
              minRows={3}
              value={card.question}
              onChange={(next) => onUpdateCard({ ...card, question: next })}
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
              <label className="block text-base font-semibold text-slate-900">
                Mức độ Bloom
              </label>
              <select
                value={card.bloom || 'HIỂU'}
                onChange={(e) => onUpdateCard({ ...card, bloom: e.target.value })}
                className={`mt-1.5 min-h-[44px] w-full rounded-xl border bg-white px-3 py-2 text-base ${
                  !isValidBloomLevel(card.bloom)
                    ? 'border-amber-400 bg-amber-50/40'
                    : 'border-slate-300'
                }`}
              >
                {card.bloom && !isValidBloomLevel(card.bloom) && (
                  <option value={card.bloom}>
                    {card.bloom} (chưa chuẩn)
                  </option>
                )}
                {BLOOM_LEVELS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              {card.bloom && !isValidBloomLevel(card.bloom) && (
                <p role="alert" className="mt-1 text-xs font-medium text-amber-800">
                  Mức Bloom "{card.bloom}" không nằm trong 6 mức chuẩn. Vui lòng chọn lại.
                </p>
              )}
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
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                  {card.variant !== 'true_false' && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = idx - 1;
                            const nextOpts = [...card.options];
                            [nextOpts[target], nextOpts[idx]] = [
                              nextOpts[idx],
                              nextOpts[target],
                            ];
                            const nextAns = card.answers
                              .map((a) =>
                                a === idx ? target : a === target ? idx : a,
                              )
                              .sort((a, b) => a - b);
                            onUpdateCard({
                              ...card,
                              options: nextOpts,
                              answers: nextAns,
                              optionOrder: undefined,
                            });
                          }}
                          aria-label={`Di chuyển đáp án ${idx + 1} lên`}
                          title="Di chuyển lên"
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                        >
                          <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      {idx < card.options.length - 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = idx + 1;
                            const nextOpts = [...card.options];
                            [nextOpts[idx], nextOpts[target]] = [
                              nextOpts[target],
                              nextOpts[idx],
                            ];
                            const nextAns = card.answers
                              .map((a) =>
                                a === idx ? target : a === target ? idx : a,
                              )
                              .sort((a, b) => a - b);
                            onUpdateCard({
                              ...card,
                              options: nextOpts,
                              answers: nextAns,
                              optionOrder: undefined,
                            });
                          }}
                          aria-label={`Di chuyển đáp án ${idx + 1} xuống`}
                          title="Di chuyển xuống"
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                        >
                          <ArrowDown className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      {card.options.length > 2 && (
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
                              optionOrder: undefined,
                            });
                          }}
                          aria-label={`Xóa đáp án ${idx + 1}`}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Giải thích sau khi trả lời
            </label>
            <RichTextarea
              minRows={3}
              value={card.explain ?? ''}
              onChange={(next) => onUpdateCard({ ...card, explain: next })}
              className="mt-1.5"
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

      {card.type === 'open_question' && (
        <>
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 text-sm text-slate-700">
            Thẻ <strong>Câu hỏi mở</strong> không tính điểm; học viên phải bấm{' '}
            <em>Gửi câu trả lời</em> mới được chuyển sang thẻ tiếp theo.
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
              placeholder="Mô tả tình huống, số liệu hoặc thông tin nền trước câu hỏi..."
              ariaLabel="Bối cảnh câu hỏi mở"
              className="mt-1.5"
            />
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Câu hỏi
            </label>
            <RichTextarea
              minRows={3}
              value={card.question}
              onChange={(next) => onUpdateCard({ ...card, question: next })}
              ariaLabel="Nội dung câu hỏi mở"
              className="mt-1.5"
            />
            {isLongQuestion(card.question) && (
              <p className="mt-1.5 text-sm font-medium text-amber-700">
                {LONG_QUESTION_HINT}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-base font-semibold text-slate-900">
                Mức độ Bloom
              </label>
              <select
                value={card.bloom || 'ÁP DỤNG'}
                onChange={(e) => onUpdateCard({ ...card, bloom: e.target.value })}
                className={`mt-1.5 min-h-[44px] w-full rounded-xl border bg-white px-3 py-2 text-base ${
                  !isValidBloomLevel(card.bloom)
                    ? 'border-amber-400 bg-amber-50/40'
                    : 'border-slate-300'
                }`}
              >
                {card.bloom && !isValidBloomLevel(card.bloom) && (
                  <option value={card.bloom}>
                    {card.bloom} (chưa chuẩn)
                  </option>
                )}
                {BLOOM_LEVELS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              {card.bloom && !isValidBloomLevel(card.bloom) && (
                <p role="alert" className="mt-1 text-xs font-medium text-amber-800">
                  Mức Bloom "{card.bloom}" không nằm trong 6 mức chuẩn. Vui lòng chọn lại.
                </p>
              )}
            </div>
            <div>
              <label className="block text-base font-semibold text-slate-900">
                Ký tự tối thiểu
              </label>
              <input
                type="number"
                min={1}
                max={card.maxChars ?? 300}
                value={card.minChars ?? 20}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  const maxVal = Math.min(300, card.maxChars ?? 300);
                  const clamped = Number.isFinite(raw)
                    ? Math.max(1, Math.min(maxVal, Math.floor(raw)))
                    : 20;
                  onUpdateCard({ ...card, minChars: clamped });
                }}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base tabular-nums"
              />
            </div>
            <div>
              <label className="block text-base font-semibold text-slate-900">
                Tối đa (≤ 300)
              </label>
              <input
                type="number"
                min={card.minChars ?? 20}
                max={300}
                value={card.maxChars ?? 300}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  const minVal = Math.max(1, card.minChars ?? 20);
                  const clamped = Number.isFinite(raw)
                    ? Math.max(minVal, Math.min(300, Math.floor(raw)))
                    : 300;
                  onUpdateCard({ ...card, maxChars: clamped });
                }}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Gợi ý trả lời
            </label>
            <p className="mt-0.5 text-sm text-slate-500">
              Hiển thị sau khi học viên bấm Gửi câu trả lời.
            </p>
            <RichTextarea
              minRows={3}
              value={card.hint}
              onChange={(next) => onUpdateCard({ ...card, hint: next })}
              ariaLabel="Gợi ý trả lời"
              className="mt-1.5"
            />
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-slate-900">
                Tiêu chí tự kiểm tra ({card.criteria.length}/4)
              </span>
              {card.criteria.length < 4 && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCard({
                      ...card,
                      criteria: [
                        ...card.criteria,
                        `Tiêu chí ${card.criteria.length + 1}`,
                      ],
                    })
                  }
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base font-semibold text-[#0068B8] cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Thêm tiêu chí</span>
                </button>
              )}
            </div>

            {card.criteria.map((criterion, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={criterion}
                  aria-label={`Tiêu chí tự kiểm tra ${idx + 1}`}
                  placeholder={`Tiêu chí ${idx + 1}`}
                  onChange={(e) => {
                    const next = [...card.criteria];
                    next[idx] = e.target.value;
                    onUpdateCard({ ...card, criteria: next });
                  }}
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
                <div className="flex shrink-0 items-center gap-0.5">
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...card.criteria];
                        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                        onUpdateCard({ ...card, criteria: next });
                      }}
                      aria-label={`Di chuyển tiêu chí ${idx + 1} lên`}
                      title="Di chuyển lên"
                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                  {idx < card.criteria.length - 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...card.criteria];
                        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                        onUpdateCard({ ...card, criteria: next });
                      }}
                      aria-label={`Di chuyển tiêu chí ${idx + 1} xuống`}
                      title="Di chuyển xuống"
                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                  {card.criteria.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCard({
                          ...card,
                          criteria: card.criteria.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label={`Xóa tiêu chí ${idx + 1}`}
                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {card.type === 'scenario' && (() => {
        const analysis = analyzeScenarioGraph(card.steps);
        const hasGraphWarning =
          analysis.unreachableSteps.length > 0 ||
          analysis.hasCycle ||
          analysis.invalidTargets.length > 0 ||
          analysis.invalidCorrectCountSteps.length > 0;

        return (
          <>
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 text-sm text-slate-700">
              Điểm thẻ = <strong>số lượt Đúng ÷ số lượt đã đi</strong>
            </div>

            <div>
              <label className="block text-base font-semibold text-slate-900">
                Tiêu đề tình huống
              </label>
              <RichTextarea
                minRows={1}
                maxRows={3}
                showToolbar={false}
                value={card.title}
                onChange={(next) => onUpdateCard({ ...card, title: next })}
                placeholder="Ví dụ: Xử lý phản ánh chênh lệch giá tại quầy"
                ariaLabel="Tiêu đề tình huống"
                className="mt-1.5"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-base font-semibold text-slate-900">
                  Mức độ Bloom
                </label>
                <select
                  value={card.bloom || 'ÁP DỤNG'}
                  onChange={(e) => onUpdateCard({ ...card, bloom: e.target.value })}
                  className={`mt-1.5 min-h-[44px] w-full rounded-xl border bg-white px-3 py-2 text-base ${
                    !isValidBloomLevel(card.bloom)
                      ? 'border-amber-400 bg-amber-50/40'
                      : 'border-slate-300'
                  }`}
                >
                  {card.bloom && !isValidBloomLevel(card.bloom) && (
                    <option value={card.bloom}>
                      {card.bloom} (chưa chuẩn)
                    </option>
                  )}
                  {BLOOM_LEVELS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                {card.bloom && !isValidBloomLevel(card.bloom) && (
                  <p role="alert" className="mt-1 text-xs font-medium text-amber-800">
                    Mức Bloom "{card.bloom}" không nằm trong 6 mức chuẩn. Vui lòng chọn lại.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-base font-semibold text-slate-900">
                  Điểm tối đa
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={card.points ?? 1}
                  onChange={(e) => {
                    const raw = Number(e.target.value);
                    const clamped = Number.isFinite(raw)
                      ? Math.max(1, Math.min(10, Math.floor(raw)))
                      : 1;
                    onUpdateCard({ ...card, points: clamped });
                  }}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base tabular-nums"
                />
              </div>
            </div>

            {hasGraphWarning && (
              <div
                role="status"
                className="flex flex-col gap-1.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900"
              >
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                  <span>Cảnh báo luồng rẽ nhánh (không chặn lưu)</span>
                </div>
                {analysis.unreachableSteps.length > 0 && (
                  <p>
                    • Có bước không bao giờ tới được từ Bước 1:{' '}
                    <strong>
                      {analysis.unreachableSteps
                        .map((i) => `Bước ${i + 1}`)
                        .join(', ')}
                    </strong>
                    .
                  </p>
                )}
                {analysis.hasCycle && (
                  <p>
                    • Phát hiện vòng lặp ở{' '}
                    <strong>
                      {analysis.cycleSteps.map((i) => `Bước ${i + 1}`).join(', ')}
                    </strong>
                    . Khi học viên gặp lại bước đã đi qua, tình huống sẽ tự kết thúc.
                  </p>
                )}
                {analysis.invalidTargets.length > 0 && (
                  <p>
                    • Có lựa chọn trỏ tới bước không tồn tại (
                    {analysis.invalidTargets
                      .map(
                        (t) =>
                          `Bước ${t.stepIndex + 1} · Lựa chọn ${t.choiceIndex + 1}`,
                      )
                      .join(', ')}
                    ).
                  </p>
                )}
                {analysis.invalidCorrectCountSteps.length > 0 && (
                  <p>
                    • Mỗi bước nên có đúng <strong>1 đáp án Đúng</strong>:{' '}
                    {analysis.invalidCorrectCountSteps
                      .map((item) =>
                        item.correctCount === 0
                          ? `Bước ${item.stepIndex + 1} (chưa có đáp án Đúng)`
                          : `Bước ${item.stepIndex + 1} (đang có ${item.correctCount} đáp án Đúng)`,
                      )
                      .join(', ')}
                    .
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-slate-900">
                  Các bước tình huống ({card.steps.length}/{MAX_SCENARIO_STEPS})
                </span>
                {card.steps.length < MAX_SCENARIO_STEPS && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = card.steps.length + 1;
                      onUpdateCard({
                        ...card,
                        steps: [
                          ...card.steps,
                          {
                            situation: `Mô tả tình huống ở bước ${nextIdx}...`,
                            speakAloud: false,
                            choices: [
                              {
                                text: 'Lựa chọn xử lý đúng',
                                feedback: 'Giải thích vì sao cách xử lý này đúng.',
                                level: 'correct',
                                nextStep: 'end',
                              },
                              {
                                text: 'Lựa chọn chưa phù hợp',
                                feedback: 'Giải thích rủi ro hoặc điểm chưa đạt.',
                                level: 'wrong',
                                nextStep: 'end',
                              },
                            ],
                          },
                        ],
                      });
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base font-semibold text-[#0068B8] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Thêm bước</span>
                  </button>
                )}
              </div>

              {card.steps.map((step, sIdx) => {
                const stepImgPath = step.image ?? '';
                const stepImgMeta = stepImgPath
                  ? assetMetas[stepImgPath]
                  : undefined;
                const isStepImgOver500KB =
                  stepImgMeta && stepImgMeta.sizeBytes > 500 * 1024;
                const isUnreachable = analysis.unreachableSteps.includes(sIdx);
                const isInCycle = analysis.cycleSteps.includes(sIdx);
                const invalidCorrectInfo = analysis.invalidCorrectCountSteps.find(
                  (item) => item.stepIndex === sIdx,
                );
                const stepSpeakAloud = isStepSpeakAloudEnabled('scenario', step);
                const stepKeyPoints = step.keyPoints ?? [];

                const updateStep = (patch: Partial<typeof step>) => {
                  const nextSteps = card.steps.map((s, i) =>
                    i === sIdx ? { ...s, ...patch } : s,
                  );
                  onUpdateCard({ ...card, steps: nextSteps });
                };

                return (
                  <div
                    key={sIdx}
                    className={`flex flex-col gap-3 rounded-2xl border p-4 ${
                      isUnreachable || isInCycle || invalidCorrectInfo
                        ? 'border-amber-300 bg-amber-50/30'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="inline-flex h-7 items-center rounded-lg bg-[#0068B8] px-2.5 text-sm font-bold text-white">
                          Bước {sIdx + 1}
                        </span>
                        {sIdx === 0 && (
                          <span className="text-xs font-medium text-slate-500">
                            (Bắt đầu)
                          </span>
                        )}
                        {isUnreachable && (
                          <span className="text-xs font-semibold text-amber-800">
                            Chưa có nhánh tới
                          </span>
                        )}
                        {isInCycle && (
                          <span className="text-xs font-semibold text-amber-800">
                            Có vòng lặp
                          </span>
                        )}
                        {invalidCorrectInfo && (
                          <span className="text-xs font-semibold text-amber-800">
                            {invalidCorrectInfo.correctCount === 0
                              ? 'Thiếu đáp án Đúng'
                              : `Có ${invalidCorrectInfo.correctCount} đáp án Đúng`}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {sIdx > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCard({
                                ...card,
                                steps: swapScenarioSteps(
                                  card.steps,
                                  sIdx,
                                  sIdx - 1,
                                ),
                              })
                            }
                            aria-label={`Di chuyển bước ${sIdx + 1} lên`}
                            title="Di chuyển lên"
                            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                          >
                            <ArrowUp className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        {sIdx < card.steps.length - 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCard({
                                ...card,
                                steps: swapScenarioSteps(
                                  card.steps,
                                  sIdx,
                                  sIdx + 1,
                                ),
                              })
                            }
                            aria-label={`Di chuyển bước ${sIdx + 1} xuống`}
                            title="Di chuyển xuống"
                            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                          >
                            <ArrowDown className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        {card.steps.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCard({
                                ...card,
                                steps: removeScenarioStep(card.steps, sIdx),
                              })
                            }
                            aria-label={`Xóa bước ${sIdx + 1}`}
                            title="Xóa bước"
                            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Optional step image */}
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-800">
                          Ảnh minh họa bước {sIdx + 1} (tùy chọn)
                        </span>
                        {stepImgMeta && (
                          <span className="text-xs tabular-nums text-slate-500">
                            {formatFileSize(stepImgMeta.sizeBytes)}
                            {stepImgMeta.width ? ` · ${stepImgMeta.width}px` : ''}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <label
                          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 ${
                            isProcessingMedia
                              ? 'pointer-events-none opacity-60'
                              : 'cursor-pointer'
                          }`}
                        >
                          <Upload className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {stepImgPath ? 'Đổi ảnh từ máy' : 'Chọn ảnh từ máy'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={isProcessingMedia}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (f) {
                                handleImageUpload(f, (relPath) =>
                                  updateStep({ image: relPath }),
                                );
                              }
                            }}
                          />
                        </label>
                        {stepImgPath && (
                          <button
                            type="button"
                            onClick={() => updateStep({ image: '' })}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-[#C8102E] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Gỡ ảnh</span>
                          </button>
                        )}
                      </div>
                      {isStepImgOver500KB && (
                        <p className="mt-2 text-xs text-amber-800">
                          Ảnh sau nén lớn hơn 500 KB (
                          {formatFileSize(stepImgMeta!.sizeBytes)}). Nên chọn ảnh nhẹ
                          hơn.
                        </p>
                      )}
                      {stepImgPath && (
                        <ImageEditorPanel
                          projectId={projectId}
                          relPath={stepImgPath}
                          asset={assets[stepImgPath]}
                          meta={stepImgMeta}
                          onPreviewUrlChange={onPreviewAssetUrl}
                          onAssetApplied={onAssetStored}
                          onError={setUploadError}
                        />
                      )}
                    </div>

                    {/* Situation description */}
                    <div>
                      <label className="block text-sm font-semibold text-slate-800">
                        Mô tả tình huống
                      </label>
                      <RichTextarea
                        minRows={2}
                        value={step.situation}
                        onChange={(next) => updateStep({ situation: next })}
                        ariaLabel={`Mô tả tình huống bước ${sIdx + 1}`}
                        className="mt-1"
                      />
                    </div>

                    {/* Per-step speak-aloud toggle (default OFF for scenario) */}
                    <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3">
                      <label className="flex min-h-[34px] items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={stepSpeakAloud}
                          onChange={(e) =>
                            updateStep({ speakAloud: e.target.checked })
                          }
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[#0068B8]"
                        />
                        <span className="text-sm text-slate-800">
                          <strong className="block font-semibold">
                            Yêu cầu học viên tự nói trước khi chọn đáp án
                          </strong>
                          <span className="text-xs text-slate-500">
                            Chỉ nhắc nói thành tiếng và tự đối chiếu ý cần có (không bật micro, không ghi âm, không tính điểm).
                          </span>
                        </span>
                      </label>

                      {stepSpeakAloud && (
                        <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-2.5">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600">
                              Câu trả lời mẫu (tùy chọn — để trống sẽ không hiển thị; chỉ hiện sau khi học viên chọn đáp án)
                            </label>
                            <RichTextarea
                              minRows={2}
                              value={step.sampleAnswer ?? ''}
                              onChange={(next) =>
                                updateStep({ sampleAnswer: next })
                              }
                              ariaLabel={`Câu trả lời mẫu bước ${sIdx + 1}`}
                              className="mt-1"
                            />
                            {isSampleAnswerTooSimilarToCorrect(
                              step.sampleAnswer,
                              step.choices,
                            ) && (
                              <p
                                role="alert"
                                className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900"
                              >
                                <AlertTriangle
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
                                  aria-hidden="true"
                                />
                                <span>
                                  Câu trả lời mẫu đang trùng hoặc gần trùng chữ với đáp án Đúng. Nên diễn đạt lại theo cách tự nhiên hơn hoặc để trống.
                                </span>
                              </p>
                            )}
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-600">
                                Danh sách ý cần có ({stepKeyPoints.length})
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateStep({
                                    keyPoints: [...stepKeyPoints, ''],
                                  })
                                }
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-[#0068B8] cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Thêm ý</span>
                              </button>
                            </div>
                            {stepKeyPoints.map((kp, kpIdx) => (
                              <div
                                key={kpIdx}
                                className="flex items-center gap-1.5"
                              >
                                <input
                                  type="text"
                                  value={kp}
                                  onChange={(e) => {
                                    const next = [...stepKeyPoints];
                                    next[kpIdx] = e.target.value;
                                    updateStep({ keyPoints: next });
                                  }}
                                  placeholder={`Ý cần có ${kpIdx + 1}...`}
                                  aria-label={`Ý cần có ${kpIdx + 1} bước ${sIdx + 1}`}
                                  className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateStep({
                                      keyPoints: stepKeyPoints.filter(
                                        (_, i) => i !== kpIdx,
                                      ),
                                    })
                                  }
                                  aria-label={`Xóa ý cần có ${kpIdx + 1}`}
                                  title="Xóa ý"
                                  className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Choices list (2-4) */}
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-800">
                          Lựa chọn ({step.choices.length}/{MAX_SCENARIO_CHOICES})
                        </span>
                        {step.choices.length < MAX_SCENARIO_CHOICES && (
                          <button
                            type="button"
                            onClick={() =>
                              updateStep({
                                choices: [
                                  ...step.choices,
                                  {
                                    text: `Lựa chọn ${step.choices.length + 1}`,
                                    feedback: '',
                                    level: 'wrong',
                                    nextStep: 'end',
                                  },
                                ],
                              })
                            }
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold text-[#0068B8] cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Thêm lựa chọn</span>
                          </button>
                        )}
                      </div>

                      {step.choices.map((choice, cIdx) => {
                        const updateChoice = (patch: Partial<typeof choice>) => {
                          const nextChoices = step.choices.map((c, i) =>
                            i === cIdx ? { ...c, ...patch } : c,
                          );
                          updateStep({ choices: nextChoices });
                        };

                        return (
                          <div
                            key={cIdx}
                            className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-slate-700">
                                Lựa chọn {cIdx + 1}
                              </span>
                              <div className="flex shrink-0 items-center gap-0.5">
                                {cIdx > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = [...step.choices];
                                      [next[cIdx - 1], next[cIdx]] = [
                                        next[cIdx],
                                        next[cIdx - 1],
                                      ];
                                      updateStep({ choices: next });
                                    }}
                                    aria-label={`Di chuyển lựa chọn ${cIdx + 1} lên`}
                                    title="Di chuyển lên"
                                    className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                                {cIdx < step.choices.length - 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = [...step.choices];
                                      [next[cIdx], next[cIdx + 1]] = [
                                        next[cIdx + 1],
                                        next[cIdx],
                                      ];
                                      updateStep({ choices: next });
                                    }}
                                    aria-label={`Di chuyển lựa chọn ${cIdx + 1} xuống`}
                                    title="Di chuyển xuống"
                                    className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                                {step.choices.length > MIN_SCENARIO_CHOICES && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateStep({
                                        choices: step.choices.filter(
                                          (_, i) => i !== cIdx,
                                        ),
                                      })
                                    }
                                    aria-label={`Xóa lựa chọn ${cIdx + 1}`}
                                    title="Xóa lựa chọn"
                                    className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600">
                                Nội dung lựa chọn
                              </label>
                              <RichTextarea
                                minRows={2}
                                value={choice.text}
                                onChange={(next) => updateChoice({ text: next })}
                                ariaLabel={`Nội dung lựa chọn ${cIdx + 1} bước ${sIdx + 1}`}
                                className="mt-1"
                              />
                            </div>

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <div>
                                <label className="block text-xs font-semibold text-slate-600">
                                  Mức đánh giá
                                </label>
                                <select
                                  value={normalizeScenarioChoiceLevel(choice.level)}
                                  onChange={(e) =>
                                    updateChoice({
                                      level: e.target.value as ScenarioChoiceLevel,
                                    })
                                  }
                                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                                >
                                  <option value="correct">Đúng</option>
                                  <option value="wrong">Sai</option>
                                </select>
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-slate-600">
                                  Đi tới bước…
                                </label>
                                <select
                                  value={
                                    choice.nextStep === 'end'
                                      ? 'end'
                                      : String(choice.nextStep)
                                  }
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateChoice({
                                      nextStep: val === 'end' ? 'end' : Number(val),
                                    });
                                  }}
                                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                                >
                                  <option value="end">Kết thúc tình huống</option>
                                  {card.steps.map((_, targetIdx) => {
                                    if (targetIdx === sIdx) {
                                      if (choice.nextStep !== targetIdx) return null;
                                      return (
                                        <option
                                          key={targetIdx}
                                          value={String(targetIdx)}
                                          disabled
                                        >
                                          Bước {targetIdx + 1} (không thể trỏ chính nó)
                                        </option>
                                      );
                                    }
                                    return (
                                      <option key={targetIdx} value={String(targetIdx)}>
                                        Bước {targetIdx + 1}
                                      </option>
                                    );
                                  })}
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600">
                                Phản hồi kèm cặp (giải thích vì sao)
                              </label>
                              <RichTextarea
                                minRows={2}
                                value={choice.feedback}
                                onChange={(next) =>
                                  updateChoice({ feedback: next })
                                }
                                ariaLabel={`Phản hồi kèm cặp lựa chọn ${cIdx + 1} bước ${sIdx + 1}`}
                                className="mt-1"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        );
      })()}

      {card.type === 'ordering' && (
        <OrderingInspector card={card} onUpdateCard={onUpdateCard} />
      )}

      {card.type === 'hotspot' && (
        <HotspotInspector
          card={card}
          imageSrc={
            card.image
              ? (assetUrls?.[card.image] ??
                (card.image.startsWith('data:') ||
                card.image.startsWith('blob:') ||
                card.image.startsWith('http')
                  ? card.image
                  : `./${card.image}`))
              : undefined
          }
          imageUploader={renderImageUploader(
            'Hình ảnh cần kiểm tra lỗi',
            card.image,
            (relPath) => onUpdateCard({ ...card, image: relPath }),
            imageInputRef,
          )}
          onUpdateCard={onUpdateCard}
        />
      )}

      {card.type === 'categorize' && (
        <CategorizeInspector
          card={card}
          assetUrls={assetUrls}
          isProcessingMedia={isProcessingMedia}
          onUploadImage={handleImageUpload}
          onUpdateCard={onUpdateCard}
        />
      )}

      {card.type === 'numeric' && (
        <NumericInspector card={card} onUpdateCard={onUpdateCard} />
      )}

      {card.type === 'roleplay' && (
        <RoleplayInspector
          projectId={projectId}
          card={card}
          assetMetas={assetMetas}
          assets={assets}
          isProcessingMedia={isProcessingMedia}
          onUpdateCard={onUpdateCard}
          onUploadImage={handleImageUpload}
          onAssetStored={onAssetStored}
          onPreviewAssetUrl={onPreviewAssetUrl}
          onError={setUploadError}
        />
      )}

      {card.type === 'summary' && (
        <>
          <div>
            <label className="block text-base font-semibold text-slate-900">
              Lời kết khi ĐẠT
            </label>
            <RichTextarea
              minRows={3}
              value={card.passText ?? ''}
              onChange={(next) =>
                onUpdateCard({ ...card, passText: next })
              }
              className="mt-1.5"
            />
          </div>

          <div>
            <label className="block text-base font-semibold text-slate-900">
              Lời kết khi CHƯA ĐẠT
            </label>
            <RichTextarea
              minRows={3}
              value={card.failText ?? ''}
              onChange={(next) =>
                onUpdateCard({ ...card, failText: next })
              }
              className="mt-1.5"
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
