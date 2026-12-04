# MM Micro-Learning — Trình soạn & Player bài học vi mô

Ứng dụng soạn thảo bài học vi mô (Micro-learning) và đóng gói chạy trên LMS (**SCORM 1.2**) hoặc chạy độc lập ngoài eLearning (**Xuất HTML**).

---

## 1. Các lệnh phát triển & đóng gói mẫu

- Cài đặt thư viện: `npm install`
- Chạy môi trường phát triển: `npm run dev`
- Kiểm tra kiểu TypeScript & lint: `npm run lint`
- Đóng gói bài học mẫu (`public/content.json`) thành SCORM 1.2 zip: `npm run package`

---

## 2. Xuất HTML (học ngoài eLearning) & Google Form ghi nhận

Trong **Trình soạn bài → Cài đặt bài**, mục **Link Google Form ghi nhận (link điền sẵn)** (không bắt buộc) cho phép gắn link Google Form dạng điền sẵn (*Get pre-filled link*).

### Cách tạo link điền sẵn từ Google Form
1. Mở Google Form dành cho quản lý / LOD, tạo các câu hỏi tương ứng (ví dụ: Họ tên, Mã NV, Mã bài, Tên bài, Điểm, Kết quả, Ngày học, Mã xác nhận).
2. Nhấn menu `⋮` → **Nhận đường liên kết được điền sẵn** (*Get pre-filled link*).
3. Điền tạm các chữ giữ chỗ vào từng ô tương ứng trên form:
   - `{{HOTEN}}` — Họ và tên học viên
   - `{{MANV}}` — Mã nhân viên (viết hoa)
   - `{{MABAI}}` — Mã bài học (`lesson.id`)
   - `{{TENBAI}}` — Tên bài học (`lesson.title`)
   - `{{DIEM}}` — Điểm phần trăm làm tròn xuống (chỉ gồm số, ví dụ `80`)
   - `{{KETQUA}}` — Kết quả (`Đạt` hoặc `Chưa đạt`)
   - `{{NGAY}}` — Ngày hoàn thành theo định dạng `yyyy-mm-dd` (ví dụ `2026-12-02`)
   - `{{MA}}` — Mã xác nhận 6 ký tự
4. Nhấn **Nhận đường liên kết** → **Sao chép đường liên kết**, rồi dán vào ô **Link Google Form ghi nhận** trong **Cài đặt bài** (hỗ trợ cả dạng đã mã hóa `%7B%7B...%7D%7D` từ Google Form lẫn `{{...}}`). Có thể nhấn nút **Thử link** để kiểm tra mở form với dữ liệu mẫu.

### Quy tắc kiểm tra link & đóng gói Xuất HTML
- Link không bắt buộc nhập; nếu có nhập, link phải bắt đầu bằng `https://docs.google.com/forms/` và chứa ít nhất `{{MANV}}` và `{{MA}}` (sau khi chuẩn hóa `%7B%7B`/`%7D%7D`).
- Bấm **Xuất HTML** để xem trước dung lượng dự kiến (cảnh báo vàng nếu `> 20 MB`) và tải xuống **một tệp duy nhất `[id]_offline.html`** (đã nhúng sẵn `window.COURSE` và toàn bộ ảnh/video dạng base64). Lưu ý chỉ xuất được trên bản đã build (như Vercel), không xuất được từ bản xem thử dev.

### Trải nghiệm của học viên với bản Xuất HTML
- Đầu bài luôn hiển thị dải nhắc nhỏ: *"Bản học ngoài eLearning – kết quả không được ghi nhận tự động"*.
- Khi mở tệp `[id]_offline.html` lần đầu, học viên nhập **Họ và tên** và **Mã nhân viên** trước khi vào thẻ 1.
- Nếu thoát giữa bài và mở lại, hệ thống không hỏi lại tên mà hỏi **Tiếp tục / Học lại từ đầu** (khôi phục thẻ đang học, đáp án, thứ tự đáp án và giây video).
- Khi đến thẻ **Tổng kết**, hệ thống tính điểm, sinh **Mã xác nhận 6 ký tự** và lưu kết quả + đáp án + trạng thái gửi form vào `localStorage` theo mã bài; đóng tab mở lại sẽ khôi phục thẳng về thẻ Tổng kết cùng nút **Gửi kết quả cho quản lý**, **Sao chép kết quả** (dán Zalo), **Xem lại câu sai** và nút **Làm lại**.

---

## 3. Thuật toán sinh Mã xác nhận (`MA`) & Kiểm tra trên Google Sheets

### Đặc tả thuật toán
- **Bộ ký tự (32 ký tự, bỏ các ký tự dễ nhầm `O`, `0`, `I`, `1`)**:
  `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`
- **Chuỗi bí mật cố định (`VERIFICATION_SECRET`)**:
  `MMVN-LOD-2026-MICRO`
- **Chuỗi đầu vào (`payload`)**:
  `MANV|MABAI|DIEM|NGAY|MMVN-LOD-2026-MICRO`
  Trong đó:
  - `MANV`: mã nhân viên đã cắt khoảng trắng 2 đầu và viết HOA (`trim().toUpperCase()`).
  - `MABAI`: `lesson.id.trim()`.
  - `DIEM`: số nguyên phần trăm đã làm tròn xuống (`Math.floor(scorePercent)`), không kèm dấu `%`.
  - `NGAY`: ngày hoàn thành theo giờ địa phương định dạng `yyyy-mm-dd`.
- **Hàm băm (Pure JS, chạy đồng nhất trên cả trình duyệt `file://` và Google Apps Script V8)**:
  - Dùng hai lần FNV-1a 32-bit kèm Murmur3 avalanche mixing:
    - `h1 = fnv1a32(payload, 0x811c9dc5)` → lấy 3 nhóm 5-bit thấp (`(h1 >>> (i * 5)) & 31` với `i = 0, 1, 2`) để tra 3 ký tự đầu từ `ALPHABET`.
    - `h2 = fnv1a32(payload + "|2", 0x9e3779b9)` → lấy 3 nhóm 5-bit thấp (`(h2 >>> (i * 5)) & 31` với `i = 0, 1, 2`) để tra 3 ký tự cuối từ `ALPHABET`.
  - Kết quả là chuỗi **6 ký tự in hoa + số** duy nhất cho bộ `(MANV, MABAI, DIEM, NGAY)`.

### Code Google Apps Script cho LOD dán vào Google Sheets

Mở Google Sheets nhận dữ liệu từ Google Form → **Tiện ích mở rộng (Extensions) → Apps Script**, dán đoạn mã sau và lưu lại:

```javascript
var MM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
var MM_SECRET = 'MMVN-LOD-2026-MICRO';

function mmFnv1a32_(str, seed) {
  var h = seed >>> 0;
  for (var i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

function mmNormalizeDate_(ngay) {
  if (Object.prototype.toString.call(ngay) === '[object Date]' && !isNaN(ngay.getTime())) {
    return Utilities.formatDate(ngay, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(ngay || '').trim();
}

function mmNormalizeScore_(diem) {
  if (typeof diem === 'number') {
    // Nếu cột Sheets định dạng phần trăm (0.8 cho 80%), cần chuyển về thang 0-100 trước khi truyền vào công thức
    return String(Math.floor(diem));
  }
  return String(Math.floor(Number(String(diem || '0').replace('%', '').trim())));
}

/**
 * Sinh mã xác nhận 6 ký tự chuẩn MM để đối chiếu với cột Mã xác nhận từ học viên.
 *
 * @param {string} manv Mã nhân viên (ô MANV)
 * @param {string} mabai Mã bài học (ô MABAI)
 * @param {number|string} diem Điểm số 0-100 (ô DIEM)
 * @param {Date|string} ngay Ngày hoàn thành yyyy-mm-dd (ô NGAY)
 * @return {string} Mã xác nhận 6 ký tự
 * @customfunction
 */
function MM_TAO_MA(manv, mabai, diem, ngay) {
  var emp = String(manv || '').trim().toUpperCase();
  var lesson = String(mabai || '').trim();
  var score = mmNormalizeScore_(diem);
  var dateStr = mmNormalizeDate_(ngay);
  var payload = emp + '|' + lesson + '|' + score + '|' + dateStr + '|' + MM_SECRET;

  var h1 = mmFnv1a32_(payload, 0x811c9dc5);
  var h2 = mmFnv1a32_(payload + '|2', 0x9e3779b9);

  var code = '';
  for (var i = 0; i < 3; i++) {
    code += MM_ALPHABET.charAt((h1 >>> (i * 5)) & 31);
  }
  for (var j = 0; j < 3; j++) {
    code += MM_ALPHABET.charAt((h2 >>> (j * 5)) & 31);
  }
  return code;
}

/**
 * Kiểm tra mã xác nhận học viên gửi lên có hợp lệ hay không.
 *
 * @param {string} maGuiLen Mã xác nhận học viên gửi trong Google Form
 * @param {string} manv Mã nhân viên
 * @param {string} mabai Mã bài học
 * @param {number|string} diem Điểm số (0-100)
 * @param {Date|string} ngay Ngày hoàn thành (yyyy-mm-dd)
 * @return {string} "HỢP LỆ" hoặc "KHÔNG KHỚP"
 * @customfunction
 */
function MM_KIEMTRA_MA(maGuiLen, manv, mabai, diem, ngay) {
  var expected = MM_TAO_MA(manv, mabai, diem, ngay);
  var actual = String(maGuiLen || '').trim().toUpperCase();
  return actual === expected ? 'HỢP LỆ' : 'KHÔNG KHỚP';
}
```

### Cách dùng công thức trong Google Sheets
Giả sử các cột trên trang tính câu trả lời lần lượt là:
- `C`: Mã nhân viên (`MANV`)
- `D`: Mã bài (`MABAI`)
- `E`: Điểm (`DIEM`)
- `F`: Ngày (`NGAY`)
- `G`: Mã xác nhận học viên gửi (`MA`)

Tại cột kiểm tra `H2`, nhập công thức:
```excel
=MM_KIEMTRA_MA(G2, C2, D2, E2, F2)
```
Nếu trả về `HỢP LỆ` tức là kết quả trùng khớp với mã do bài học sinh ra và không bị chỉnh sửa dữ liệu điểm/ngày/mã nhân viên.
