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
    id: 'open_question',
    name: 'Câu hỏi mở',
    description: 'Ô trả lời tự luận (tối đa 300 ký tự), gợi ý đáp án và 2–4 tiêu chí tự kiểm tra.',
    badgeText: 'Không chấm điểm',
    createCard: () => ({
      type: 'open_question',
      question: 'Bạn sẽ xử lý tình huống này như thế nào tại quầy?',
      hint: 'Nêu rõ bước chào hỏi, kiểm tra thông tin và hướng giải quyết cho khách hàng.',
      criteria: [
        'Giữ thái độ lịch sự, lắng nghe khách hàng',
        'Kiểm tra đúng thông tin và quy định Trung tâm MM',
      ],
      minChars: 20,
      maxChars: 300,
      bloom: 'ÁP DỤNG',
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        <div className="h-2.5 w-24 rounded bg-[#0068B8]" />
        <div className="h-7 w-full rounded border border-slate-300 bg-white" />
        <div className="flex items-center justify-between">
          <div className="h-1.5 w-12 rounded bg-slate-300" />
          <div className="h-2.5 w-10 rounded bg-[#C8102E]" />
        </div>
      </div>
    ),
  },
  {
    id: 'ordering',
    name: 'Sắp xếp thứ tự',
    description: 'Xếp lại 3–8 bước theo đúng quy trình bằng kéo thả hoặc nút ↑ ↓.',
    badgeText: 'Có chấm điểm',
    createCard: () => ({
      type: 'ordering',
      question:
        'Hãy sắp xếp đúng trình tự kiểm tra và xử lý hàng cận date tại Trung tâm MM:',
      items: [
        'Kiểm tra hạn sử dụng trên kệ theo danh sách đầu ca',
        'Tách riêng sản phẩm đến mốc cận date theo quy định',
        'Ghi nhận số lượng, dán tem nhận diện hoặc chuyển khu xử lý',
        'Báo cáo tổ trưởng ngành hàng xác nhận và cập nhật sổ theo dõi',
      ],
      explain:
        'Thực hiện đúng thứ tự giúp phát hiện sớm hàng cận date, tránh bán nhầm cho khách và đảm bảo ghi nhận tồn kho chính xác tại Trung tâm MM.',
      points: 1,
      bloom: 'ÁP DỤNG',
      partialCredit: true,
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-2">
        <div className="h-2 w-20 rounded bg-[#0068B8]" />
        <div className="flex items-center gap-1.5 rounded border border-slate-200 bg-white px-1.5 py-0.5">
          <div className="h-2.5 w-2.5 rounded-sm bg-[#0068B8]/20" />
          <div className="h-1.5 flex-1 rounded bg-slate-300" />
          <div className="h-2 w-3 rounded bg-slate-200" />
        </div>
        <div className="flex items-center gap-1.5 rounded border border-slate-200 bg-white px-1.5 py-0.5">
          <div className="h-2.5 w-2.5 rounded-sm bg-[#53833A]/30" />
          <div className="h-1.5 flex-1 rounded bg-slate-300" />
          <div className="h-2 w-3 rounded bg-slate-200" />
        </div>
        <div className="flex items-center gap-1.5 rounded border border-slate-200 bg-white px-1.5 py-0.5">
          <div className="h-2.5 w-2.5 rounded-sm bg-[#C8102E]/25" />
          <div className="h-1.5 flex-1 rounded bg-slate-300" />
          <div className="h-2 w-3 rounded bg-slate-200" />
        </div>
      </div>
    ),
  },
  {
    id: 'hotspot',
    name: 'Tìm lỗi trên ảnh',
    description: 'Tải ảnh và đặt 1–6 vùng lỗi hình tròn để học viên chạm tìm trực tiếp.',
    badgeText: 'Có chấm điểm',
    createCard: () => ({
      type: 'hotspot',
      title: 'Hãy tìm các lỗi trưng bày và an toàn trên ảnh tại Trung tâm MM:',
      instruction: 'Chạm trực tiếp vào các vị trí có lỗi trên ảnh (có thể phóng to).',
      image: '',
      zones: [],
      maxWrongTaps: 3,
      points: 1,
      bloom: 'PHÂN TÍCH',
    }),
    renderSchematic: () => (
      <div className="relative flex h-20 w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-100 p-2">
        <div className="h-full w-full rounded bg-slate-200/80" />
        <div className="absolute left-6 top-5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#53833A] bg-[#53833A]/20">
          <div className="h-1.5 w-1.5 rounded-full bg-[#53833A]" />
        </div>
        <div className="absolute right-7 bottom-4 flex h-6 w-6 items-center justify-center rounded-full border-2 border-dashed border-[#C8102E] bg-[#C8102E]/15">
          <div className="h-1.5 w-1.5 rounded-full bg-[#C8102E]" />
        </div>
      </div>
    ),
  },
  {
    id: 'categorize',
    name: 'Phân loại',
    description: 'Kéo thả hoặc chạm xếp 4–10 mục (chữ/ảnh) vào 2–3 nhóm phù hợp.',
    badgeText: 'Có chấm điểm',
    createCard: () => ({
      type: 'categorize',
      question:
        'Hãy phân loại các cách trưng bày và bảo quản hàng hóa tại Trung tâm MM:',
      instruction:
        'Kéo thả mục vào nhóm phù hợp, hoặc chạm chọn mục rồi chạm vào nhóm.',
      groups: ['Đúng chuẩn', 'Sai chuẩn'],
      items: [
        {
          id: 'cat_tpl_1',
          text: 'Xếp hàng hạn sử dụng gần hơn ra phía trước kệ (FEFO)',
          groupIndex: 0,
        },
        {
          id: 'cat_tpl_2',
          text: 'Đặt thùng hàng thực phẩm trực tiếp xuống nền gạch khu kho',
          groupIndex: 1,
        },
        {
          id: 'cat_tpl_3',
          text: 'Gắn bảng giá rõ nét, khớp mã sản phẩm và đơn vị tính',
          groupIndex: 0,
        },
        {
          id: 'cat_tpl_4',
          text: 'Chất hàng vượt quá vạch đỏ giới hạn khí lạnh trong tủ mát',
          groupIndex: 1,
        },
      ],
      explain:
        'Tuân thủ nguyên tắc FEFO, kê hàng cách sàn trên pallet, bảng giá chính xác và không che luồng khí lạnh giúp đảm bảo an toàn thực phẩm và trải nghiệm mua sắm tại Trung tâm MM.',
      points: 1,
      bloom: 'HIỂU',
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col justify-between gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2">
        <div className="flex gap-1">
          <div className="h-2.5 flex-1 rounded bg-white border border-slate-300" />
          <div className="h-2.5 flex-1 rounded bg-white border border-slate-300" />
        </div>
        <div className="grid flex-1 grid-cols-2 gap-1.5">
          <div className="flex flex-col gap-1 rounded border border-t-2 border-slate-200 border-t-[#0068B8] bg-white p-1">
            <div className="h-1.5 w-8 rounded bg-[#0068B8]/40" />
            <div className="h-2 w-full rounded bg-emerald-100" />
          </div>
          <div className="flex flex-col gap-1 rounded border border-t-2 border-slate-200 border-t-[#C8102E] bg-white p-1">
            <div className="h-1.5 w-8 rounded bg-[#C8102E]/40" />
            <div className="h-2 w-full rounded bg-red-100" />
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'numeric',
    name: 'Tính nhanh',
    description:
      'Học viên nhập đáp án số (hiểu dấu chấm/phẩy Việt Nam), hỗ trợ sai số và đơn vị.',
    badgeText: 'Có chấm điểm',
    createCard: () => ({
      type: 'numeric',
      question:
        'Một thùng nước suối tại Trung tâm MM có giá niêm yết 50.000 đ, đang giảm giá 10%. Giá bán sau giảm là bao nhiêu?',
      answer: 45000,
      tolerance: 0,
      toleranceType: 'absolute',
      unit: 'đ',
      stepsExplain:
        '1. Tính số tiền giảm: 50.000 × 10% = 5.000 đ\n2. Giá bán sau giảm: 50.000 − 5.000 = 45.000 đ',
      points: 1,
      bloom: 'ÁP DỤNG',
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        <div className="h-2 w-28 rounded bg-slate-300" />
        <div className="flex items-center gap-1.5">
          <div className="flex h-7 flex-1 items-center rounded border border-[#0068B8]/60 bg-white px-2 text-xs font-bold tabular-nums text-slate-800">
            45.000
          </div>
          <div className="flex h-7 items-center rounded border border-slate-300 bg-slate-100 px-2 text-xs font-semibold text-slate-600">
            đ
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'scenario',
    name: 'Tình huống rẽ nhánh',
    description: 'Tối đa 5 bước xử lý tình huống, mỗi lựa chọn có phản hồi kèm cặp và rẽ nhánh.',
    badgeText: 'Có chấm điểm',
    createCard: () => ({
      type: 'scenario',
      title: 'Xử lý phản ánh chênh lệch giá tại quầy',
      bloom: 'ÁP DỤNG',
      points: 1,
      steps: [
        {
          situation:
            'Khách hàng thắc mắc giá tính tiền tại quầy cao hơn bảng giá trưng bày trên kệ 15.000đ. Bạn phản hồi ngay như thế nào?',
          speakAloud: false,
          choices: [
            {
              text: 'Chào khách, xin lỗi và báo sẽ kiểm tra bảng giá ngay trên kệ.',
              feedback:
                'Đúng. Thái độ bình tĩnh, xin lỗi trước và xác minh thực tế giúp khách yên tâm.',
              level: 'correct',
              nextStep: 1,
            },
            {
              text: 'Nhờ khách đứng sang một bên rồi gọi bộ phận ngành hàng kiểm tra mà chưa giải thích rõ.',
              feedback:
                'Chưa đủ. Việc gọi kiểm tra là cần thiết nhưng thiếu lời chào, lời xin lỗi và thông báo rõ thời gian chờ khiến khách dễ sốt ruột.',
              level: 'wrong',
              nextStep: 1,
            },
            {
              text: 'Giải thích hệ thống thu ngân tại Trung tâm MM luôn chuẩn xác nên có thể khách nhìn nhầm.',
              feedback:
                'Chưa phù hợp. Phủ nhận ngay cảm nhận của khách dễ gây căng thẳng; cần kiểm tra thực tế trước.',
              level: 'wrong',
              nextStep: 'end',
            },
          ],
        },
        {
          situation:
            'Sau khi kiểm tra, đúng là bảng giá khuyến mãi cũ trên kệ chưa được gỡ xuống. Bước tiếp theo bạn nên làm gì?',
          speakAloud: false,
          choices: [
            {
              text: 'Áp dụng giá theo quy định hỗ trợ khách và báo thay tem giá mới ngay.',
              feedback:
                'Đúng. Vừa đảm bảo trải nghiệm cho khách, vừa xử lý tận gốc để không lặp lại với khách sau tại Trung tâm MM.',
              level: 'correct',
              nextStep: 'end',
            },
            {
              text: 'Xử lý xong hóa đơn cho khách hiện tại rồi ghi chú để cuối ca mới gỡ tem giá cũ.',
              feedback:
                'Chưa đủ. Chỉ xử lý cho một khách mà không gỡ tem cũ ngay sẽ tiếp tục phát sinh chênh lệch giá với các khách sau.',
              level: 'wrong',
              nextStep: 'end',
            },
            {
              text: 'Từ chối điều chỉnh hóa đơn vì chương trình khuyến mãi đã hết hạn trên hệ thống.',
              feedback:
                'Chưa phù hợp. Lỗi hiển thị giá thuộc Trung tâm MM nên cần xử lý theo đúng chính sách hỗ trợ khách.',
              level: 'wrong',
              nextStep: 'end',
            },
          ],
        },
      ],
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        <div className="h-3 w-20 rounded bg-[#0068B8]" />
        <div className="flex w-full items-center justify-center gap-2">
          <div className="h-3 w-12 rounded border border-[#53833A] bg-emerald-50" />
          <div className="h-3 w-12 rounded border border-red-300 bg-red-50" />
        </div>
        <div className="h-2.5 w-16 rounded bg-[#C8102E]/85" />
      </div>
    ),
  },
  {
    id: 'roleplay',
    name: 'Đóng vai – hội thoại',
    description: 'Luyện hội thoại dạng chat với nhân vật và luyện nói thành tiếng theo từng lượt.',
    badgeText: 'Có chấm điểm',
    createCard: () => ({
      type: 'roleplay',
      title: 'Tư vấn khách hàng tìm sản phẩm thay thế',
      bloom: 'ÁP DỤNG',
      points: 1,
      character: {
        name: 'Chị Minh Anh',
        role: 'Khách hàng',
        avatar: '',
        avatarColor: '#0068B8',
      },
      steps: [
        {
          situation:
            'Em ơi, chị tìm thùng sữa tươi loại 1 lít mà trên kệ thấy hết hàng rồi. Trung tâm MM còn trong kho không em?',
          speakAloud: true,
          sampleAnswer:
            'Chào chị ạ! Phiền chị nán lại khoảng một phút, em chạy vào quét mã tồn kho để xác nhận giúp chị ngay nhé.',
          keyPoints: [
            'Chào hỏi khách hàng lịch sự, thân thiện',
            'Chủ động nhận kiểm tra tồn kho ngay',
            'Thông báo rõ thời gian chờ dự kiến',
          ],
          choices: [
            {
              text: 'Dạ em chào chị, chị đợi khoảng 1 phút để em kiểm tra tồn kho ngay ạ.',
              reply: 'Ừ, cảm ơn em nhiều nhé, chị đứng đợi ở đây.',
              feedback:
                'Đúng. Chào hỏi lịch sự, chủ động kiểm tra và báo rõ thời gian chờ giúp khách hàng yên tâm.',
              level: 'correct',
              nextStep: 1,
            },
            {
              text: 'Chị đứng đây chờ một lát để em đi hỏi nhân viên kho xem bên trong còn thùng nào không.',
              reply: 'Ừ em xem nhanh giúp chị với nhé, chị hơi vội.',
              feedback:
                'Chưa đủ. Bạn có kiểm tra kho nhưng thiếu lời chào thân thiện và chưa ước lượng thời gian chờ cụ thể cho khách.',
              level: 'wrong',
              nextStep: 1,
            },
            {
              text: 'Trên kệ hết là kho cũng hết rồi chị ơi, khi nào có đợt hàng mới về sẽ châm lên sau.',
              reply: 'Ơ, không kiểm tra giúp chị được sao? Mất công chị ghé quá.',
              feedback:
                'Chưa phù hợp. Không nên từ chối vội khi chưa kiểm tra tồn kho hoặc gợi ý sản phẩm thay thế.',
              level: 'wrong',
              nextStep: 'end',
            },
          ],
        },
        {
          situation:
            'Kho vừa báo tạm hết thùng 1 lít, chỉ còn lốc 180ml cùng hãng và loại 1 lít thương hiệu tương đương. Bạn trả lời chị Minh Anh thế nào?',
          speakAloud: true,
          sampleAnswer:
            'Em rất tiếc, mã thùng 1 lít chị tìm hiện tạm ngưng trên kệ. Mình có thể cân nhắc lốc nhỏ cùng nhãn hoặc dòng 1 lít tương đương đang giảm giá — em mang ra cho chị chọn nha?',
          keyPoints: [
            'Xin lỗi chân thành vì sản phẩm khách cần tạm hết',
            'Đề xuất ít nhất 1–2 phương án thay thế cụ thể tại Trung tâm MM',
            'Hỏi nhu cầu và chủ động hỗ trợ lấy sản phẩm cho khách xem',
          ],
          choices: [
            {
              text: 'Dạ em xin lỗi, loại này tạm hết. Chị xem thử lốc nhỏ cùng hãng hoặc loại 1 lít ưu đãi nhé?',
              reply: 'Hay quá, em lấy cho chị xem loại 1 lít đang ưu đãi nhé. Cảm ơn em!',
              feedback:
                'Đúng. Xin lỗi chân thành, đưa ra phương án thay thế rõ ràng và hỏi nhu cầu của khách.',
              level: 'correct',
              nextStep: 'end',
            },
            {
              text: 'Trong kho báo hết hẳn loại thùng đó rồi chị, chị chịu khó đi sang dãy kệ bên cạnh tự chọn hãng khác giúp em.',
              reply: 'Thôi để chị tự qua xem thử vậy.',
              feedback:
                'Chưa đủ. Cách nói thiếu lời xin lỗi, chưa nêu cụ thể lựa chọn thay thế và để khách tự tìm thay vì chủ động hỗ trợ.',
              level: 'wrong',
              nextStep: 'end',
            },
            {
              text: 'Hôm nay Trung tâm MM hết sạch loại chị cần rồi ạ, phiền chị ngày mai quay lại kiểm tra xem hàng về chưa nhé.',
              reply: 'Hơi bất tiện nhỉ, chị đang cần gấp hôm nay.',
              feedback:
                'Chưa phù hợp. Nên gợi ý sản phẩm tương đương hiện có tại Trung tâm MM thay vì để khách ra về tay không.',
              level: 'wrong',
              nextStep: 'end',
            },
          ],
        },
      ],
    }),
    renderSchematic: () => (
      <div className="flex h-20 w-full flex-col justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        <div className="flex items-center gap-1.5">
          <div className="h-4 w-4 shrink-0 rounded-full bg-[#0068B8]" />
          <div className="h-4 w-20 rounded-xl border border-slate-200 bg-white" />
        </div>
        <div className="flex justify-end">
          <div className="h-4 w-20 rounded-xl bg-[#0068B8]" />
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
