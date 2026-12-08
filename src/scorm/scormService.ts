import {
  CategorizeAnswerState,
  HotspotAnswerState,
  McqAnswerState,
  NumericAnswerState,
  OpenQuestionAnswerState,
  OrderingAnswerState,
  ScenarioAnswerState,
  ScenarioChoiceLevel,
  ScenarioPathEntry,
  VideoProgressState,
} from '../types/lesson';
import { toSingleLineText } from '../utils/keepTogether';

type CompactScenarioTuple =
  | [number, number]
  | [number, number, ScenarioChoiceLevel];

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
  scenarioOrders?: Record<number, number[][]>;
  orderingOrders?: Record<number, number[]>;
  videoProgress: Record<number, VideoProgressState>;
  openAnswers: Record<number, OpenQuestionAnswerState>;
  scenarioAnswers: Record<
    number,
    { path: ScenarioPathEntry[]; completed: boolean }
  >;
  orderingAnswers?: Record<
    number,
    { currentOrder: number[]; submitted: boolean }
  >;
  hotspotAnswers?: Record<
    number,
    {
      foundIndices: number[];
      wrongTaps: number;
      gaveUp?: boolean;
      completed: boolean;
    }
  >;
  categorizeAnswers?: Record<
    number,
    {
      assignments: number[];
      submitted: boolean;
    }
  >;
  numericAnswers?: Record<
    number,
    {
      rawInput: string;
      submitted: boolean;
    }
  >;
}

export interface ScormResumeData {
  entry: string;
  lessonStatus: string;
  savedCardIndex: number;
  hasRawLocation: boolean;
  hasRawSuspendData: boolean;
  suspendPayload: ScormSuspendPayload | null;
}

/**
 * Chỉ hiện hộp "Tiếp tục bài học?" khi:
 * 1) LMS báo có phiên học dở (entry === 'resume' hoặc incomplete có suspend/location), VÀ
 * 2) Vị trí đã lưu > thẻ 1 (savedCardIndex > 0) HOẶC đã có ít nhất một câu trả lời.
 * Nếu đang ở thẻ 1 và chưa làm gì → vào thẳng bài.
 */
export function shouldShowScormResumePrompt(
  scormInfo: ScormResumeData | null,
): boolean {
  if (!scormInfo) return false;
  const hasSessionFlag =
    scormInfo.entry === 'resume' ||
    (scormInfo.lessonStatus === 'incomplete' &&
      (scormInfo.hasRawSuspendData || scormInfo.hasRawLocation));
  if (!hasSessionFlag) return false;

  if (scormInfo.savedCardIndex > 0) return true;

  const p = scormInfo.suspendPayload;
  if (!p) return false;
  if ((p.currentIndex ?? 0) > 0) return true;
  if (Object.keys(p.answers ?? {}).length > 0) return true;
  if (
    Object.values(p.openAnswers ?? {}).some(
      (a) => a.submitted || Boolean(a.response?.trim()),
    )
  ) {
    return true;
  }
  if (
    Object.values(p.scenarioAnswers ?? {}).some(
      (a) => a.completed || (a.path?.length ?? 0) > 0,
    )
  ) {
    return true;
  }
  if (
    Object.values(p.orderingAnswers ?? {}).some((a) => Boolean(a.submitted))
  ) {
    return true;
  }
  if (
    Object.values(p.hotspotAnswers ?? {}).some(
      (a) =>
        a.completed ||
        (a.foundIndices?.length ?? 0) > 0 ||
        (a.wrongTaps ?? 0) > 0,
    )
  ) {
    return true;
  }
  if (
    Object.values(p.categorizeAnswers ?? {}).some(
      (a) => a.submitted || (a.assignments ?? []).some((g) => g >= 0),
    )
  ) {
    return true;
  }
  if (
    Object.values(p.numericAnswers ?? {}).some(
      (a) => a.submitted || Boolean(a.rawInput?.trim()),
    )
  ) {
    return true;
  }
  return false;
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
  scenarioOrders?: Record<number, number[][]>;
  orderingOrders?: Record<number, number[]>;
  videoProgress: Record<number, VideoProgressState>;
  openAnswers?: Record<number, OpenQuestionAnswerState>;
  scenarioAnswers?: Record<number, ScenarioAnswerState>;
  orderingAnswers?: Record<number, OrderingAnswerState>;
  hotspotAnswers?: Record<number, HotspotAnswerState>;
  categorizeAnswers?: Record<number, CategorizeAnswerState>;
  numericAnswers?: Record<number, NumericAnswerState>;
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

  const compactOpen: Record<string, [string] | [string, number[]]> = {};
  if (payload.openAnswers) {
    for (const [k, v] of Object.entries(payload.openAnswers)) {
      if (!v?.submitted) continue;
      const text = (v.response ?? '').slice(0, 300);
      const checked = Array.isArray(v.checkedCriteria)
        ? [...v.checkedCriteria].filter(Number.isInteger).sort((a, b) => a - b)
        : [];
      compactOpen[k] = checked.length > 0 ? [text, checked] : [text];
    }
  }
  const hasOpen = Object.keys(compactOpen).length > 0;

  const compactScenarios: Record<string, [number, CompactScenarioTuple[]]> = {};
  if (payload.scenarioAnswers) {
    for (const [k, v] of Object.entries(payload.scenarioAnswers)) {
      if (!v || (!v.completed && (!v.path || v.path.length === 0))) continue;
      const pairs: CompactScenarioTuple[] = (v.path ?? [])
        .filter(
          (entry) =>
            Number.isInteger(entry.stepIndex) &&
            Number.isInteger(entry.choiceIndex),
        )
        .map((entry) =>
          entry.result === 'correct' || entry.result === 'wrong'
            ? [entry.stepIndex, entry.choiceIndex, entry.result]
            : [entry.stepIndex, entry.choiceIndex],
        );
      if (pairs.length === 0 && !v.completed) continue;
      compactScenarios[k] = [v.completed ? 1 : 0, pairs];
    }
  }
  const hasScenarios = Object.keys(compactScenarios).length > 0;

  const compactScenarioOrders: Record<string, number[][]> = {};
  if (payload.scenarioOrders) {
    for (const [k, v] of Object.entries(payload.scenarioOrders)) {
      if (Array.isArray(v) && v.length > 0) {
        compactScenarioOrders[k] = v;
      }
    }
  }
  const hasScenarioOrders = Object.keys(compactScenarioOrders).length > 0;

  const compactOrderingOrders: Record<string, number[]> = {};
  if (payload.orderingOrders) {
    for (const [k, v] of Object.entries(payload.orderingOrders)) {
      if (Array.isArray(v) && v.length > 0) {
        compactOrderingOrders[k] = v;
      }
    }
  }
  const hasOrderingOrders = Object.keys(compactOrderingOrders).length > 0;

  const compactOrderingAnswers: Record<string, [number, number[]]> = {};
  if (payload.orderingAnswers) {
    for (const [k, v] of Object.entries(payload.orderingAnswers)) {
      if (!v || !Array.isArray(v.currentOrder) || v.currentOrder.length === 0) {
        continue;
      }
      compactOrderingAnswers[k] = [
        v.submitted ? 1 : 0,
        v.currentOrder.filter(Number.isInteger),
      ];
    }
  }
  const hasOrderingAnswers = Object.keys(compactOrderingAnswers).length > 0;

  const compactHotspotAnswers: Record<
    string,
    [number, number, number[]] | [number, number, number[], number]
  > = {};
  if (payload.hotspotAnswers) {
    for (const [k, v] of Object.entries(payload.hotspotAnswers)) {
      if (!v) continue;
      const found = Array.isArray(v.foundIndices)
        ? v.foundIndices.filter(Number.isInteger)
        : [];
      const wrong = Math.max(0, Math.floor(Number(v.wrongTaps) || 0));
      if (!v.completed && found.length === 0 && wrong === 0) continue;
      compactHotspotAnswers[k] = v.gaveUp
        ? [v.completed ? 1 : 0, wrong, found, 1]
        : [v.completed ? 1 : 0, wrong, found];
    }
  }
  const hasHotspotAnswers = Object.keys(compactHotspotAnswers).length > 0;

  const compactCategorizeAnswers: Record<string, [number, number[]]> = {};
  if (payload.categorizeAnswers) {
    for (const [k, v] of Object.entries(payload.categorizeAnswers)) {
      if (!v || !Array.isArray(v.assignments) || v.assignments.length === 0) {
        continue;
      }
      const hasAny = v.submitted || v.assignments.some((g) => Number.isInteger(g) && g >= 0);
      if (!hasAny) continue;
      compactCategorizeAnswers[k] = [
        v.submitted ? 1 : 0,
        v.assignments.map((g) => (Number.isInteger(g) ? g : -1)),
      ];
    }
  }
  const hasCategorizeAnswers = Object.keys(compactCategorizeAnswers).length > 0;

  const compactNumericAnswers: Record<string, [number, string]> = {};
  if (payload.numericAnswers) {
    for (const [k, v] of Object.entries(payload.numericAnswers)) {
      if (!v) continue;
      const raw = (v.rawInput ?? '').slice(0, 64);
      if (!v.submitted && !raw.trim()) continue;
      compactNumericAnswers[k] = [v.submitted ? 1 : 0, raw];
    }
  }
  const hasNumericAnswers = Object.keys(compactNumericAnswers).length > 0;

  const buildBase = (opts: {
    o?: Record<string, number[]>;
    so?: Record<string, number[][]>;
    oo?: Record<string, number[]>;
    v?: Record<string, [number, number, number]>;
    q?: Record<string, [string] | [string, number[]]>;
    includeScenarios?: boolean;
    includeOrdering?: boolean;
    includeHotspot?: boolean;
    includeCategorize?: boolean;
    includeNumeric?: boolean;
  }): Record<string, unknown> => {
    const obj: Record<string, unknown> = { a: compactAnswers };
    if (opts.o && Object.keys(opts.o).length > 0) obj.o = opts.o;
    else if (opts.o !== undefined && opts.v !== undefined) obj.o = opts.o;
    if (opts.so && Object.keys(opts.so).length > 0) obj.so = opts.so;
    if (opts.oo && Object.keys(opts.oo).length > 0) obj.oo = opts.oo;
    if (opts.v !== undefined) obj.v = opts.v;
    if (opts.q && Object.keys(opts.q).length > 0) obj.q = opts.q;
    if (opts.includeScenarios !== false && hasScenarios) {
      obj.s = compactScenarios;
    }
    if (opts.includeOrdering !== false && hasOrderingAnswers) {
      obj.oa = compactOrderingAnswers;
    }
    if (opts.includeHotspot !== false && hasHotspotAnswers) {
      obj.ha = compactHotspotAnswers;
    }
    if (opts.includeCategorize !== false && hasCategorizeAnswers) {
      obj.ca = compactCategorizeAnswers;
    }
    if (opts.includeNumeric !== false && hasNumericAnswers) {
      obj.na = compactNumericAnswers;
    }
    return obj;
  };

  // 1. Full payload
  const fullJson = JSON.stringify(
    buildBase({
      o: compactOrders,
      so: hasScenarioOrders ? compactScenarioOrders : undefined,
      oo: hasOrderingOrders ? compactOrderingOrders : undefined,
      v: compactVideos,
      q: hasOpen ? compactOpen : undefined,
    }),
  );
  if (fullJson.length <= MAX_SUSPEND_DATA_LENGTH) {
    return fullJson;
  }

  // 2. Integer video timestamps
  const intVideos: Record<string, [number, number, number]> = {};
  for (const [k, v] of Object.entries(compactVideos)) {
    intVideos[k] = [Math.floor(v[0]), v[1], Math.floor(v[2])];
  }
  const intVideoJson = JSON.stringify(
    buildBase({
      o: compactOrders,
      so: hasScenarioOrders ? compactScenarioOrders : undefined,
      oo: hasOrderingOrders ? compactOrderingOrders : undefined,
      v: intVideos,
      q: hasOpen ? compactOpen : undefined,
    }),
  );
  if (intVideoJson.length <= MAX_SUSPEND_DATA_LENGTH) {
    return intVideoJson;
  }

  // 3. Drop video data progressively (v entries one by one)
  const videoKeys = Object.keys(intVideos);
  const partialVideos = { ...intVideos };
  for (const k of videoKeys) {
    delete partialVideos[k];
    const candidate = JSON.stringify(
      buildBase({
        o: compactOrders,
        so: hasScenarioOrders ? compactScenarioOrders : undefined,
        oo: hasOrderingOrders ? compactOrderingOrders : undefined,
        v: Object.keys(partialVideos).length > 0 ? partialVideos : undefined,
        q: hasOpen ? compactOpen : undefined,
      }),
    );
    if (candidate.length <= MAX_SUSPEND_DATA_LENGTH) {
      return candidate;
    }
  }

  // 4. Trim openAnswers text length progressively if still over 4096 chars (keep scenarios s & ordering oa since scored)
  if (hasOpen) {
    for (const limit of [200, 120, 60, 20]) {
      const trimmedOpen: Record<string, [string]> = {};
      for (const [k, v] of Object.entries(compactOpen)) {
        trimmedOpen[k] = [v[0].slice(0, limit)];
      }
      const candidate = JSON.stringify(
        buildBase({
          o: compactOrders,
          so: hasScenarioOrders ? compactScenarioOrders : undefined,
          oo: hasOrderingOrders ? compactOrderingOrders : undefined,
          q: trimmedOpen,
        }),
      );
      if (candidate.length <= MAX_SUSPEND_DATA_LENGTH) {
        return candidate;
      }
    }
  }

  // 5. Drop mcqOrders (o entries one by one) while keeping scored answers & scenarios
  const orderKeys = Object.keys(compactOrders);
  const partialOrders = { ...compactOrders };
  for (const k of orderKeys) {
    delete partialOrders[k];
    const candidate = JSON.stringify(
      buildBase({
        o: Object.keys(partialOrders).length > 0 ? partialOrders : undefined,
      }),
    );
    if (candidate.length <= MAX_SUSPEND_DATA_LENGTH) {
      return candidate;
    }
  }

  // 6. Ultimate safe JSON fallback without ever slicing mid-string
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
  const fallback: Record<string, unknown> = { a: partialAnswers };
  if (hasScenarios) {
    const partialScenarios: Record<string, [number, CompactScenarioTuple[]]> =
      {};
    for (const [k, v] of Object.entries(compactScenarios)) {
      const next = { ...partialScenarios, [k]: v };
      if (
        JSON.stringify({ a: partialAnswers, s: next }).length <=
        MAX_SUSPEND_DATA_LENGTH
      ) {
        partialScenarios[k] = v;
      } else {
        break;
      }
    }
    if (Object.keys(partialScenarios).length > 0) {
      fallback.s = partialScenarios;
    }
  }
  if (hasOrderingAnswers) {
    const partialOrdering: Record<string, [number, number[]]> = {};
    for (const [k, v] of Object.entries(compactOrderingAnswers)) {
      const next = { ...partialOrdering, [k]: v };
      if (
        JSON.stringify({ ...fallback, oa: next }).length <=
        MAX_SUSPEND_DATA_LENGTH
      ) {
        partialOrdering[k] = v;
      } else {
        break;
      }
    }
    if (Object.keys(partialOrdering).length > 0) {
      fallback.oa = partialOrdering;
    }
  }
  if (hasHotspotAnswers) {
    const partialHotspot: Record<
      string,
      [number, number, number[]] | [number, number, number[], number]
    > = {};
    for (const [k, v] of Object.entries(compactHotspotAnswers)) {
      const next = { ...partialHotspot, [k]: v };
      if (
        JSON.stringify({ ...fallback, ha: next }).length <=
        MAX_SUSPEND_DATA_LENGTH
      ) {
        partialHotspot[k] = v;
      } else {
        break;
      }
    }
    if (Object.keys(partialHotspot).length > 0) {
      fallback.ha = partialHotspot;
    }
  }
  if (hasCategorizeAnswers) {
    const partialCat: Record<string, [number, number[]]> = {};
    for (const [k, v] of Object.entries(compactCategorizeAnswers)) {
      const next = { ...partialCat, [k]: v };
      if (
        JSON.stringify({ ...fallback, ca: next }).length <=
        MAX_SUSPEND_DATA_LENGTH
      ) {
        partialCat[k] = v;
      } else {
        break;
      }
    }
    if (Object.keys(partialCat).length > 0) {
      fallback.ca = partialCat;
    }
  }
  if (hasNumericAnswers) {
    const partialNum: Record<string, [number, string]> = {};
    for (const [k, v] of Object.entries(compactNumericAnswers)) {
      const next = { ...partialNum, [k]: v };
      if (
        JSON.stringify({ ...fallback, na: next }).length <=
        MAX_SUSPEND_DATA_LENGTH
      ) {
        partialNum[k] = v;
      } else {
        break;
      }
    }
    if (Object.keys(partialNum).length > 0) {
      fallback.na = partialNum;
    }
  }
  return JSON.stringify(fallback);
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
      so?: Record<string, number[][]>;
      oo?: Record<string, number[]>;
      v?: Record<string, number[]>;
      q?: Record<string, [string, number[]?]>;
      s?: Record<string, [number, Array<[number, number, string?]>]>;
      oa?: Record<string, [number, number[]]>;
      ha?: Record<string, [number, number, number[], number?]>;
      ca?: Record<string, [number, number[]]>;
      na?: Record<string, [number, string]>;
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

    const scenarioOrders: Record<number, number[][]> = {};
    if (parsed.so && typeof parsed.so === 'object') {
      for (const [k, val] of Object.entries(parsed.so)) {
        const idx = Number(k);
        if (Number.isInteger(idx) && Array.isArray(val)) {
          scenarioOrders[idx] = val.map((stepOrd) =>
            Array.isArray(stepOrd)
              ? stepOrd.map(Number).filter(Number.isInteger)
              : [],
          );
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

    const openAnswers: Record<number, OpenQuestionAnswerState> = {};
    if (parsed.q && typeof parsed.q === 'object') {
      for (const [k, val] of Object.entries(parsed.q)) {
        const idx = Number(k);
        if (Number.isInteger(idx) && Array.isArray(val) && typeof val[0] === 'string') {
          const checkedCriteria = Array.isArray(val[1])
            ? val[1].map(Number).filter(Number.isInteger)
            : [];
          openAnswers[idx] = {
            response: val[0],
            submitted: true,
            checkedCriteria,
          };
        }
      }
    }

    const scenarioAnswers: Record<
      number,
      { path: ScenarioPathEntry[]; completed: boolean }
    > = {};
    if (parsed.s && typeof parsed.s === 'object') {
      for (const [k, val] of Object.entries(parsed.s)) {
        const idx = Number(k);
        if (!Number.isInteger(idx) || !Array.isArray(val)) continue;
        const completed = Number(val[0]) === 1;
        const rawPairs = Array.isArray(val[1]) ? val[1] : [];
        const path: ScenarioPathEntry[] = [];
        for (const pair of rawPairs) {
          if (!Array.isArray(pair) || pair.length < 2) continue;
          const stepIndex = Number(pair[0]);
          const choiceIndex = Number(pair[1]);
          if (Number.isInteger(stepIndex) && Number.isInteger(choiceIndex)) {
            const rawRes = pair[2];
            const result: ScenarioChoiceLevel | undefined =
              rawRes === 'correct' || rawRes === 'wrong' ? rawRes : undefined;
            path.push(
              result ? { stepIndex, choiceIndex, result } : { stepIndex, choiceIndex },
            );
          }
        }
        if (path.length > 0 || completed) {
          scenarioAnswers[idx] = { path, completed };
        }
      }
    }

    const orderingOrders: Record<number, number[]> = {};
    if (parsed.oo && typeof parsed.oo === 'object') {
      for (const [k, val] of Object.entries(parsed.oo)) {
        const idx = Number(k);
        if (Number.isInteger(idx) && Array.isArray(val)) {
          orderingOrders[idx] = val.map(Number).filter(Number.isInteger);
        }
      }
    }

    const orderingAnswers: Record<
      number,
      { currentOrder: number[]; submitted: boolean }
    > = {};
    if (parsed.oa && typeof parsed.oa === 'object') {
      for (const [k, val] of Object.entries(parsed.oa)) {
        const idx = Number(k);
        if (!Number.isInteger(idx) || !Array.isArray(val)) continue;
        const submitted = Number(val[0]) === 1;
        const currentOrder = Array.isArray(val[1])
          ? val[1].map(Number).filter(Number.isInteger)
          : [];
        if (currentOrder.length > 0) {
          orderingAnswers[idx] = { currentOrder, submitted };
        }
      }
    }

    const hotspotAnswers: Record<
      number,
      {
        foundIndices: number[];
        wrongTaps: number;
        gaveUp?: boolean;
        completed: boolean;
      }
    > = {};
    if (parsed.ha && typeof parsed.ha === 'object') {
      for (const [k, val] of Object.entries(parsed.ha)) {
        const idx = Number(k);
        if (!Number.isInteger(idx) || !Array.isArray(val)) continue;
        const completed = Number(val[0]) === 1;
        const wrongTaps = Math.max(0, Math.floor(Number(val[1]) || 0));
        const foundIndices = Array.isArray(val[2])
          ? val[2].map(Number).filter(Number.isInteger)
          : [];
        const gaveUp = Number(val[3]) === 1;
        if (completed || foundIndices.length > 0 || wrongTaps > 0) {
          hotspotAnswers[idx] = {
            foundIndices,
            wrongTaps,
            ...(gaveUp ? { gaveUp: true } : {}),
            completed,
          };
        }
      }
    }

    const categorizeAnswers: Record<
      number,
      { assignments: number[]; submitted: boolean }
    > = {};
    if (parsed.ca && typeof parsed.ca === 'object') {
      for (const [k, val] of Object.entries(parsed.ca)) {
        const idx = Number(k);
        if (!Number.isInteger(idx) || !Array.isArray(val)) continue;
        const submitted = Number(val[0]) === 1;
        const assignments = Array.isArray(val[1])
          ? val[1].map((g) => (Number.isInteger(Number(g)) ? Number(g) : -1))
          : [];
        if (assignments.length > 0) {
          categorizeAnswers[idx] = { assignments, submitted };
        }
      }
    }

    const numericAnswers: Record<
      number,
      { rawInput: string; submitted: boolean }
    > = {};
    if (parsed.na && typeof parsed.na === 'object') {
      for (const [k, val] of Object.entries(parsed.na)) {
        const idx = Number(k);
        if (!Number.isInteger(idx) || !Array.isArray(val)) continue;
        const submitted = Number(val[0]) === 1;
        const rawInput = typeof val[1] === 'string' ? val[1].slice(0, 64) : '';
        if (submitted || rawInput.trim()) {
          numericAnswers[idx] = { rawInput, submitted };
        }
      }
    }

    return {
      currentIndex: fallbackIndex,
      answers,
      mcqOrders,
      ...(Object.keys(scenarioOrders).length > 0 ? { scenarioOrders } : {}),
      ...(Object.keys(orderingOrders).length > 0 ? { orderingOrders } : {}),
      videoProgress,
      openAnswers,
      scenarioAnswers,
      ...(Object.keys(orderingAnswers).length > 0 ? { orderingAnswers } : {}),
      ...(Object.keys(hotspotAnswers).length > 0 ? { hotspotAnswers } : {}),
      ...(Object.keys(categorizeAnswers).length > 0 ? { categorizeAnswers } : {}),
      ...(Object.keys(numericAnswers).length > 0 ? { numericAnswers } : {}),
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
    scenarioOrders?: Record<number, number[][]>;
    orderingOrders?: Record<number, number[]>;
    videoProgress: Record<number, VideoProgressState>;
    openAnswers?: Record<number, OpenQuestionAnswerState>;
    scenarioAnswers?: Record<number, ScenarioAnswerState>;
    orderingAnswers?: Record<number, OrderingAnswerState>;
    hotspotAnswers?: Record<number, HotspotAnswerState>;
    categorizeAnswers?: Record<number, CategorizeAnswerState>;
    numericAnswers?: Record<number, NumericAnswerState>;
    commit?: boolean;
  }): void {
    const wrapper = getWrapper();
    if (!wrapper || !this.isConnected()) return;

    try {
      wrapper.set('cmi.core.lesson_location', String(params.cardIndex + 1));
      const serialized = serializeSuspendData({
        answers: params.answers,
        mcqOrders: params.mcqOrders,
        scenarioOrders: params.scenarioOrders,
        orderingOrders: params.orderingOrders,
        videoProgress: params.videoProgress,
        openAnswers: params.openAnswers,
        scenarioAnswers: params.scenarioAnswers,
        orderingAnswers: params.orderingAnswers,
        hotspotAnswers: params.hotspotAnswers,
        categorizeAnswers: params.categorizeAnswers,
        numericAnswers: params.numericAnswers,
      });
      wrapper.set('cmi.suspend_data', serialized);
      if (params.commit !== false) {
        wrapper.save();
      }
    } catch {
      // Safe no-op
    }
  }

  public recordOpenQuestionInteraction(params: {
    cardId: string;
    response: string;
  }): void {
    const wrapper = getWrapper();
    if (!wrapper || !this.isConnected()) return;

    try {
      const rawCount = wrapper.get('cmi.interactions._count');
      const countNum = parseInt(String(rawCount ?? '').trim(), 10);
      const n = Number.isFinite(countNum) && countNum >= 0 ? countNum : 0;
      const safeId = (params.cardId || `open_${n + 1}`)
        .replace(/[^A-Za-z0-9._-]/g, '_')
        .slice(0, 255);
      const safeResponse = toSingleLineText(params.response ?? '').slice(0, 255);

      wrapper.set(`cmi.interactions.${n}.id`, safeId);
      wrapper.set(`cmi.interactions.${n}.type`, 'fill-in');
      wrapper.set(`cmi.interactions.${n}.student_response`, safeResponse);
      wrapper.save();
    } catch {
      // LMS không hỗ trợ cmi.interactions → bỏ qua, không báo lỗi
    }
  }

  public recordBranchingStepInteraction(params: {
    cardId: string;
    stepIndex: number;
    choiceIndex: number;
    result: ScenarioChoiceLevel;
  }): void {
    const wrapper = getWrapper();
    if (!wrapper || !this.isConnected()) return;

    try {
      const rawCount = wrapper.get('cmi.interactions._count');
      const countNum = parseInt(String(rawCount ?? '').trim(), 10);
      const n = Number.isFinite(countNum) && countNum >= 0 ? countNum : 0;
      const baseId = (params.cardId || `branch_${n + 1}`).replace(
        /[^A-Za-z0-9._-]/g,
        '_',
      );
      const safeId = `${baseId}_s${params.stepIndex + 1}`.slice(0, 255);
      const safeResult: ScenarioChoiceLevel =
        params.result === 'correct' ? 'correct' : 'wrong';

      wrapper.set(`cmi.interactions.${n}.id`, safeId);
      wrapper.set(`cmi.interactions.${n}.type`, 'choice');
      wrapper.set(
        `cmi.interactions.${n}.student_response`,
        String(params.choiceIndex + 1),
      );
      wrapper.set(`cmi.interactions.${n}.result`, safeResult);
      wrapper.save();
    } catch {
      // LMS không hỗ trợ cmi.interactions → bỏ qua, không báo lỗi
    }
  }

  public recordOrderingInteraction(params: {
    cardId: string;
    order: number[];
    isCorrect: boolean;
  }): void {
    const wrapper = getWrapper();
    if (!wrapper || !this.isConnected()) return;

    try {
      const rawCount = wrapper.get('cmi.interactions._count');
      const countNum = parseInt(String(rawCount ?? '').trim(), 10);
      const n = Number.isFinite(countNum) && countNum >= 0 ? countNum : 0;
      const safeId = (params.cardId || `ordering_${n + 1}`)
        .replace(/[^A-Za-z0-9._-]/g, '_')
        .slice(0, 255);
      const safeResponse = params.order
        .map((origIdx) => String(origIdx + 1))
        .join(',')
        .slice(0, 255);

      wrapper.set(`cmi.interactions.${n}.id`, safeId);
      wrapper.set(`cmi.interactions.${n}.type`, 'sequencing');
      wrapper.set(`cmi.interactions.${n}.student_response`, safeResponse);
      wrapper.set(
        `cmi.interactions.${n}.result`,
        params.isCorrect ? 'correct' : 'wrong',
      );
      wrapper.save();
    } catch {
      // LMS không hỗ trợ cmi.interactions → bỏ qua, không báo lỗi
    }
  }

  public recordHotspotInteraction(params: {
    cardId: string;
    foundCount: number;
    totalCount: number;
    wrongTaps: number;
    isCorrect: boolean;
  }): void {
    const wrapper = getWrapper();
    if (!wrapper || !this.isConnected()) return;

    try {
      const rawCount = wrapper.get('cmi.interactions._count');
      const countNum = parseInt(String(rawCount ?? '').trim(), 10);
      const n = Number.isFinite(countNum) && countNum >= 0 ? countNum : 0;
      const safeId = (params.cardId || `hotspot_${n + 1}`)
        .replace(/[^A-Za-z0-9._-]/g, '_')
        .slice(0, 255);
      const safeResponse = `found:${params.foundCount}/${params.totalCount};wrong:${params.wrongTaps}`.slice(
        0,
        255,
      );

      wrapper.set(`cmi.interactions.${n}.id`, safeId);
      wrapper.set(`cmi.interactions.${n}.type`, 'other');
      wrapper.set(`cmi.interactions.${n}.student_response`, safeResponse);
      wrapper.set(
        `cmi.interactions.${n}.result`,
        params.isCorrect ? 'correct' : 'wrong',
      );
      wrapper.save();
    } catch {
      // LMS không hỗ trợ cmi.interactions → bỏ qua, không báo lỗi
    }
  }

  public recordCategorizeInteraction(params: {
    cardId: string;
    assignments: number[];
    isCorrect: boolean;
  }): void {
    const wrapper = getWrapper();
    if (!wrapper || !this.isConnected()) return;

    try {
      const rawCount = wrapper.get('cmi.interactions._count');
      const countNum = parseInt(String(rawCount ?? '').trim(), 10);
      const n = Number.isFinite(countNum) && countNum >= 0 ? countNum : 0;
      const safeId = (params.cardId || `categorize_${n + 1}`)
        .replace(/[^A-Za-z0-9._-]/g, '_')
        .slice(0, 255);
      const safeResponse = params.assignments
        .map((g, i) => `${i + 1}.${g + 1}`)
        .join(',')
        .slice(0, 255);

      wrapper.set(`cmi.interactions.${n}.id`, safeId);
      wrapper.set(`cmi.interactions.${n}.type`, 'matching');
      wrapper.set(`cmi.interactions.${n}.student_response`, safeResponse);
      wrapper.set(
        `cmi.interactions.${n}.result`,
        params.isCorrect ? 'correct' : 'wrong',
      );
      wrapper.save();
    } catch {
      // LMS không hỗ trợ cmi.interactions → bỏ qua, không báo lỗi
    }
  }

  public recordNumericInteraction(params: {
    cardId: string;
    response: string;
    isCorrect: boolean;
  }): void {
    const wrapper = getWrapper();
    if (!wrapper || !this.isConnected()) return;

    try {
      const rawCount = wrapper.get('cmi.interactions._count');
      const countNum = parseInt(String(rawCount ?? '').trim(), 10);
      const n = Number.isFinite(countNum) && countNum >= 0 ? countNum : 0;
      const safeId = (params.cardId || `numeric_${n + 1}`)
        .replace(/[^A-Za-z0-9._-]/g, '_')
        .slice(0, 255);
      const safeResponse = toSingleLineText(params.response ?? '').slice(0, 255);

      wrapper.set(`cmi.interactions.${n}.id`, safeId);
      wrapper.set(`cmi.interactions.${n}.type`, 'numeric');
      wrapper.set(`cmi.interactions.${n}.student_response`, safeResponse);
      wrapper.set(
        `cmi.interactions.${n}.result`,
        params.isCorrect ? 'correct' : 'wrong',
      );
      wrapper.save();
    } catch {
      // LMS không hỗ trợ cmi.interactions → bỏ qua, không báo lỗi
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
    scenarioOrders?: Record<number, number[][]>;
    orderingOrders?: Record<number, number[]>;
    videoProgress: Record<number, VideoProgressState>;
    openAnswers?: Record<number, OpenQuestionAnswerState>;
    scenarioAnswers?: Record<number, ScenarioAnswerState>;
    orderingAnswers?: Record<number, OrderingAnswerState>;
    hotspotAnswers?: Record<number, HotspotAnswerState>;
    categorizeAnswers?: Record<number, CategorizeAnswerState>;
    numericAnswers?: Record<number, NumericAnswerState>;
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
          scenarioOrders: params.scenarioOrders,
          orderingOrders: params.orderingOrders,
          videoProgress: params.videoProgress,
          openAnswers: params.openAnswers,
          scenarioAnswers: params.scenarioAnswers,
          orderingAnswers: params.orderingAnswers,
          hotspotAnswers: params.hotspotAnswers,
          categorizeAnswers: params.categorizeAnswers,
          numericAnswers: params.numericAnswers,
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
