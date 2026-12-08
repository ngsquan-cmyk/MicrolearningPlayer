import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  MediaAssetMeta,
  RoleplayCardData,
  ScenarioChoiceLevel,
} from '../../types/lesson';
import { StoredAssetRecord } from '../../utils/editorStorage';
import { formatFileSize } from '../../utils/mediaProcessor';
import { BLOOM_LEVELS, isValidBloomLevel } from '../../utils/bloom';
import {
  MAX_ROLEPLAY_CHOICES,
  MAX_ROLEPLAY_STEPS,
  MIN_ROLEPLAY_CHOICES,
  ROLEPLAY_AVATAR_COLORS,
  analyzeScenarioGraph,
  getRoleplayInitials,
  isSampleAnswerTooSimilarToCorrect,
  isStepSpeakAloudEnabled,
  normalizeScenarioChoiceLevel,
  removeScenarioStep,
  swapScenarioSteps,
} from '../../utils/scenarioUtils';
import { ImageEditorPanel } from './ImageEditorPanel';
import { RichTextarea } from './RichTextarea';

interface RoleplayInspectorProps {
  projectId: string;
  card: RoleplayCardData;
  assetMetas: Record<string, MediaAssetMeta>;
  assets: Record<string, StoredAssetRecord>;
  isProcessingMedia: boolean;
  onUpdateCard: (updated: RoleplayCardData) => void;
  onUploadImage: (file: File, onPathChange: (relPath: string) => void) => void;
  onAssetStored: (record: StoredAssetRecord, meta: MediaAssetMeta) => void;
  onPreviewAssetUrl: (relPath: string, previewUrl: string) => void;
  onError: (message: string | null) => void;
}

export function RoleplayInspector({
  projectId,
  card,
  assetMetas,
  assets,
  isProcessingMedia,
  onUpdateCard,
  onUploadImage,
  onAssetStored,
  onPreviewAssetUrl,
  onError,
}: RoleplayInspectorProps) {
  const analysis = analyzeScenarioGraph(card.steps);
  const hasGraphWarning =
    analysis.unreachableSteps.length > 0 ||
    analysis.hasCycle ||
    analysis.invalidTargets.length > 0 ||
    analysis.invalidCorrectCountSteps.length > 0;

  const character = card.character ?? {
    name: 'Khách hàng',
    role: '',
    avatarColor: '#0068B8',
  };
  const avatarPath = character.avatar ?? '';
  const avatarMeta = avatarPath ? assetMetas[avatarPath] : undefined;
  const avatarColor = character.avatarColor || '#0068B8';

  const updateCharacter = (patch: Partial<typeof character>) => {
    onUpdateCard({
      ...card,
      character: { ...character, ...patch },
    });
  };

  return (
    <>
      <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 text-sm text-slate-700">
        Điểm thẻ = <strong>số lượt Đúng ÷ số lượt đã đi</strong>
      </div>

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Tiêu đề hội thoại
        </label>
        <RichTextarea
          minRows={1}
          maxRows={3}
          showToolbar={false}
          value={card.title}
          onChange={(next) => onUpdateCard({ ...card, title: next })}
          placeholder="Ví dụ: Tư vấn khách hàng tìm sản phẩm thay thế"
          ariaLabel="Tiêu đề hội thoại"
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
              <option value={card.bloom}>{card.bloom} (chưa chuẩn)</option>
            )}
            {BLOOM_LEVELS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
          {card.bloom && !isValidBloomLevel(card.bloom) && (
            <p role="alert" className="mt-1 text-xs font-medium text-amber-800">
              Mức Bloom "{card.bloom}" không nằm trong 6 mức chuẩn. Vui lòng chọn
              lại.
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

      {/* Character Settings */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <span className="text-base font-bold text-slate-900">
          Thiết lập nhân vật
        </span>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-semibold text-slate-800">
              Tên nhân vật
            </label>
            <input
              type="text"
              value={character.name}
              onChange={(e) => updateCharacter({ name: e.target.value })}
              placeholder="Ví dụ: Chị Minh Anh"
              className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800">
              Vai trò
            </label>
            <input
              type="text"
              value={character.role}
              onChange={(e) => updateCharacter({ role: e.target.value })}
              placeholder="Ví dụ: Khách hàng, NV trưng bày"
              className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </div>
        </div>

        {/* Avatar: initials color or uploaded image */}
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-800">
              Hình đại diện (ảnh hoặc chữ cái đầu)
            </span>
            {avatarMeta && (
              <span className="text-xs tabular-nums text-slate-500">
                {formatFileSize(avatarMeta.sizeBytes)}
              </span>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
              style={{ backgroundColor: avatarColor }}
            >
              {getRoleplayInitials(character.name)}
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {ROLEPLAY_AVATAR_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => updateCharacter({ avatarColor: hex })}
                  aria-label={`Chọn màu nền ${hex}`}
                  className={`h-7 w-7 rounded-full border-2 cursor-pointer ${
                    avatarColor === hex
                      ? 'border-slate-900 scale-110'
                      : 'border-white shadow-xs'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <label
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 ${
                isProcessingMedia
                  ? 'pointer-events-none opacity-60'
                  : 'cursor-pointer'
              }`}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{avatarPath ? 'Đổi ảnh đại diện' : 'Tải ảnh đại diện'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={isProcessingMedia}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) {
                    onUploadImage(f, (relPath) =>
                      updateCharacter({ avatar: relPath }),
                    );
                  }
                }}
              />
            </label>
            {avatarPath && (
              <button
                type="button"
                onClick={() => updateCharacter({ avatar: '' })}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-[#C8102E] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dùng chữ cái đầu</span>
              </button>
            )}
          </div>

          {avatarPath && (
            <ImageEditorPanel
              projectId={projectId}
              relPath={avatarPath}
              asset={assets[avatarPath]}
              meta={avatarMeta}
              onPreviewUrlChange={onPreviewAssetUrl}
              onAssetApplied={onAssetStored}
              onError={onError}
            />
          )}
        </div>
      </div>

      {/* Graph Warnings */}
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
            <span>Cảnh báo luồng hội thoại (không chặn lưu)</span>
          </div>
          {analysis.unreachableSteps.length > 0 && (
            <p>
              • Có lượt không bao giờ tới được từ Lượt 1:{' '}
              <strong>
                {analysis.unreachableSteps.map((i) => `Lượt ${i + 1}`).join(', ')}
              </strong>
              .
            </p>
          )}
          {analysis.hasCycle && (
            <p>
              • Phát hiện vòng lặp ở{' '}
              <strong>
                {analysis.cycleSteps.map((i) => `Lượt ${i + 1}`).join(', ')}
              </strong>
              . Khi học viên gặp lại lượt đã đi qua, hội thoại sẽ tự kết thúc.
            </p>
          )}
          {analysis.invalidTargets.length > 0 && (
            <p>
              • Có câu trả lời trỏ tới lượt không tồn tại (
              {analysis.invalidTargets
                .map(
                  (t) =>
                    `Lượt ${t.stepIndex + 1} · Câu trả lời ${t.choiceIndex + 1}`,
                )
                .join(', ')}
              ).
            </p>
          )}
          {analysis.invalidCorrectCountSteps.length > 0 && (
            <p>
              • Mỗi lượt nên có đúng <strong>1 đáp án Đúng</strong>:{' '}
              {analysis.invalidCorrectCountSteps
                .map((item) =>
                  item.correctCount === 0
                    ? `Lượt ${item.stepIndex + 1} (chưa có đáp án Đúng)`
                    : `Lượt ${item.stepIndex + 1} (đang có ${item.correctCount} đáp án Đúng)`,
                )
                .join(', ')}
              .
            </p>
          )}
        </div>
      )}

      {/* Dialogue Turns (1..5) */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-base font-semibold text-slate-900">
            Các lượt hội thoại ({card.steps.length}/{MAX_ROLEPLAY_STEPS})
          </span>
          {card.steps.length < MAX_ROLEPLAY_STEPS && (
            <button
              type="button"
              onClick={() => {
                const nextNum = card.steps.length + 1;
                onUpdateCard({
                  ...card,
                  steps: [
                    ...card.steps,
                    {
                      situation: `Câu nhân vật nói ở lượt ${nextNum}...`,
                      speakAloud: true,
                      sampleAnswer: '',
                      keyPoints: [],
                      choices: [
                        {
                          text: 'Câu trả lời đúng của học viên',
                          reply: 'Cảm ơn bạn đã hỗ trợ rất rõ ràng!',
                          feedback: 'Giải thích vì sao cách trả lời này đúng.',
                          level: 'correct',
                          nextStep: 'end',
                        },
                        {
                          text: 'Câu trả lời chưa phù hợp',
                          reply: 'Vậy tôi chưa yên tâm lắm.',
                          feedback: 'Giải thích điểm cần cải thiện khi giao tiếp.',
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
              <span>Thêm lượt</span>
            </button>
          )}
        </div>

        {card.steps.map((step, sIdx) => {
          const isUnreachable = analysis.unreachableSteps.includes(sIdx);
          const isInCycle = analysis.cycleSteps.includes(sIdx);
          const invalidCorrectInfo = analysis.invalidCorrectCountSteps.find(
            (item) => item.stepIndex === sIdx,
          );
          const stepSpeakAloud = isStepSpeakAloudEnabled('roleplay', step);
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
                    Lượt {sIdx + 1}
                  </span>
                  {sIdx === 0 && (
                    <span className="text-xs font-medium text-slate-500">
                      (Mở đầu)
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
                          steps: swapScenarioSteps(card.steps, sIdx, sIdx - 1),
                        })
                      }
                      aria-label={`Di chuyển lượt ${sIdx + 1} lên`}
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
                          steps: swapScenarioSteps(card.steps, sIdx, sIdx + 1),
                        })
                      }
                      aria-label={`Di chuyển lượt ${sIdx + 1} xuống`}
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
                      aria-label={`Xóa lượt ${sIdx + 1}`}
                      title="Xóa lượt"
                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800">
                  Câu nhân vật nói
                </label>
                <RichTextarea
                  minRows={2}
                  value={step.situation}
                  onChange={(next) => updateStep({ situation: next })}
                  ariaLabel={`Câu nhân vật nói lượt ${sIdx + 1}`}
                  className="mt-1"
                />
              </div>

              {/* Per-step speak-aloud toggle (default ON for roleplay) */}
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
                        onChange={(next) => updateStep({ sampleAnswer: next })}
                        ariaLabel={`Câu trả lời mẫu lượt ${sIdx + 1}`}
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
                        <div key={kpIdx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={kp}
                            onChange={(e) => {
                              const next = [...stepKeyPoints];
                              next[kpIdx] = e.target.value;
                              updateStep({ keyPoints: next });
                            }}
                            placeholder={`Ý cần có ${kpIdx + 1}...`}
                            aria-label={`Ý cần có ${kpIdx + 1} lượt ${sIdx + 1}`}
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

              {/* Choices (2..3) */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-800">
                    Câu trả lời ({step.choices.length}/{MAX_ROLEPLAY_CHOICES})
                  </span>
                  {step.choices.length < MAX_ROLEPLAY_CHOICES && (
                    <button
                      type="button"
                      onClick={() =>
                        updateStep({
                          choices: [
                            ...step.choices,
                            {
                              text: `Câu trả lời ${step.choices.length + 1}`,
                              reply: '',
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
                      <span>Thêm câu trả lời</span>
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
                          Câu trả lời {cIdx + 1}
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
                              aria-label={`Di chuyển câu trả lời ${cIdx + 1} lên`}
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
                              aria-label={`Di chuyển câu trả lời ${cIdx + 1} xuống`}
                              title="Di chuyển xuống"
                              className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {step.choices.length > MIN_ROLEPLAY_CHOICES && (
                            <button
                              type="button"
                              onClick={() =>
                                updateStep({
                                  choices: step.choices.filter(
                                    (_, i) => i !== cIdx,
                                  ),
                                })
                              }
                              aria-label={`Xóa câu trả lời ${cIdx + 1}`}
                              title="Xóa câu trả lời"
                              className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#C8102E] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          Nội dung câu trả lời
                        </label>
                        <RichTextarea
                          minRows={2}
                          value={choice.text}
                          onChange={(next) => updateChoice({ text: next })}
                          ariaLabel={`Nội dung câu trả lời ${cIdx + 1} lượt ${sIdx + 1}`}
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
                            Đi tới lượt…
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
                            className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-sm"
                          >
                            <option value="end">Kết thúc</option>
                            {card.steps.map((_, targetIdx) => {
                              if (targetIdx === sIdx) {
                                if (choice.nextStep !== targetIdx) return null;
                                return (
                                  <option
                                    key={targetIdx}
                                    value={String(targetIdx)}
                                    disabled
                                  >
                                    Lượt {targetIdx + 1} (không thể trỏ chính nó)
                                  </option>
                                );
                              }
                              return (
                                <option key={targetIdx} value={String(targetIdx)}>
                                  Lượt {targetIdx + 1}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          Câu nhân vật đáp lại
                        </label>
                        <RichTextarea
                          minRows={2}
                          value={choice.reply}
                          onChange={(next) => updateChoice({ reply: next })}
                          ariaLabel={`Câu nhân vật đáp lại câu trả lời ${cIdx + 1} lượt ${sIdx + 1}`}
                          className="mt-1"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          Phản hồi kèm cặp (giải thích vì sao)
                        </label>
                        <RichTextarea
                          minRows={2}
                          value={choice.feedback}
                          onChange={(next) => updateChoice({ feedback: next })}
                          ariaLabel={`Phản hồi kèm cặp câu trả lời ${cIdx + 1} lượt ${sIdx + 1}`}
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
}
