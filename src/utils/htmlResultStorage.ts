import {
  HtmlAttemptRecord,
  HtmlLearnerInfo,
  HtmlProgressRecord,
} from '../types/lesson';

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

export function normalizeGoogleFormUrl(rawUrl?: string): string {
  return (rawUrl ?? '')
    .trim()
    .replace(/%7B%7B/gi, '{{')
    .replace(/%7D%7D/gi, '}}');
}

export function validateGoogleFormUrl(rawUrl?: string): string | null {
  const normalized = normalizeGoogleFormUrl(rawUrl);
  if (!normalized) return null;

  if (!normalized.startsWith('https://docs.google.com/forms/')) {
    return 'Link Google Form phải bắt đầu bằng https://docs.google.com/forms/';
  }

  const missing: string[] = [];
  if (!normalized.includes('{{MANV}}')) missing.push('{{MANV}}');
  if (!normalized.includes('{{MA}}')) missing.push('{{MA}}');

  if (missing.length > 0) {
    return `Link Google Form phải có ít nhất chữ giữ chỗ {{MANV}} và {{MA}} (đang thiếu: ${missing.join(', ')}).`;
  }

  return null;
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

export function buildFilledGoogleFormUrl(
  templateUrl: string,
  attempt: HtmlAttemptRecord,
  lessonTitle: string,
): string {
  const replacements: Record<string, string> = {
    '{{HOTEN}}': encodeURIComponent(attempt.learnerName),
    '{{MANV}}': encodeURIComponent(attempt.employeeId),
    '{{MABAI}}': encodeURIComponent(attempt.lessonId),
    '{{TENBAI}}': encodeURIComponent(lessonTitle),
    '{{DIEM}}': encodeURIComponent(String(attempt.scorePercent)),
    '{{KETQUA}}': encodeURIComponent(attempt.passed ? 'Đạt' : 'Chưa đạt'),
    '{{NGAY}}': encodeURIComponent(attempt.completedAtIso),
    '{{MA}}': encodeURIComponent(attempt.verificationCode),
  };

  let url = normalizeGoogleFormUrl(templateUrl);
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
  return `${attempt.learnerName} – ${attempt.employeeId} – ${lessonTitle} – ${attempt.scorePercent}% – ${resultLabel} – ${attempt.completedAtDisplay} – ${attempt.verificationCode}`;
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
