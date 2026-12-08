import {
  HtmlAttemptRecord,
  HtmlLearnerInfo,
  HtmlProgressRecord,
  OpenQuestionAnswerState,
} from '../types/lesson';
import { toSingleLineText } from './keepTogether';

// 32-character uppercase + digits alphabet excluding ambiguous O, 0, I, 1
export const VERIFICATION_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const VERIFICATION_SECRET = 'MMVN-LOD-2026-MICRO';

function fnv1a32(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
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

export function generateVerificationCode(
  employeeId: string,
  lessonId: string,
  scorePercent: number,
  dateYyyyMmDd: string,
): string {
  const manv = employeeId.trim().toUpperCase();
  const mabai = lessonId.trim();
  const diem = String(Math.floor(scorePercent));
  const payload = `${manv}|${mabai}|${diem}|${dateYyyyMmDd}|${VERIFICATION_SECRET}`;

  const h1 = fnv1a32(payload, 0x811c9dc5);
  const h2 = fnv1a32(`${payload}|2`, 0x9e3779b9);

  let code = '';
  for (let i = 0; i < 3; i++) {
    code += VERIFICATION_ALPHABET[(h1 >>> (i * 5)) & 31];
  }
  for (let i = 0; i < 3; i++) {
    code += VERIFICATION_ALPHABET[(h2 >>> (i * 5)) & 31];
  }
  return code;
}

export const GOOGLE_FORM_PLACEHOLDERS = [
  'HOTEN',
  'MANV',
  'MABAI',
  'TENBAI',
  'DIEM',
  'KETQUA',
  'NGAY',
  'MA',
  'TRALOI',
] as const;

const KNOWN_PLACEHOLDER_SET = new Set<string>(GOOGLE_FORM_PLACEHOLDERS);

export type GoogleFormEntryStatus = 'valid' | 'unrecognized' | 'empty';

export interface GoogleFormEntryInfo {
  entryKey: string;
  rawValue: string;
  placeholders: string[];
  status: GoogleFormEntryStatus;
}

export interface GoogleFormInspection {
  normalizedUrl: string;
  entries: GoogleFormEntryInfo[];
  error: string | null;
}

export function normalizeGoogleFormUrl(rawUrl?: string): string {
  let current = (rawUrl ?? '').trim();
  if (!current) return '';

  for (let i = 0; i < 3; i++) {
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) break;
      current = decoded;
    } catch {
      const partial = current.replace(/(?:%[0-9A-Fa-f]{2})+/g, (seq) => {
        try {
          return decodeURIComponent(seq);
        } catch {
          return seq;
        }
      });
      if (partial === current) break;
      current = partial;
    }
  }

  return current.replace(/\{\{([^}]*)\}\}/g, (match, inner: string) => {
    const compact = inner.replace(/\s+/g, '').toUpperCase();
    if (KNOWN_PLACEHOLDER_SET.has(compact)) {
      return `{{${compact}}}`;
    }
    const trimmed = inner.replace(/\s+/g, '');
    return trimmed ? `{{${trimmed}}}` : match;
  });
}

export function inspectGoogleFormUrl(rawUrl?: string): GoogleFormInspection {
  const normalizedUrl = normalizeGoogleFormUrl(rawUrl);
  if (!normalizedUrl) {
    return { normalizedUrl: '', entries: [], error: null };
  }

  const qIdx = normalizedUrl.indexOf('?');
  const hashIdx = qIdx >= 0 ? normalizedUrl.indexOf('#', qIdx) : -1;
  const query =
    qIdx >= 0
      ? normalizedUrl.slice(qIdx + 1, hashIdx >= 0 ? hashIdx : undefined)
      : '';

  const entries: GoogleFormEntryInfo[] = [];
  if (query) {
    for (const part of query.split('&')) {
      if (!part) continue;
      const eqIdx = part.indexOf('=');
      const entryKey = (eqIdx >= 0 ? part.slice(0, eqIdx) : part).trim();
      const rawValue = (eqIdx >= 0 ? part.slice(eqIdx + 1) : '').trim();

      if (!/^entry\.[^=&]+$/i.test(entryKey)) continue;

      const placeholders = rawValue.match(/\{\{[^}]+\}\}/g) ?? [];
      let status: GoogleFormEntryStatus;
      if (rawValue === '') {
        status = 'empty';
      } else if (
        placeholders.length > 0 &&
        placeholders.every((token) =>
          KNOWN_PLACEHOLDER_SET.has(token.slice(2, -2)),
        )
      ) {
        status = 'valid';
      } else {
        status = 'unrecognized';
      }

      entries.push({
        entryKey,
        rawValue,
        placeholders,
        status,
      });
    }
  }

  if (!normalizedUrl.startsWith('https://docs.google.com/forms/')) {
    return {
      normalizedUrl,
      entries,
      error:
        'Link Google Form phải bắt đầu bằng https://docs.google.com/forms/',
    };
  }

  if (entries.length === 0) {
    return {
      normalizedUrl,
      entries,
      error:
        'Đây là link chia sẻ thường, chưa phải link điền sẵn. Trong Google Form chọn ⋮ → Lấy đường liên kết được điền sẵn.',
    };
  }

  const mappedTokens = new Set(entries.flatMap((entry) => entry.placeholders));
  const missing: string[] = [];
  if (!mappedTokens.has('{{MANV}}')) missing.push('{{MANV}}');
  if (!mappedTokens.has('{{MA}}')) missing.push('{{MA}}');

  if (missing.length > 0) {
    return {
      normalizedUrl,
      entries,
      error: `Thiếu ${missing.join(', ')}: kiểm tra câu hỏi tương ứng là dạng Câu trả lời ngắn và không bật xác thực câu trả lời.`,
    };
  }

  return { normalizedUrl, entries, error: null };
}

export function validateGoogleFormUrl(rawUrl?: string): string | null {
  return inspectGoogleFormUrl(rawUrl).error;
}

export function formatLocalYyyyMmDd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalDateTime(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${d}/${m}/${y} ${hh}:${mm}`;
}

export function formatTimeHm(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatOpenAnswersForForm(
  openAnswers?: Record<number, OpenQuestionAnswerState>,
  maxChars = 500,
): string {
  if (!openAnswers) return '';
  const entries = Object.entries(openAnswers)
    .map(([k, v]) => ({ idx: Number(k), state: v }))
    .filter(
      (item) =>
        Number.isInteger(item.idx) &&
        item.state?.submitted &&
        Boolean(item.state.response?.trim()),
    )
    .sort((a, b) => a.idx - b.idx);

  if (entries.length === 0) return '';

  const joined =
    entries.length === 1
      ? entries[0].state.response.trim().replace(/\r?\n+/g, ' / ')
      : entries
          .map(
            (item, i) =>
              `[Câu ${i + 1}] ${item.state.response.trim().replace(/\r?\n+/g, ' / ')}`,
          )
          .join(' | ');

  if (joined.length <= maxChars) return joined;
  return `${joined.slice(0, Math.max(0, maxChars - 1))}…`;
}

export function buildFilledGoogleFormUrl(
  templateUrl: string,
  attempt: HtmlAttemptRecord,
  lessonTitle: string,
): string {
  const replacements: Record<string, string> = {
    '{{HOTEN}}': encodeURIComponent(attempt.learnerName),
    '{{MANV}}': encodeURIComponent(attempt.employeeId),
    '{{MABAI}}': encodeURIComponent(attempt.lessonId),
    '{{TENBAI}}': encodeURIComponent(toSingleLineText(lessonTitle)),
    '{{DIEM}}': encodeURIComponent(String(attempt.scorePercent)),
    '{{KETQUA}}': encodeURIComponent(attempt.passed ? 'Đạt' : 'Chưa đạt'),
    '{{NGAY}}': encodeURIComponent(attempt.completedAtIso),
    '{{MA}}': encodeURIComponent(attempt.verificationCode),
    '{{TRALOI}}': encodeURIComponent(
      formatOpenAnswersForForm(attempt.openAnswers, 500),
    ),
  };

  let url = normalizeGoogleFormUrl(templateUrl).replace(/ /g, '%20');
  for (const [token, encodedValue] of Object.entries(replacements)) {
    url = url.split(token).join(encodedValue);
  }
  return url;
}

export function formatCopyResultLine(
  attempt: HtmlAttemptRecord,
  lessonTitle: string,
): string {
  const resultLabel = attempt.passed ? 'Đạt' : 'Chưa đạt';
  return `${attempt.learnerName} – ${attempt.employeeId} – ${toSingleLineText(lessonTitle)} – ${attempt.scorePercent}% – ${resultLabel} – ${attempt.completedAtDisplay} – ${attempt.verificationCode}`;
}

/**
 * Chỉ hiện hộp "Tiếp tục bài học?" (bản HTML offline) khi vị trí đã lưu > thẻ 1
 * hoặc học viên đã có câu trả lời; đang ở thẻ 1 và chưa làm gì thì vào thẳng bài.
 */
export function shouldShowHtmlResumePrompt(
  progress: HtmlProgressRecord | null,
): boolean {
  if (!progress) return false;
  if (progress.cardIndex > 0) return true;
  if (Object.keys(progress.answers ?? {}).length > 0) return true;
  if (
    Object.values(progress.openAnswers ?? {}).some(
      (a) => a.submitted || Boolean(a.response?.trim()),
    )
  ) {
    return true;
  }
  if (
    Object.values(progress.scenarioAnswers ?? {}).some(
      (a) => a.completed || (a.path?.length ?? 0) > 0,
    )
  ) {
    return true;
  }
  if (
    Object.values(progress.orderingAnswers ?? {}).some((a) =>
      Boolean(a.submitted),
    )
  ) {
    return true;
  }
  if (
    Object.values(progress.hotspotAnswers ?? {}).some(
      (a) =>
        a.completed ||
        (a.foundIndices?.length ?? 0) > 0 ||
        (a.wrongTaps ?? 0) > 0,
    )
  ) {
    return true;
  }
  if (
    Object.values(progress.categorizeAnswers ?? {}).some(
      (a) => a.submitted || (a.assignments ?? []).some((g) => g >= 0),
    )
  ) {
    return true;
  }
  if (
    Object.values(progress.numericAnswers ?? {}).some(
      (a) => a.submitted || Boolean(a.rawInput?.trim()),
    )
  ) {
    return true;
  }
  return false;
}

function getAttemptStorageKey(lessonId: string): string {
  return `mm_html_attempt_${lessonId.trim() || 'default'}`;
}

function getLearnerStorageKey(lessonId: string): string {
  return `mm_html_learner_${lessonId.trim() || 'default'}`;
}

function getProgressStorageKey(lessonId: string): string {
  return `mm_html_progress_${lessonId.trim() || 'default'}`;
}

export function loadHtmlAttempt(lessonId: string): HtmlAttemptRecord | null {
  try {
    const raw = window.localStorage.getItem(getAttemptStorageKey(lessonId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HtmlAttemptRecord;
    if (!parsed || typeof parsed !== 'object' || !parsed.verificationCode) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveHtmlAttempt(
  lessonId: string,
  record: HtmlAttemptRecord,
): void {
  try {
    window.localStorage.setItem(
      getAttemptStorageKey(lessonId),
      JSON.stringify(record),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearHtmlAttempt(lessonId: string): void {
  try {
    window.localStorage.removeItem(getAttemptStorageKey(lessonId));
  } catch {
    // Safe no-op
  }
}

export function loadHtmlProgress(lessonId: string): HtmlProgressRecord | null {
  try {
    const raw = window.localStorage.getItem(getProgressStorageKey(lessonId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HtmlProgressRecord;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.learnerName ||
      !parsed.employeeId
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveHtmlProgress(
  lessonId: string,
  record: HtmlProgressRecord,
): void {
  try {
    window.localStorage.setItem(
      getProgressStorageKey(lessonId),
      JSON.stringify(record),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearHtmlProgress(lessonId: string): void {
  try {
    window.localStorage.removeItem(getProgressStorageKey(lessonId));
  } catch {
    // Safe no-op
  }
}

export function loadHtmlLearnerInfo(lessonId: string): HtmlLearnerInfo | null {
  try {
    const raw = window.localStorage.getItem(getLearnerStorageKey(lessonId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HtmlLearnerInfo;
    if (!parsed?.fullName || !parsed?.employeeId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveHtmlLearnerInfo(
  lessonId: string,
  info: HtmlLearnerInfo,
): void {
  try {
    window.localStorage.setItem(
      getLearnerStorageKey(lessonId),
      JSON.stringify({
        fullName: info.fullName.trim(),
        employeeId: info.employeeId.trim().toUpperCase(),
      }),
    );
  } catch {
    // Safe no-op
  }
}
