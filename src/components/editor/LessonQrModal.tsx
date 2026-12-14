import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, QrCode, X } from 'lucide-react';
import { toSingleLineText } from '../../utils/keepTogether';

interface LessonQrModalProps {
  isOpen: boolean;
  lessonId: string;
  lessonTitle: string;
  onClose: () => void;
}

const STORAGE_KEY_PREFIX = 'mm_lesson_share_url_';

function loadSavedLessonUrl(lessonId: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${lessonId}`) ?? '';
  } catch {
    return '';
  }
}

function saveLessonUrl(lessonId: string, url: string): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `${STORAGE_KEY_PREFIX}${lessonId}`;
    if (url.trim()) {
      window.localStorage.setItem(key, url.trim());
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function generateQrPosterPngDataUrl(
  targetUrl: string,
  lessonTitle?: string,
): Promise<string> {
  const trimmedUrl = targetUrl.trim();
  if (!trimmedUrl) {
    throw new Error('Vui lòng nhập link bài học để tạo mã QR.');
  }

  const qrSize = 840;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, trimmedUrl, {
    width: qrSize,
    margin: 3,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });

  const cleanTitle = toSingleLineText(lessonTitle ?? '').trim();
  const posterWidth = 1000;
  const paddingTop = 64;
  const footerHeight = cleanTitle ? 160 : 96;
  const posterHeight = paddingTop + qrSize + footerHeight;

  const posterCanvas = document.createElement('canvas');
  posterCanvas.width = posterWidth;
  posterCanvas.height = posterHeight;
  const ctx = posterCanvas.getContext('2d');
  if (!ctx) {
    return qrCanvas.toDataURL('image/png');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, posterWidth, posterHeight);

  const qrX = Math.round((posterWidth - qrSize) / 2);
  ctx.drawImage(qrCanvas, qrX, paddingTop, qrSize, qrSize);

  if (cleanTitle) {
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 34px "Be Vietnam Pro", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxTextWidth = posterWidth - 120;
    let displayTitle = cleanTitle;
    while (
      displayTitle.length > 6 &&
      ctx.measureText(displayTitle).width > maxTextWidth
    ) {
      displayTitle = `${displayTitle.slice(0, -2)}…`;
    }
    ctx.fillText(displayTitle, posterWidth / 2, paddingTop + qrSize + 44);

    ctx.fillStyle = '#475569';
    ctx.font = '500 24px "Be Vietnam Pro", system-ui, -apple-system, sans-serif';
    ctx.fillText(
      'Quét mã QR bằng camera điện thoại để mở bài học',
      posterWidth / 2,
      paddingTop + qrSize + 102,
    );
  } else {
    ctx.fillStyle = '#475569';
    ctx.font = '500 26px "Be Vietnam Pro", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'Quét mã QR để mở bài học',
      posterWidth / 2,
      paddingTop + qrSize + 46,
    );
  }

  return posterCanvas.toDataURL('image/png');
}

export function LessonQrModal({
  isOpen,
  lessonId,
  lessonTitle,
  onClose,
}: LessonQrModalProps) {
  const [lessonUrl, setLessonUrl] = useState<string>(() =>
    loadSavedLessonUrl(lessonId),
  );
  const [qrPngUrl, setQrPngUrl] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLessonUrl(loadSavedLessonUrl(lessonId));
    setErrorMsg(null);
  }, [isOpen, lessonId]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = lessonUrl.trim();
    if (!trimmed) {
      setQrPngUrl('');
      setErrorMsg(null);
      return;
    }
    let cancelled = false;
    void generateQrPosterPngDataUrl(trimmed, lessonTitle)
      .then((dataUrl) => {
        if (!cancelled) {
          setQrPngUrl(dataUrl);
          setErrorMsg(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setQrPngUrl('');
          setErrorMsg(
            err instanceof Error ? err.message : 'Không thể tạo mã QR.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, lessonUrl, lessonTitle]);

  if (!isOpen) return null;

  const safeFileId =
    (lessonId || 'bai_hoc')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'bai_hoc';

  const handleDownloadPng = () => {
    if (!qrPngUrl) return;
    const a = document.createElement('a');
    a.href = qrPngUrl;
    a.download = `${safeFileId}_QR.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tạo mã QR cho link bài học"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <QrCode className="h-5 w-5 text-[#0068B8]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Tạo mã QR bài học
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          <div>
            <label
              htmlFor="lesson-qr-url-input"
              className="block text-base font-semibold text-slate-900"
            >
              Link bài học
            </label>
            <input
              id="lesson-qr-url-input"
              type="url"
              value={lessonUrl}
              onChange={(e) => {
                const next = e.target.value;
                setLessonUrl(next);
                saveLessonUrl(lessonId, next);
              }}
              placeholder="Dán link bài học (https://...)"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 focus:border-[#0068B8] focus:outline-none"
            />
            <p className="mt-1.5 text-sm text-slate-500">
              Mã QR được tạo trực tiếp trên trình duyệt, không gửi dữ liệu ra ngoài.
            </p>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-[#C8102E]"
            >
              {errorMsg}
            </p>
          )}

          {qrPngUrl ? (
            <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4">
              <img
                src={qrPngUrl}
                alt={`Mã QR cho ${toSingleLineText(lessonTitle) || 'bài học'}`}
                className="h-60 w-60 rounded-lg border border-slate-200 bg-white object-contain p-1 shadow-sm"
              />
              <p className="mt-2.5 text-xs text-slate-500">
                Ảnh PNG độ phân giải cao (1000px), sẵn sàng in poster.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
              <QrCode className="h-10 w-10 text-slate-400" aria-hidden="true" />
              <p className="mt-2 text-sm text-slate-500">
                Dán link bài học vào ô trên để xem và tải mã QR dạng ảnh PNG.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={!qrPngUrl}
            onClick={handleDownloadPng}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2 text-base font-semibold ${
              qrPngUrl
                ? 'bg-[#C8102E] text-white hover:opacity-95 cursor-pointer'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Download className="h-5 w-5" aria-hidden="true" />
            <span>Tải ảnh PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
