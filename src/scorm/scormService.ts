import { McqAnswerState, VideoProgressState } from '../types/lesson';

interface PipwerksScormApi {
  version: string;
  connection: { isActive: boolean };
  init: () => boolean;
  quit: () => boolean;
  get: (parameter: string) => string;
  set: (parameter: string, value: string | number) => boolean;
  save: () => boolean;
}

declare global {
  interface Window {
    pipwerks?: {
      SCORM?: PipwerksScormApi;
    };
  }
}

export interface ScormSuspendPayload {
  currentIndex: number;
  answers: Record<number, number | number[]>;
  mcqOrders: Record<number, number[]>;
  videoProgress: Record<number, VideoProgressState>;
}

export interface ScormResumeData {
  entry: string;
  lessonStatus: string;
  savedCardIndex: number;
  hasRawLocation: boolean;
  hasRawSuspendData: boolean;
  suspendPayload: ScormSuspendPayload | null;
}

const MAX_SUSPEND_DATA_LENGTH = 4096;

function getWrapper(): PipwerksScormApi | null {
  if (typeof window === 'undefined') return null;
  return window.pipwerks?.SCORM ?? null;
}

export function formatScormSessionTime(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(4, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function serializeSuspendData(payload: {
  answers: Record<number, McqAnswerState>;
  mcqOrders: Record<number, number[]>;
  videoProgress: Record<number, VideoProgressState>;
}): string {
  const compactAnswers: Record<string, number | number[]> = {};
  for (const [k, v] of Object.entries(payload.answers)) {
    const order = payload.mcqOrders[Number(k)];
    if (v.originalSelectedIndices !== undefined) {
      compactAnswers[k] = v.originalSelectedIndices;
    } else if (v.selectedIndices !== undefined) {
      compactAnswers[k] = v.selectedIndices.map((idx) =>
        order && order[idx] !== undefined ? order[idx] : idx,
      );
    } else {
      const origIdx =
        v.originalSelectedIndex !== undefined
          ? v.originalSelectedIndex
          : order && order[v.selectedIndex] !== undefined
            ? order[v.selectedIndex]
            : v.selectedIndex;
      compactAnswers[k] = origIdx;
    }
  }

  const compactOrders: Record<string, number[]> = {};
  for (const [k, v] of Object.entries(payload.mcqOrders)) {
    compactOrders[k] = v;
  }

  const compactVideos: Record<string, [number, number, number]> = {};
  for (const [k, v] of Object.entries(payload.videoProgress)) {
    const maxSec = Math.round((v.maxWatchedSeconds ?? 0) * 10) / 10;
    const completedFlag = v.completed ? 1 : 0;
    const curSec = Math.round((v.currentTimeSeconds ?? maxSec) * 10) / 10;
    compactVideos[k] = [maxSec, completedFlag, curSec];
  }

  // 1. Full payload
  const fullJson = JSON.stringify({
    a: compactAnswers,
    o: compactOrders,
    v: compactVideos,
  });
  if (fullJson.length <= MAX_SUSPEND_DATA_LENGTH) {
    return fullJson;
  }

  // 2. Integer video timestamps
  const intVideos: Record<string, [number, number, number]> = {};
  for (const [k, v] of Object.entries(compactVideos)) {
    intVideos[k] = [Math.floor(v[0]), v[1], Math.floor(v[2])];
  }
  const intVideoJson = JSON.stringify({
    a: compactAnswers,
    o: compactOrders,
    v: intVideos,
  });
  if (intVideoJson.length <= MAX_SUSPEND_DATA_LENGTH) {
    return intVideoJson;
  }

  // 3. Drop video data progressively (v entries one by one)
  const videoKeys = Object.keys(intVideos);
  const partialVideos = { ...intVideos };
  for (const k of videoKeys) {
    delete partialVideos[k];
    const candidate =
      Object.keys(partialVideos).length > 0
        ? JSON.stringify({ a: compactAnswers, o: compactOrders, v: partialVideos })
        : JSON.stringify({ a: compactAnswers, o: compactOrders });
    if (candidate.length <= MAX_SUSPEND_DATA_LENGTH) {
      return candidate;
    }
  }

  // 4. Drop mcqOrders (o entries one by one) while keeping valid JSON
  const orderKeys = Object.keys(compactOrders);
  const partialOrders = { ...compactOrders };
  for (const k of orderKeys) {
    delete partialOrders[k];
    const candidate =
      Object.keys(partialOrders).length > 0
        ? JSON.stringify({ a: compactAnswers, o: partialOrders })
        : JSON.stringify({ a: compactAnswers });
    if (candidate.length <= MAX_SUSPEND_DATA_LENGTH) {
      return candidate;
    }
  }

  // 5. Ultimate safe JSON fallback without ever slicing mid-string
  const answerKeys = Object.keys(compactAnswers);
  const partialAnswers: Record<string, number | number[]> = {};
  for (const k of answerKeys) {
    const next = { ...partialAnswers, [k]: compactAnswers[k] };
    if (JSON.stringify({ a: next }).length <= MAX_SUSPEND_DATA_LENGTH) {
      partialAnswers[k] = compactAnswers[k];
    } else {
      break;
    }
  }
  return JSON.stringify({ a: partialAnswers });
}

export function parseSuspendData(
  raw: string,
  fallbackIndex: number,
): ScormSuspendPayload | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as {
      a?: Record<string, number | number[]>;
      o?: Record<string, number[]>;
      v?: Record<string, number[]>;
    };
    if (!parsed || typeof parsed !== 'object') return null;

    const answers: Record<number, number | number[]> = {};
    if (parsed.a && typeof parsed.a === 'object') {
      for (const [k, val] of Object.entries(parsed.a)) {
        const idx = Number(k);
        if (Number.isInteger(idx)) {
          if (typeof val === 'number') {
            answers[idx] = val;
          } else if (Array.isArray(val)) {
            answers[idx] = val.map(Number).filter(Number.isInteger);
          }
        }
      }
    }

    const mcqOrders: Record<number, number[]> = {};
    if (parsed.o && typeof parsed.o === 'object') {
      for (const [k, val] of Object.entries(parsed.o)) {
        const idx = Number(k);
        if (Number.isInteger(idx) && Array.isArray(val)) {
          mcqOrders[idx] = val.map(Number);
        }
      }
    }

    const videoProgress: Record<number, VideoProgressState> = {};
    if (parsed.v && typeof parsed.v === 'object') {
      for (const [k, val] of Object.entries(parsed.v)) {
        const idx = Number(k);
        if (Number.isInteger(idx) && Array.isArray(val)) {
          videoProgress[idx] = {
            maxWatchedSeconds: Number(val[0]) || 0,
            completed: Number(val[1]) === 1,
            durationSeconds: 0,
            currentTimeSeconds: Number(val[2] ?? val[0]) || 0,
          };
        }
      }
    }

    return {
      currentIndex: fallbackIndex,
      answers,
      mcqOrders,
      videoProgress,
    };
  } catch {
    return null;
  }
}

class ScormService {
  private connected = false;
  private finished = false;
  private completionRecorded = false;
  private sessionStartMs = Date.now();

  public isConnected(): boolean {
    return this.connected && !this.finished;
  }

  public initialize(totalCards: number): ScormResumeData | null {
    const wrapper = getWrapper();
    if (!wrapper) return null;

    try {
      wrapper.version = '1.2';
      const ok = wrapper.init();
      if (!ok) {
        this.connected = false;
        return null;
      }

      this.connected = true;
      this.finished = false;
      this.completionRecorded = false;
      this.sessionStartMs = Date.now();

      const entry = wrapper.get('cmi.core.entry').trim().toLowerCase();
      const lessonStatus = wrapper.get('cmi.core.lesson_status').trim().toLowerCase();
      const rawLocation = wrapper.get('cmi.core.lesson_location').trim();
      const rawSuspend = wrapper.get('cmi.suspend_data');

      const parsedLocationNum = parseInt(rawLocation, 10);
      const savedCardIndex =
        Number.isFinite(parsedLocationNum) && parsedLocationNum >= 1
          ? Math.min(totalCards - 1, parsedLocationNum - 1)
          : 0;

      const suspendPayload = parseSuspendData(rawSuspend, savedCardIndex);

      return {
        entry,
        lessonStatus,
        savedCardIndex,
        hasRawLocation: rawLocation.length > 0,
        hasRawSuspendData: rawSuspend.trim().length > 0,
        suspendPayload,
      };
    } catch {
      this.connected = false;
      return null;
    }
  }

  public startFreshSession(): void {
    const wrapper = getWrapper();
    if (!wrapper || !this.isConnected()) return;
    try {
      this.completionRecorded = false;
      wrapper.set('cmi.core.lesson_status', 'incomplete');
      wrapper.set('cmi.core.lesson_location', '1');
      wrapper.set('cmi.suspend_data', '');
      wrapper.save();
    } catch {
      // Safe no-op
    }
  }

  public saveProgress(params: {
    cardIndex: number;
    answers: Record<number, McqAnswerState>;
    mcqOrders: Record<number, number[]>;
    videoProgress: Record<number, VideoProgressState>;
    commit?: boolean;
  }): void {
    const wrapper = getWrapper();
    if (!wrapper || !this.isConnected()) return;

    try {
      wrapper.set('cmi.core.lesson_location', String(params.cardIndex + 1));
      const serialized = serializeSuspendData({
        answers: params.answers,
        mcqOrders: params.mcqOrders,
        videoProgress: params.videoProgress,
      });
      wrapper.set('cmi.suspend_data', serialized);
      if (params.commit !== false) {
        wrapper.save();
      }
    } catch {
      // Safe no-op
    }
  }

  public recordCompletion(params: {
    hasTest: boolean;
    scorePercent?: number;
    passed?: boolean;
  }): void {
    const wrapper = getWrapper();
    if (!wrapper || !this.isConnected()) return;

    try {
      this.completionRecorded = true;
      if (params.hasTest) {
        const clampedScore = Math.max(
          0,
          Math.min(100, Math.floor(params.scorePercent ?? 0)),
        );
        wrapper.set('cmi.core.score.min', '0');
        wrapper.set('cmi.core.score.max', '100');
        wrapper.set('cmi.core.score.raw', String(clampedScore));
        wrapper.set(
          'cmi.core.lesson_status',
          params.passed ? 'passed' : 'failed',
        );
      } else {
        wrapper.set('cmi.core.lesson_status', 'completed');
      }
      wrapper.set(
        'cmi.core.session_time',
        formatScormSessionTime(Date.now() - this.sessionStartMs),
      );
      wrapper.save();
    } catch {
      // Safe no-op
    }
  }

  public suspendAndFinish(params: {
    cardIndex: number;
    answers: Record<number, McqAnswerState>;
    mcqOrders: Record<number, number[]>;
    videoProgress: Record<number, VideoProgressState>;
  }): void {
    if (this.completionRecorded) {
      this.completeAndFinish();
      return;
    }

    const wrapper = getWrapper();
    if (!wrapper || !this.connected || this.finished) return;

    try {
      wrapper.set('cmi.core.lesson_location', String(params.cardIndex + 1));
      wrapper.set(
        'cmi.suspend_data',
        serializeSuspendData({
          answers: params.answers,
          mcqOrders: params.mcqOrders,
          videoProgress: params.videoProgress,
        }),
      );
      wrapper.set('cmi.core.lesson_status', 'incomplete');
      wrapper.set(
        'cmi.core.session_time',
        formatScormSessionTime(Date.now() - this.sessionStartMs),
      );
      wrapper.set('cmi.core.exit', 'suspend');
      wrapper.save();
      wrapper.quit();
      this.finished = true;
      this.connected = false;
    } catch {
      // Safe no-op
    }
  }

  public completeAndFinish(): void {
    const wrapper = getWrapper();
    if (!wrapper || !this.connected || this.finished) return;

    try {
      wrapper.set(
        'cmi.core.session_time',
        formatScormSessionTime(Date.now() - this.sessionStartMs),
      );
      wrapper.set('cmi.core.exit', '');
      wrapper.save();
      wrapper.quit();
      this.finished = true;
      this.connected = false;
    } catch {
      // Safe no-op
    }
  }
}

export const scormService = new ScormService();
