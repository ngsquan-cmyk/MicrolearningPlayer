import { X } from 'lucide-react';
import { LessonCard } from '../../types/lesson';

interface TemplatePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTemplate: (card: LessonCard) => void;
}

interface TemplateOption {
  id: string;
  name: string;
  description: string;
  badgeText: string;
  createCard: () => LessonCard;
  renderSchematic: () => React.ReactNode;
}

const TEMPLATES: TemplateOption[] = [
  {
    id: 'title',
    name: 'Tiêu đề (Mở đầu)',
    description: 'Màn hình mở đầu bài học với ảnh nền và phụ đề.',
    badgeText: 'Không chấm điểm',
    createCard: () => ({
      type: 'title',
      title: 'Tiêu đề bài học',
      subtitle: 'Mô tả ngắn đối tượng học viên',
      image: '',
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col justify-end rounded-lg bg-slate-800 p-2.5">
        <div className="h-2 w-12 rounded bg-white/50 mb-1.5" />
        <div className="h-3 w-28 rounded bg-white" />
        <div className="mt-1.5 h-2 w-20 rounded bg-white/60" />
      </div>
    ),
  },
  {
    id: 'text_image',
    name: 'Chữ + ảnh',
    description: 'Đoạn nội dung ngắn (≤ 60 từ) kèm hình minh họa.',
    badgeText: 'Không chấm điểm',
    createCard: () => ({
      type: 'text_image',
      title: 'Tiêu đề nội dung',
      body: 'Giải thích ngắn gọn ý chính của bài học để học viên dễ nắm bắt trên điện thoại.',
      image: '',
      imagePosition: 'top',
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2">
        <div className="h-8 w-full rounded bg-slate-300" />
        <div className="h-2.5 w-24 rounded bg-[#0068B8]" />
        <div className="h-2 w-full rounded bg-slate-300" />
      </div>
    ),
  },
  {
    id: 'list',
    name: 'Danh sách',
    description: 'Từ 2–6 ý chính kèm biểu tượng trực quan.',
    badgeText: 'Không chấm điểm',
    createCard: () => ({
      type: 'list',
      title: 'Các ý chính cần nhớ',
      items: [
        { icon: 'check-circle', text: 'Ý chính thứ nhất' },
        { icon: 'tag', text: 'Ý chính thứ hai' },
        { icon: 'sparkles', text: 'Ý chính thứ ba' },
      ],
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="h-3.5 w-3.5 rounded bg-[#C8102E]" />
            <div className="h-2 flex-1 rounded bg-slate-300" />
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 'flip',
    name: 'Lật thẻ',
    description: 'Chạm để lật xem mặt trước và mặt sau (1–6 cặp).',
    badgeText: 'Không chấm điểm',
    createCard: () => ({
      type: 'flip',
      title: 'Thuật ngữ cần nhớ',
      items: [
        {
          front: 'Khái niệm mặt trước',
          back: 'Giải thích ngắn gọn ở mặt sau khi học viên chạm vào thẻ.',
        },
      ],
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        <div className="flex h-full flex-1 flex-col justify-center rounded border border-slate-300 bg-white p-2">
          <div className="h-2 w-12 rounded bg-slate-400" />
        </div>
        <div className="flex h-full flex-1 flex-col justify-center rounded bg-[#0068B8] p-2">
          <div className="h-2 w-12 rounded bg-white/80" />
        </div>
      </div>
    ),
  },
  {
    id: 'steps',
    name: 'Các bước (Timeline)',
    description: 'Quy trình theo thứ tự 2–8 bước gồm tên và mô tả.',
    badgeText: 'Không chấm điểm',
    createCard: () => ({
      type: 'steps',
      title: 'Quy trình thực hiện',
      steps: [
        { title: 'Bước 1: Chuẩn bị', description: 'Kiểm tra hàng hóa và tem giá.' },
        { title: 'Bước 2: Thực hiện', description: 'Đặt sản phẩm đúng vị trí quy định.' },
      ],
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        {[1, 2, 3].map((n) => (
          <div key={n} className="flex items-center gap-2">
            <div className="flex h-4 w-4 items-center justify-center rounded bg-[#C8102E] text-[10px] font-bold text-white">
              {n}
            </div>
            <div className="h-2 flex-1 rounded bg-slate-300" />
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 'video',
    name: 'Video MP4',
    description: 'Clip MP4 nội bộ (≤ 3 phút), tùy chọn bắt buộc xem hết.',
    badgeText: 'Không chấm điểm',
    createCard: () => ({
      type: 'video',
      title: 'Video hướng dẫn thực hành',
      src: '',
      poster: '',
      mustWatch: true,
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full items-center justify-center rounded-lg bg-slate-900">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#C8102E]">
          <div className="ml-0.5 h-0 w-0 border-y-[6px] border-l-[10px] border-y-transparent border-l-white" />
        </div>
      </div>
    ),
  },
  {
    id: 'mcq',
    name: 'Trắc nghiệm 1 đáp án',
    description: 'Chọn 1 đáp án đúng trong 2–4 lựa chọn, có giải thích.',
    badgeText: 'Có chấm điểm',
    createCard: () => ({
      type: 'mcq',
      question: 'Nhập nội dung câu hỏi trắc nghiệm?',
      options: ['Đáp án A', 'Đáp án B', 'Đáp án C'],
      answer: 0,
      explain: 'Giải thích lý do chọn đáp án đúng.',
      bloom: 'HIỂU',
      points: 1,
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        <div className="h-2.5 w-28 rounded bg-[#0068B8]" />
        <div className="h-3 w-full rounded border border-[#53833A] bg-emerald-50" />
        <div className="h-3 w-full rounded border border-slate-200 bg-white" />
      </div>
    ),
  },
  {
    id: 'mcq_multi',
    name: 'Nhiều đáp án / Đúng–Sai',
    description: 'Chọn nhiều đáp án đúng hoặc câu hỏi Đúng / Sai.',
    badgeText: 'Có chấm điểm',
    createCard: () => ({
      type: 'mcq_multi',
      variant: 'multi',
      question: 'Chọn các thao tác đúng khi kiểm tra bảng giá?',
      options: ['Kiểm tra mã SKU', 'Để nguyên giá hết hạn', 'Thay tem giá đúng'],
      answers: [0, 2],
      explain: 'Cần đối chiếu đúng mã SKU và thay ngay tem giá mới.',
      bloom: 'HIỂU',
      points: 1,
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        <div className="h-2.5 w-24 rounded bg-[#0068B8]" />
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded bg-[#53833A]" />
          <div className="h-2 flex-1 rounded bg-slate-300" />
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded bg-[#53833A]" />
          <div className="h-2 flex-1 rounded bg-slate-300" />
        </div>
      </div>
    ),
  },
  {
    id: 'summary',
    name: 'Tổng kết',
    description: 'Hiển thị điểm %, Đạt/Chưa đạt, xem lại câu sai và Thoát bài.',
    badgeText: 'Kết thúc bài',
    createCard: () => ({
      type: 'summary',
      passText: 'Chúc mừng!\nBạn đã hoàn thành bài học.',
      failText: 'Bạn chưa đạt mức điểm yêu cầu. Hãy xem lại câu sai nhé.',
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2">
        <div className="text-base font-bold text-[#53833A]">100%</div>
        <div className="h-2 w-20 rounded bg-slate-300" />
        <div className="h-3 w-24 rounded bg-[#C8102E]" />
      </div>
    ),
  },
];

export function TemplatePickerModal({
  isOpen,
  onClose,
  onSelectTemplate,
}: TemplatePickerModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Chọn mẫu thẻ mới"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-xl font-bold text-[#0068B8]">
              Chọn mẫu thẻ mới
            </h2>
            <p className="text-base text-slate-600">
              Chọn một mẫu thẻ bên dưới để thêm vào bài học
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng chọn mẫu"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 overflow-y-auto p-6 sm:grid-cols-2 lg:grid-cols-3">
          {TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                onSelectTemplate(tpl.createCard());
                onClose();
              }}
              className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-[#0068B8] hover:bg-slate-50 cursor-pointer"
            >
              {tpl.renderSchematic()}
              <div className="mt-3">
                <p className="text-base font-bold text-slate-900">{tpl.name}</p>
                <p className="mt-1 text-base leading-snug text-slate-600">
                  {tpl.description}
                </p>
                <p className="mt-2 text-base font-medium text-slate-500">
                  {tpl.badgeText}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
