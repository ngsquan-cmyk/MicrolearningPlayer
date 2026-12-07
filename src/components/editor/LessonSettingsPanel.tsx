import { ExternalLink } from 'lucide-react';
import {
  FontSizePreset,
  HtmlAttemptRecord,
  LessonContent,
  MediaAssetMeta,
} from '../../types/lesson';
import { calculateTotalPackageBytes } from '../../utils/scormExporter';
import { formatFileSize } from '../../utils/mediaProcessor';
import { FONT_SIZE_OPTIONS } from '../../utils/fontSize';
import {
  buildFilledGoogleFormUrl,
  formatLocalDateTime,
  formatLocalYyyyMmDd,
  generateVerificationCode,
  inspectGoogleFormUrl,
} from '../../utils/htmlResultStorage';
import { RichTextarea } from './RichTextarea';

interface LessonSettingsPanelProps {
  lesson: LessonContent;
  assetMetas: Record<string, MediaAssetMeta>;
  onChange: (nextLesson: LessonContent) => void;
}

export function LessonSettingsPanel({
  lesson,
  assetMetas,
  onChange,
}: LessonSettingsPanelProps) {
  const hasTest = lesson.cards.some(
    (c) =>
      !c.hidden &&
      (c.type === 'mcq' ||
        c.type === 'mcq_multi' ||
        c.type === 'ordering' ||
        c.type === 'hotspot' ||
        c.type === 'categorize' ||
        c.type === 'numeric' ||
        c.type === 'scenario' ||
        c.type === 'roleplay'),
  );
  const totalBytes = calculateTotalPackageBytes(lesson.cards, assetMetas);
  const maxMB = lesson.settings?.maxPackageMB ?? 50;
  const overLimit = totalBytes > maxMB * 1024 * 1024;
  const rawGoogleFormUrl = (lesson.settings?.googleFormUrl ?? '').trim();
  const googleFormInspection = inspectGoogleFormUrl(
    lesson.settings?.googleFormUrl,
  );
  const googleFormError = googleFormInspection.error;
  const canTestGoogleForm = Boolean(rawGoogleFormUrl) && !googleFormError;

  const handleTestGoogleFormLink = () => {
    if (!canTestGoogleForm) return;
    const now = new Date();
    const todayIso = formatLocalYyyyMmDd(now);
    const lessonId = lesson.id.trim() || 'MM-TEST-001';
    const lessonTitle = lesson.title.trim() || 'Bài học mẫu';
    const sampleCode = generateVerificationCode(
      '00000000',
      lessonId,
      85,
      todayIso,
    );
    const sampleAttempt: HtmlAttemptRecord = {
      lessonId,
      learnerName: 'TEST – Nhân viên mẫu',
      employeeId: '00000000',
      scorePercent: 85,
      earnedPoints: 4,
      totalPoints: 5,
      passed: true,
      completedAtIso: todayIso,
      completedAtDisplay: formatLocalDateTime(now),
      verificationCode: sampleCode,
      answers: {},
      mcqOrders: {},
      openAnswers: {
        0: {
          response: 'Câu trả lời mở mẫu của nhân viên kiểm thử.',
          submitted: true,
        },
      },
    };
    const testUrl = buildFilledGoogleFormUrl(
      rawGoogleFormUrl,
      sampleAttempt,
      lessonTitle,
    );
    window.open(testUrl, '_blank', 'noopener');
  };

  const updateSettings = (
    patch: Partial<LessonContent['settings']>,
  ) => {
    onChange({
      ...lesson,
      settings: {
        ...lesson.settings,
        ...patch,
      },
    });
  };

  const updateTheme = (patch: Partial<NonNullable<LessonContent['theme']>>) => {
    onChange({
      ...lesson,
      theme: {
        primary: lesson.theme?.primary || '#C8102E',
        accent: lesson.theme?.accent || '#0068B8',
        ...patch,
      },
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-base font-semibold text-slate-900">
          Loại bài học (tự nhận diện)
        </p>
        <p className="mt-1 text-base text-[#0068B8] font-medium">
          {hasTest
            ? 'Bài có kiểm tra (gửi passed/failed + điểm số)'
            : 'Bài hoàn thành (không có câu hỏi, gửi completed khi xem hết)'}
        </p>
      </div>

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Tên bài học
        </label>
        <input
          type="text"
          value={lesson.title}
          onChange={(e) => onChange({ ...lesson, title: e.target.value })}
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 focus:border-[#0068B8] focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-base font-semibold text-slate-900">
            Mã bài (ID)
          </label>
          <input
            type="text"
            value={lesson.id}
            onChange={(e) => onChange({ ...lesson, id: e.target.value })}
            placeholder="MM-KM-001"
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 focus:border-[#0068B8] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-base font-semibold text-slate-900">
            Thời lượng dự kiến (phút)
          </label>
          <input
            type="number"
            min={1}
            max={120}
            value={lesson.estimatedMinutes ?? 4}
            onChange={(e) =>
              onChange({
                ...lesson,
                estimatedMinutes: Math.max(1, Number(e.target.value) || 1),
              })
            }
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 tabular-nums focus:border-[#0068B8] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-base font-semibold text-slate-900">
          Mô tả bài học
        </label>
        <RichTextarea
          minRows={2}
          showToolbar={false}
          value={lesson.description ?? ''}
          onChange={(next) => onChange({ ...lesson, description: next })}
          className="mt-1.5"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-base font-semibold text-slate-900">
            Điểm đạt (%)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            value={lesson.settings?.passScore ?? 80}
            onChange={(e) =>
              updateSettings({
                passScore: Math.max(
                  0,
                  Math.min(100, Number(e.target.value) || 0),
                ),
              })
            }
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 tabular-nums focus:border-[#0068B8] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-base font-semibold text-slate-900">
            Cỡ chữ mặc định
          </label>
          <select
            value={lesson.settings?.defaultFontSize ?? 'md'}
            onChange={(e) =>
              updateSettings({
                defaultFontSize: e.target.value as FontSizePreset,
              })
            }
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 focus:border-[#0068B8] focus:outline-none"
          >
            {FONT_SIZE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} ({opt.px}px)
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-200 pt-4">
        <label className="flex min-h-[44px] items-center justify-between gap-3 cursor-pointer">
          <span className="text-base font-medium text-slate-800">
            Xáo trộn đáp án trắc nghiệm
          </span>
          <input
            type="checkbox"
            checked={Boolean(lesson.settings?.shuffle)}
            onChange={(e) => updateSettings({ shuffle: e.target.checked })}
            className="h-5 w-5 accent-[#C8102E] cursor-pointer"
          />
        </label>

        <label className="flex min-h-[44px] items-center justify-between gap-3 cursor-pointer">
          <span className="text-base font-medium text-slate-800">
            Cho phép tua tự do giữa các thẻ
          </span>
          <input
            type="checkbox"
            checked={Boolean(lesson.settings?.freeNav)}
            onChange={(e) => updateSettings({ freeNav: e.target.checked })}
            className="h-5 w-5 accent-[#C8102E] cursor-pointer"
          />
        </label>

        <label className="flex min-h-[44px] items-center justify-between gap-3 cursor-pointer">
          <span className="text-base font-medium text-slate-800">
            Bắt buộc xem hết video (mặc định)
          </span>
          <input
            type="checkbox"
            checked={Boolean(lesson.settings?.mustWatchVideo)}
            onChange={(e) => updateSettings({ mustWatchVideo: e.target.checked })}
            className="h-5 w-5 accent-[#C8102E] cursor-pointer"
          />
        </label>

        <label className="flex min-h-[44px] items-center justify-between gap-3 cursor-pointer">
          <span className="text-base font-medium text-slate-800">
            Hiện dòng nhắc học ngoài eLearning
          </span>
          <input
            type="checkbox"
            checked={Boolean(lesson.settings?.showOfflineNotice)}
            onChange={(e) =>
              updateSettings({ showOfflineNotice: e.target.checked })
            }
            className="h-5 w-5 accent-[#C8102E] cursor-pointer"
          />
        </label>
      </div>

      {/* Google Form pre-filled link for standalone HTML export */}
      <div className="border-t border-slate-200 pt-4">
        <label className="block text-base font-semibold text-slate-900">
          Link Google Form ghi nhận (link điền sẵn)
        </label>
        <div className="mt-1.5 flex items-stretch gap-2">
          <input
            type="url"
            value={lesson.settings?.googleFormUrl ?? ''}
            onChange={(e) =>
              updateSettings({ googleFormUrl: e.target.value })
            }
            placeholder="https://docs.google.com/forms/d/e/.../viewform?usp=pp_url&..."
            className={`min-h-[44px] min-w-0 flex-1 rounded-xl border bg-white px-3.5 py-2 text-base text-slate-900 focus:outline-none ${
              googleFormError
                ? 'border-[#C8102E] focus:border-[#C8102E]'
                : 'border-slate-300 focus:border-[#0068B8]'
            }`}
          />
          <button
            type="button"
            onClick={handleTestGoogleFormLink}
            disabled={!canTestGoogleForm}
            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-base font-semibold whitespace-nowrap transition-colors ${
              canTestGoogleForm
                ? 'border-[#0068B8] bg-white text-[#0068B8] hover:bg-blue-50 cursor-pointer'
                : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Thử link</span>
          </button>
        </div>
        <p className="mt-1.5 text-base leading-relaxed text-slate-600">
          Dùng chữ giữ chỗ {'{{HOTEN}}'} {'{{MANV}}'} {'{{MABAI}}'} {'{{TENBAI}}'} {'{{DIEM}}'} {'{{KETQUA}}'} {'{{NGAY}}'} {'{{MA}}'} {'{{TRALOI}}'}
        </p>
        {rawGoogleFormUrl && googleFormInspection.entries.length > 0 && (
          <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-sm font-semibold text-slate-800">
              Các ô entry.xxx đã đọc được ({googleFormInspection.entries.length}):
            </p>
            <ul className="mt-1.5 flex flex-col gap-1.5">
              {googleFormInspection.entries.map((entry, idx) => (
                <li
                  key={`${entry.entryKey}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-sm"
                >
                  <span className="font-mono font-medium text-slate-700">
                    {entry.entryKey}
                  </span>
                  {entry.status === 'valid' && (
                    <span className="font-medium text-[#53833A] break-all">
                      ✓ {entry.rawValue} (hợp lệ)
                    </span>
                  )}
                  {entry.status === 'unrecognized' && (
                    <span className="font-medium text-amber-700 break-all">
                      ⚠ {entry.rawValue} (không nhận ra)
                    </span>
                  )}
                  {entry.status === 'empty' && (
                    <span className="text-slate-500">trống</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {googleFormError && (
          <p
            role="alert"
            className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-base font-medium text-[#C8102E]"
          >
            {googleFormError}
          </p>
        )}
      </div>

      {/* Package size monitor (E-05b / E-06) */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-base font-semibold text-slate-900">
            Tổng dung lượng gói
          </span>
          <span
            className={`text-base font-bold tabular-nums ${
              overLimit ? 'text-[#C8102E]' : 'text-[#53833A]'
            }`}
          >
            {formatFileSize(totalBytes)} / {maxMB} MB
          </span>
        </div>
      </div>

      {/* Theme Colors */}
      <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-4">
        <div>
          <label className="block text-base font-semibold text-slate-900">
            Màu chính
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              type="color"
              value={lesson.theme?.primary || '#C8102E'}
              onChange={(e) => updateTheme({ primary: e.target.value })}
              className="h-11 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
            />
            <span className="text-base font-medium text-slate-700">
              {lesson.theme?.primary || '#C8102E'}
            </span>
          </div>
        </div>

        <div>
          <label className="block text-base font-semibold text-slate-900">
            Màu tiêu đề
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              type="color"
              value={lesson.theme?.accent || '#0068B8'}
              onChange={(e) => updateTheme({ accent: e.target.value })}
              className="h-11 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
            />
            <span className="text-base font-medium text-slate-700">
              {lesson.theme?.accent || '#0068B8'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
