/**
 * Danh sách các cụm từ tiếng Việt / thuật ngữ chuyên môn cần giữ liền nhau
 * trên cùng một dòng khi hiển thị cho học viên (thay khoảng trắng bên trong
 * bằng ký tự khoảng trắng không ngắt dòng U+00A0).
 *
 * Chỉ áp dụng LÚC HIỂN THỊ (display-only) — KHÔNG thay đổi dữ liệu gốc trainer
 * nhập, KHÔNG áp dụng trong ô nhập editor, và KHÔNG ảnh hưởng chấm điểm.
 *
 * Để bổ sung cụm từ mới, chỉ cần thêm chuỗi vào mảng bên dưới.
 */
export const KEEP_TOGETHER_PHRASES: readonly string[] = [
  'Khách hàng',
  'Nhân viên',
  'Trung tâm MM',
  'Thu ngân',
  'Hàng hóa',
  'Ngành hàng',
  'Quản lý',
  'Hạn sử dụng',
  'Cash & Carry',
  'Hậu mãi',
  'Tổ trưởng',
];

export const NBSP = '\u00A0';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildKeepTogetherRegex(phrases: readonly string[]): RegExp {
  const sorted = [...phrases]
    .map((p) => p.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  const alternatives = sorted.map((phrase) =>
    // Chỉ khớp khoảng trắng ngang (space/tab) để tôn trọng ký tự xuống dòng \n
    // do trainer chủ động nhấn Enter.
    phrase
      .split(/\s+/)
      .map(escapeRegExp)
      .join('[ \\t]+'),
  );

  // Ranh giới từ hỗ trợ đầy đủ chữ cái có dấu tiếng Việt (Unicode property escapes).
  return new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}_])`,
    'giu',
  );
}

const KEEP_TOGETHER_REGEX = buildKeepTogetherRegex(KEEP_TOGETHER_PHRASES);

/**
 * Thay khoảng trắng bên trong các cụm từ cần giữ liền bằng U+00A0 (chỉ để hiển thị).
 * Không phân biệt hoa/thường, giữ nguyên cách viết hoa gốc và không thay thế ký tự `\n`.
 */
export function applyKeepTogether(text: string): string {
  if (!text) return text;
  return text.replace(KEEP_TOGETHER_REGEX, (match) =>
    match.replace(/[ \t]+/g, NBSP),
  );
}

/**
 * Gộp các ký tự xuống dòng (\r\n, \r, \n) và nhiều khoảng trắng liên tiếp
 * thành một dấu cách duy nhất cho các ngữ cảnh hiển thị 1 dòng
 * (mục lục, thanh tiêu đề, danh sách thẻ, SCORM manifest, Google Form, cmi.interactions).
 */
export function toSingleLineText(text: string): string {
  if (!text) return '';
  return text.replace(/[\r\n]+/g, ' ').replace(/[ \t\u00A0]+/g, ' ').trim();
}
