import { Film, X } from 'lucide-react';

interface VideoGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function VideoGuideModal({ isOpen, onClose }: VideoGuideModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Hướng dẫn nén video (Phụ lục C)"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Film className="h-6 w-6 text-[#C8102E]" aria-hidden="true" />
            <h2 className="text-xl font-bold text-[#0068B8]">
              Hướng dẫn nén video (Phụ lục C)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hướng dẫn"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto p-6 text-base leading-relaxed text-slate-800">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-bold text-slate-900">Thông số chuẩn khi nén MP4</p>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li>Định dạng tệp: MP4 (Video codec H.264, Audio codec AAC).</li>
              <li>Độ phân giải khuyên dùng: 720p (1280 × 720) để nhẹ và rõ trên điện thoại.</li>
              <li>Thời lượng mỗi clip: tối đa 3 phút.</li>
              <li>Dung lượng: dưới 30 MB/clip; tổng gói SCORM mặc định không quá 50 MB.</li>
            </ul>
          </div>

          <div>
            <p className="font-bold text-slate-900">Cách 1: Dùng phần mềm miễn phí HandBrake</p>
            <ol className="mt-1.5 list-decimal pl-5 space-y-1">
              <li>Mở video gốc trong HandBrake, chọn Preset: <strong>Fast 720p30</strong>.</li>
              <li>Ở thẻ Summary, chọn Format: <strong>MP4</strong> và bật <strong>Web Optimized</strong>.</li>
              <li>Ở thẻ Video, chọn Codec: <strong>H.264 (x264)</strong>, Quality RF từ 23 đến 26.</li>
              <li>Bấm <strong>Start Encode</strong> để lưu ra tệp .mp4 mới.</li>
            </ol>
          </div>

          <div>
            <p className="font-bold text-slate-900">Cách 2: Dùng dòng lệnh FFmpeg</p>
            <pre className="mt-1.5 overflow-x-auto rounded-xl bg-slate-900 p-3.5 text-base text-slate-100">
              ffmpeg -i input.mp4 -vf scale=-2:720 -c:v libx264 -crf 24 -c:a aac -b:a 128k -movflags +faststart output.mp4
            </pre>
          </div>
        </div>

        <div className="border-t border-slate-200 px-6 py-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[100px] items-center justify-center rounded-xl bg-[#C8102E] px-5 py-2.5 text-base font-semibold text-white cursor-pointer"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
