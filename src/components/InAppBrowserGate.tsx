import { ExternalLink, Smartphone } from 'lucide-react';
import {
  buildAndroidChromeIntentUrl,
  detectInAppBrowser,
} from '../utils/inAppBrowser';
import { applyKeepTogether, toSingleLineText } from '../utils/keepTogether';

interface InAppBrowserGateProps {
  lessonTitle?: string;
  primaryColor?: string;
  accentColor?: string;
  onContinueInApp: () => void;
}

export function InAppBrowserGate({
  lessonTitle,
  primaryColor = '#C8102E',
  accentColor = '#0068B8',
  onContinueInApp,
}: InAppBrowserGateProps) {
  const uaInfo = detectInAppBrowser();
  const currentUrl =
    typeof window !== 'undefined' ? window.location.href : '';
  const chromeIntentUrl = buildAndroidChromeIntentUrl(currentUrl, {
    includeFallback: true,
  });

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#F5F6F8] p-4 sm:p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="mb-4 flex items-center gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-50"
            style={{ color: primaryColor }}
          >
            <Smartphone className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            {lessonTitle?.trim() && (
              <p className="truncate text-sm font-medium text-slate-500">
                {applyKeepTogether(toSingleLineText(lessonTitle))}
              </p>
            )}
            <h1
              className="text-xl font-bold leading-snug"
              style={{ color: accentColor }}
            >
              Để học tốt nhất, hãy mở bài bằng trình duyệt
            </h1>
          </div>
        </div>

        <p className="text-base leading-relaxed text-slate-700">
          Trình duyệt trong {uaInfo.appName || 'ứng dụng'} có thể chặn xoay ngang toàn màn hình khi xem video hướng dẫn.
        </p>

        {uaInfo.isAndroid && chromeIntentUrl ? (
          <div className="mt-6 flex flex-col gap-3">
            <a
              href={chromeIntentUrl}
              className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-center text-base font-bold tracking-wide text-white shadow-sm transition-transform active:scale-[0.99] cursor-pointer"
              style={{ backgroundColor: primaryColor }}
            >
              <ExternalLink className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>MỞ BẰNG CHROME</span>
            </a>
            <p className="text-center text-sm text-slate-500">
              Hoặc bấm <strong>⋮</strong> ở góc phải màn hình → chọn{' '}
              <strong>Mở bằng trình duyệt</strong>.
            </p>
          </div>
        ) : (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
            {/* Minh họa SVG vẽ tại chỗ, không gọi ảnh ngoài */}
            <div className="flex justify-center">
              <svg
                viewBox="0 0 260 118"
                className="h-28 w-full max-w-[260px]"
                role="img"
                aria-label="Hướng dẫn bấm nút ba chấm rồi chọn Mở bằng trình duyệt"
              >
                {/* Khung đầu điện thoại minh họa */}
                <rect
                  x="10"
                  y="8"
                  width="240"
                  height="102"
                  rx="14"
                  fill="#FFFFFF"
                  stroke="#CBD5E1"
                  strokeWidth="2"
                />
                {/* Thanh trên cùng giả lập trong app */}
                <rect
                  x="10"
                  y="8"
                  width="240"
                  height="32"
                  rx="14"
                  fill="#F1F5F9"
                />
                <rect x="10" y="26" width="240" height="14" fill="#F1F5F9" />
                <text
                  x="26"
                  y="29"
                  fontSize="12"
                  fontWeight="600"
                  fill="#475569"
                  fontFamily="sans-serif"
                >
                  Bài học
                </text>

                {/* Vòng tròn đỏ nổi bật quanh biểu tượng ba chấm ⋮ */}
                <circle
                  cx="228"
                  cy="24"
                  r="13"
                  fill="#FEE2E2"
                  stroke="#C8102E"
                  strokeWidth="2"
                />
                <circle cx="228" cy="18" r="2" fill="#C8102E" />
                <circle cx="228" cy="24" r="2" fill="#C8102E" />
                <circle cx="228" cy="30" r="2" fill="#C8102E" />

                {/* Mũi tên chỉ từ menu xuống mục Mở bằng trình duyệt */}
                <path
                  d="M228 40 L228 50 L206 58"
                  fill="none"
                  stroke="#C8102E"
                  strokeWidth="2"
                  strokeLinecap="round"
                />

                {/* Hộp menu giả lập */}
                <rect
                  x="62"
                  y="52"
                  width="174"
                  height="44"
                  rx="10"
                  fill="#FFFFFF"
                  stroke="#0068B8"
                  strokeWidth="2"
                />
                {/* Biểu tượng la bàn / trình duyệt */}
                <circle
                  cx="84"
                  cy="74"
                  r="11"
                  fill="#EFF6FF"
                  stroke="#0068B8"
                  strokeWidth="1.8"
                />
                <polygon
                  points="89,69 85,76 79,79 83,72"
                  fill="#0068B8"
                />
                <text
                  x="102"
                  y="78"
                  fontSize="12.5"
                  fontWeight="700"
                  fill="#0F172A"
                  fontFamily="sans-serif"
                >
                  Mở bằng trình duyệt
                </text>
              </svg>
            </div>
            <p className="mt-2 text-center text-base font-semibold text-slate-900">
              Bấm ⋮ → Mở bằng trình duyệt
            </p>
          </div>
        )}

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={onContinueInApp}
            className="inline-flex min-h-[44px] items-center justify-center px-3 py-2 text-sm font-medium text-slate-500 underline decoration-slate-300 underline-offset-4 hover:text-slate-700 cursor-pointer"
          >
            Tiếp tục học trong Zalo
          </button>
        </div>
      </div>
    </div>
  );
}
