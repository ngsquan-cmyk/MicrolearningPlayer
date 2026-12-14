import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  List as ListIcon,
  Lock,
  LogOut,
  Menu,
  PanelRightClose,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  CategorizeAnswerState,
  HotspotAnswerState,
  HtmlAttemptRecord,
  HtmlLearnerInfo,
  LessonCard,
  LessonContent,
  McqAnswerState,
  NumericAnswerState,
  OpenQuestionAnswerState,
  OrderingAnswerState,
  ScenarioAnswerState,
  VideoProgressState,
  WrongAnswerDetail,
} from '../types/lesson';
import { scormService } from '../scorm/scormService';
import { MediaResolverProvider } from '../context/MediaContext';
import {
  buildFilledGoogleFormUrl,
  clearHtmlProgress,
  formatCopyResultLine,
  formatLocalDateTime,
  formatLocalYyyyMmDd,
  formatTimeHm,
  generateVerificationCode,
  saveHtmlAttempt,
  saveHtmlProgress,
} from '../utils/htmlResultStorage';
import { applyKeepTogether, toSingleLineText } from '../utils/keepTogether';
import { TitleCard } from './cards/TitleCard';
import { TextImageCard } from './cards/TextImageCard';
import { ListCard } from './cards/ListCard';
import { FlipCard } from './cards/FlipCard';
import { VideoCard } from './cards/VideoCard';
import { StepsCard } from './cards/StepsCard';
import { McqCard } from './cards/McqCard';
import { McqMultiCard } from './cards/McqMultiCard';
import { OpenQuestionCard } from './cards/OpenQuestionCard';
import { OrderingCard } from './cards/OrderingCard';
import { HotspotCard } from './cards/HotspotCard';
import { CategorizeCard } from './cards/CategorizeCard';
import { NumericCard } from './cards/NumericCard';
import { ScenarioCard } from './cards/ScenarioCard';
import { RoleplayCard } from './cards/RoleplayCard';
import { SummaryCard } from './cards/SummaryCard';
import {
  PLAYER_ZOOM_LABELS,
  PlayerZoomLevel,
  loadPlayerZoomLevel,
  resolveCardBodyFontSizePx,
  savePlayerZoomLevel,
} from '../utils/fontSize';
import { stripRichTextMarkers } from '../utils/richText';
import {
  findBestScenarioPath,
  getScenarioLevelShortLabel,
  normalizeScenarioChoiceLevel,
} from '../utils/scenarioUtils';
import { evaluateOrderingAnswer } from '../utils/orderingUtils';
import { evaluateCategorizeAnswer } from '../utils/categorizeUtils';
import {
  evaluateNumericAnswer,
  formatNumericWithUnit,
} from '../utils/numericUtils';

interface PlayerProps {
  lesson: LessonContent;
  cards: LessonCard[];
  initialIndex?: number;
  initialAnswers?: Record<number, McqAnswerState>;
  initialMcqOrders?: Record<number, number[]>;
  initialScenarioOrders?: Record<number, number[][]>;
  initialOrderingOrders?: Record<number, number[]>;
  initialVideoProgress?: Record<number, VideoProgressState>;
  initialOpenAnswers?: Record<number, OpenQuestionAnswerState>;
  initialScenarioAnswers?: Record<number, ScenarioAnswerState>;
  initialOrderingAnswers?: Record<number, OrderingAnswerState>;
  initialHotspotAnswers?: Record<number, HotspotAnswerState>;
  initialCategorizeAnswers?: Record<number, CategorizeAnswerState>;
  initialNumericAnswers?: Record<number, NumericAnswerState>;
  assetUrls?: Record<string, string>;
  onBackToEditor?: () => void;
  htmlMode?: boolean;
  htmlLearner?: HtmlLearnerInfo | null;
  initialHtmlAttempt?: HtmlAttemptRecord | null;
  onHtmlRetry?: () => void;
  unlockAllCards?: boolean;
  compactMobileFrame?: boolean;
  fillContainer?: boolean;
}

const OUTLINE_COLLAPSED_STORAGE_KEY = 'mm_player_outline_collapsed';
const WIDE_SCREEN_SCALE = 1.12;
const SHORT_FRAME_HEIGHT_PX = 650;

function detectEmbeddedInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    // Cross-origin iframe throws SecurityError when reading window.top
    return true;
  }
}

function loadOutlineCollapsed(): boolean {
  try {
    return window.localStorage.getItem(OUTLINE_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveOutlineCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(
      OUTLINE_COLLAPSED_STORAGE_KEY,
      collapsed ? '1' : '0',
    );
  } catch {
    // Ignore storage quota / privacy errors
  }
}

function truncateOutlineText(raw: string, maxChars = 40): string {
  const cleaned = stripRichTextMarkers(raw).replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars).trimEnd()}…`;
}

function getCardLabel(card: LessonCard, index: number): string {
  const custom = toSingleLineText(card.outlineTitle ?? '');
  if (custom) return custom;

  switch (card.type) {
    case 'title':
      return toSingleLineText(stripRichTextMarkers(card.title));
    case 'text_image':
      return toSingleLineText(stripRichTextMarkers(card.title));
    case 'list':
      return toSingleLineText(stripRichTextMarkers(card.title));
    case 'flip':
      return toSingleLineText(stripRichTextMarkers(card.title));
    case 'video':
      return toSingleLineText(stripRichTextMarkers(card.title));
    case 'steps':
      return toSingleLineText(stripRichTextMarkers(card.title));
    case 'mcq':
    case 'mcq_multi': {
      const preview = truncateOutlineText(card.question, 40);
      return preview || `Câu hỏi ${index + 1}`;
    }
    case 'open_question': {
      const preview = truncateOutlineText(card.question, 40);
      return preview || `Câu hỏi mở ${index + 1}`;
    }
    case 'ordering': {
      const preview = truncateOutlineText(card.question, 40);
      return preview || `Sắp xếp ${index + 1}`;
    }
    case 'hotspot':
      return (
        toSingleLineText(stripRichTextMarkers(card.title)) ||
        `Tìm lỗi ${index + 1}`
      );
    case 'categorize': {
      const preview = truncateOutlineText(card.question, 40);
      return preview || `Phân loại ${index + 1}`;
    }
    case 'numeric': {
      const preview = truncateOutlineText(card.question, 40);
      return preview || `Tính nhanh ${index + 1}`;
    }
    case 'scenario':
      return (
        toSingleLineText(stripRichTextMarkers(card.title)) ||
        `Tình huống ${index + 1}`
      );
    case 'roleplay':
      return (
        toSingleLineText(stripRichTextMarkers(card.title)) ||
        `Đóng vai ${index + 1}`
      );
    case 'summary':
      return 'Tổng kết bài học';
  }
}

function getCardTypeName(card: LessonCard): string {
  switch (card.type) {
    case 'title':
      return 'Mở đầu';
    case 'text_image':
      return 'Kiến thức';
    case 'list':
      return 'Danh sách';
    case 'flip':
      return 'Lật thẻ';
    case 'video':
      return 'Video';
    case 'steps':
      return 'Các bước';
    case 'mcq':
      return 'Trắc nghiệm';
    case 'mcq_multi':
      return card.variant === 'true_false' ? 'Đúng / Sai' : 'Nhiều đáp án';
    case 'open_question':
      return 'Câu hỏi mở';
    case 'ordering':
      return 'Sắp xếp thứ tự';
    case 'hotspot':
      return 'Tìm lỗi trên ảnh';
    case 'categorize':
      return 'Phân loại';
    case 'numeric':
      return 'Tính nhanh';
    case 'scenario':
      return 'Tình huống';
    case 'roleplay':
      return 'Đóng vai';
    case 'summary':
      return 'Tổng kết';
  }
}

export function Player({
  lesson,
  cards,
  initialIndex = 0,
  initialAnswers = {},
  initialMcqOrders = {},
  initialScenarioOrders = {},
  initialOrderingOrders = {},
  initialVideoProgress = {},
  initialOpenAnswers = {},
  initialScenarioAnswers = {},
  initialOrderingAnswers = {},
  initialHotspotAnswers = {},
  initialCategorizeAnswers = {},
  initialNumericAnswers = {},
  assetUrls = {},
  onBackToEditor,
  htmlMode = false,
  htmlLearner = null,
  initialHtmlAttempt = null,
  onHtmlRetry,
  unlockAllCards = false,
  compactMobileFrame = false,
  fillContainer = false,
}: PlayerProps) {
  const [fontZoom, setFontZoom] = useState<PlayerZoomLevel>(() =>
    loadPlayerZoomLevel(),
  );
  const [isDesktopOutlineCollapsed, setIsDesktopOutlineCollapsed] =
    useState<boolean>(() => loadOutlineCollapsed());
  const [isWideDesktop, setIsWideDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(min-width: 1600px)').matches;
  });
  const [isInIframe] = useState<boolean>(() => detectEmbeddedInIframe());
  const [isShortFrame, setIsShortFrame] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerHeight < SHORT_FRAME_HEIGHT_PX;
  });
  const [isLandscapeMobileViewport, setIsLandscapeMobileViewport] =
    useState<boolean>(() => {
      if (typeof window === 'undefined') return false;
      return window.innerWidth > window.innerHeight && window.innerHeight < 500;
    });
  const [isVideoOverlayOpen, setIsVideoOverlayOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1600px)');
    const onChange = (e: MediaQueryListEvent) => setIsWideDesktop(e.matches);
    setIsWideDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateViewportMetrics = () => {
      setIsShortFrame(window.innerHeight < SHORT_FRAME_HEIGHT_PX);
      setIsLandscapeMobileViewport(
        window.innerWidth > window.innerHeight && window.innerHeight < 500,
      );
    };
    updateViewportMetrics();
    window.addEventListener('resize', updateViewportMetrics);
    window.addEventListener('orientationchange', updateViewportMetrics);
    return () => {
      window.removeEventListener('resize', updateViewportMetrics);
      window.removeEventListener('orientationchange', updateViewportMetrics);
    };
  }, []);

  const isEmbeddedLms = isInIframe && !onBackToEditor;
  const isCompactChrome = isEmbeddedLms && isShortFrame;

  // Khóa cuộn html/body khi chạy trong khung eLearning để chỉ có 1 vùng cuộn duy nhất
  useEffect(() => {
    if (!isEmbeddedLms || fillContainer || typeof document === 'undefined') {
      return;
    }
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlHeight = html.style.height;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyHeight = body.style.height;
    const prevBodyMinHeight = body.style.minHeight;

    html.style.overflow = 'hidden';
    html.style.height = '100%';
    body.style.overflow = 'hidden';
    body.style.height = '100%';
    body.style.minHeight = '0';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.height = prevHtmlHeight;
      body.style.overflow = prevBodyOverflow;
      body.style.height = prevBodyHeight;
      body.style.minHeight = prevBodyMinHeight;
    };
  }, [isEmbeddedLms, fillContainer]);

  const handleToggleDesktopOutline = useCallback(() => {
    setIsDesktopOutlineCollapsed((prev) => {
      const next = !prev;
      saveOutlineCollapsed(next);
      return next;
    });
  }, []);

  const handleChangeFontZoom = useCallback((delta: -1 | 1) => {
    setFontZoom((prev) => {
      const next = Math.max(0, Math.min(2, prev + delta)) as PlayerZoomLevel;
      savePlayerZoomLevel(next);
      return next;
    });
  }, []);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [answers, setAnswers] =
    useState<Record<number, McqAnswerState>>(initialAnswers);
  const [mcqOrders] = useState<Record<number, number[]>>(
    () => initialMcqOrders,
  );
  const [scenarioOrders] = useState<Record<number, number[][]>>(
    () => initialScenarioOrders,
  );
  const [orderingOrders] = useState<Record<number, number[]>>(
    () => initialOrderingOrders,
  );
  const [videoProgress, setVideoProgress] =
    useState<Record<number, VideoProgressState>>(initialVideoProgress);
  const [openAnswers, setOpenAnswers] =
    useState<Record<number, OpenQuestionAnswerState>>(initialOpenAnswers);
  const [scenarioAnswers, setScenarioAnswers] = useState<
    Record<number, ScenarioAnswerState>
  >(initialScenarioAnswers);
  const [orderingAnswers, setOrderingAnswers] = useState<
    Record<number, OrderingAnswerState>
  >(initialOrderingAnswers);
  const [hotspotAnswers, setHotspotAnswers] = useState<
    Record<number, HotspotAnswerState>
  >(initialHotspotAnswers);
  const [categorizeAnswers, setCategorizeAnswers] = useState<
    Record<number, CategorizeAnswerState>
  >(initialCategorizeAnswers);
  const [numericAnswers, setNumericAnswers] = useState<
    Record<number, NumericAnswerState>
  >(initialNumericAnswers);
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [isOutlineOpen, setIsOutlineOpen] = useState(false);
  const [showSummaryReview, setShowSummaryReview] = useState(false);
  const [isExited, setIsExited] = useState(false);
  const [htmlAttempt, setHtmlAttempt] = useState<HtmlAttemptRecord | null>(
    () => initialHtmlAttempt ?? null,
  );
  const [copySuccess, setCopySuccess] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hasRecordedCompletionRef = useRef(false);
  const hasGeneratedHtmlAttemptRef = useRef(Boolean(initialHtmlAttempt));
  const copyTimeoutRef = useRef<number | null>(null);

  const freeNav = Boolean(lesson.settings?.freeNav) || unlockAllCards;
  const mustWatchDefault = Boolean(lesson.settings?.mustWatchVideo);
  const passScore = lesson.settings?.passScore ?? 80;
  const applyWideScale = isWideDesktop && !compactMobileFrame;
  const showDesktopOutline = !compactMobileFrame && !isDesktopOutlineCollapsed;

  const primaryColor = lesson.theme?.primary || '#C8102E';
  const accentColor = lesson.theme?.accent || '#0068B8';

  const currentCard = cards[currentIndex];
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === cards.length - 1;
  const isSummary = currentCard?.type === 'summary';

  const hasTest = useMemo(
    () =>
      cards.some(
        (card) =>
          card.type === 'mcq' ||
          card.type === 'mcq_multi' ||
          card.type === 'ordering' ||
          card.type === 'hotspot' ||
          card.type === 'categorize' ||
          card.type === 'numeric' ||
          card.type === 'scenario' ||
          card.type === 'roleplay',
      ),
    [cards],
  );

  const { earnedPoints, totalPoints, wrongAnswers } = useMemo(() => {
    let earned = 0;
    let total = 0;
    const wrong: WrongAnswerDetail[] = [];

    cards.forEach((card, idx) => {
      if (card.type === 'scenario' || card.type === 'roleplay') {
        const pts = card.points ?? 1;
        total += pts;
        const ans = scenarioAnswers[idx];
        if (ans?.completed) {
          earned += ans.pointsEarned;
          if (ans.scoreRatio < 1) {
            const pct = Math.round(ans.scoreRatio * 100);
            const chosenSummary = ans.path
              .map((entry) => {
                const choice =
                  card.steps[entry.stepIndex]?.choices[entry.choiceIndex];
                if (!choice) return '';
                return `Lượt ${entry.stepIndex + 1}/${card.steps.length}: ${stripRichTextMarkers(choice.text)} (${getScenarioLevelShortLabel(choice.level)})`;
              })
              .filter(Boolean)
              .join(' → ');
            const bestSummary = findBestScenarioPath(card.steps)
              .map((entry) => {
                const choice =
                  card.steps[entry.stepIndex]?.choices[entry.choiceIndex];
                if (!choice) return '';
                return `Lượt ${entry.stepIndex + 1}/${card.steps.length}: ${stripRichTextMarkers(choice.text)}`;
              })
              .filter(Boolean)
              .join(' → ');

            wrong.push({
              cardIndex: idx,
              question: `${
                card.title ||
                (card.type === 'roleplay'
                  ? `Đóng vai ${idx + 1}`
                  : `Tình huống ${idx + 1}`)
              } (${pct}%)`,
              selectedOptionText: chosenSummary || `Đạt ${pct}% điểm`,
              correctOptionText:
                bestSummary ||
                (card.type === 'roleplay'
                  ? 'Xem lại câu trả lời đúng trong thẻ đóng vai'
                  : 'Xem lại đáp án đúng trong thẻ tình huống'),
            });
          }
        }
        return;
      }

      if (card.type === 'ordering') {
        const pts = card.points ?? 1;
        total += pts;
        const ans = orderingAnswers[idx];
        if (ans?.submitted) {
          earned += ans.pointsEarned;
          if (!ans.isCorrect) {
            const learnerSeq = ans.currentOrder
              .map(
                (origIdx, pos) =>
                  `${pos + 1}. ${stripRichTextMarkers(card.items[origIdx] ?? '')}`,
              )
              .join(' → ');
            const correctSeq = card.items
              .map((txt, pos) => `${pos + 1}. ${stripRichTextMarkers(txt)}`)
              .join(' → ');
            wrong.push({
              cardIndex: idx,
              context: card.context,
              question: `${card.question} (${ans.correctCount}/${ans.totalCount} bước đúng)`,
              selectedOptionText: learnerSeq,
              correctOptionText: correctSeq,
              explain: card.explain,
            });
          }
        }
        return;
      }

      if (card.type === 'hotspot') {
        const pts = card.points ?? 1;
        total += pts;
        const ans = hotspotAnswers[idx];
        if (ans?.completed) {
          earned += ans.pointsEarned;
          if (!ans.isCorrect) {
            const foundSet = new Set(ans.foundIndices);
            const foundNames = ans.foundIndices
              .map((zIdx) => card.zones[zIdx]?.name || `Lỗi #${zIdx + 1}`)
              .join('; ');
            const missedNames = card.zones
              .map((z, zIdx) =>
                foundSet.has(zIdx) ? '' : z.name || `Lỗi #${zIdx + 1}`,
              )
              .filter(Boolean)
              .join('; ');
            wrong.push({
              cardIndex: idx,
              question: `${card.title || `Tìm lỗi ${idx + 1}`} (${ans.foundCount}/${ans.totalCount} lỗi)`,
              selectedOptionText: foundNames
                ? `Đã tìm: ${foundNames}`
                : 'Chưa tìm được lỗi nào',
              correctOptionText: missedNames
                ? `Bỏ sót: ${missedNames}`
                : card.zones.map((z, zIdx) => z.name || `Lỗi #${zIdx + 1}`).join('; '),
            });
          }
        }
        return;
      }

      if (card.type === 'categorize') {
        const pts = card.points ?? 1;
        total += pts;
        const ans = categorizeAnswers[idx];
        if (ans?.submitted) {
          earned += ans.pointsEarned;
          if (!ans.isCorrect) {
            const wrongItems = card.items
              .map((item, iIdx) => {
                const chosenIdx = ans.assignments[iIdx];
                if (chosenIdx === item.groupIndex) return null;
                const itemLabel =
                  stripRichTextMarkers(item.text) || `Mục #${iIdx + 1}`;
                const chosenName =
                  chosenIdx >= 0 && card.groups[chosenIdx]
                    ? card.groups[chosenIdx]
                    : 'Chưa xếp';
                const correctName =
                  card.groups[item.groupIndex] ?? `Nhóm ${item.groupIndex + 1}`;
                return { itemLabel, chosenName, correctName };
              })
              .filter(Boolean) as Array<{
              itemLabel: string;
              chosenName: string;
              correctName: string;
            }>;

            wrong.push({
              cardIndex: idx,
              question: `${card.question} (${ans.correctCount}/${ans.totalCount} mục đúng)`,
              selectedOptionText: wrongItems
                .map((w) => `${w.itemLabel} → ${w.chosenName}`)
                .join('; '),
              correctOptionText: wrongItems
                .map((w) => `${w.itemLabel} → ${w.correctName}`)
                .join('; '),
              explain: card.explain,
            });
          }
        }
        return;
      }

      if (card.type === 'numeric') {
        const pts = card.points ?? 1;
        total += pts;
        const ans = numericAnswers[idx];
        if (ans?.submitted) {
          earned += ans.pointsEarned;
          if (!ans.isCorrect) {
            const selectedText =
              ans.numericValue !== null
                ? formatNumericWithUnit(ans.numericValue, card.unit)
                : ans.rawInput.trim() || '(Chưa nhập)';
            wrong.push({
              cardIndex: idx,
              context: card.context,
              question: card.question,
              selectedOptionText: selectedText,
              correctOptionText: formatNumericWithUnit(card.answer, card.unit),
              explain: card.stepsExplain,
            });
          }
        }
        return;
      }

      if (card.type !== 'mcq' && card.type !== 'mcq_multi') return;
      const pts = card.points ?? 1;
      total += pts;
      const ans = answers[idx];
      if (ans) {
        earned += ans.pointsEarned;
        if (!ans.isCorrect) {
          if (card.type === 'mcq') {
            wrong.push({
              cardIndex: idx,
              context: card.context,
              question: card.question,
              selectedOptionText: card.options[ans.selectedIndex] ?? '',
              correctOptionText: card.options[card.answer] ?? '',
              explain: card.explain,
            });
          } else {
            const chosenTexts = (ans.selectedIndices ?? [])
              .map((i) => card.options[i])
              .filter(Boolean)
              .join('; ');
            const correctTexts = card.answers
              .map((i) => card.options[i])
              .filter(Boolean)
              .join('; ');
            wrong.push({
              cardIndex: idx,
              context: card.context,
              question: card.question,
              selectedOptionText: chosenTexts,
              correctOptionText: correctTexts,
              explain: card.explain,
            });
          }
        }
      }
    });

    return { earnedPoints: earned, totalPoints: total, wrongAnswers: wrong };
  }, [answers, cards, categorizeAnswers, hotspotAnswers, numericAnswers, orderingAnswers, scenarioAnswers]);

  // Determine whether completion criteria are met right now
  const isCompletionSatisfied = useMemo(() => {
    if (hasTest) {
      const allScoredDone = cards.every((card, idx) => {
        if (card.type === 'mcq' || card.type === 'mcq_multi') {
          return answers[idx] !== undefined;
        }
        if (card.type === 'ordering') {
          return Boolean(orderingAnswers[idx]?.submitted);
        }
        if (card.type === 'hotspot') {
          return Boolean(hotspotAnswers[idx]?.completed);
        }
        if (card.type === 'categorize') {
          return Boolean(categorizeAnswers[idx]?.submitted);
        }
        if (card.type === 'numeric') {
          return Boolean(numericAnswers[idx]?.submitted);
        }
        if (card.type === 'scenario' || card.type === 'roleplay') {
          return Boolean(scenarioAnswers[idx]?.completed);
        }
        return true;
      });
      return isSummary && allScoredDone;
    }

    const allRequiredVideosDone = cards.every((card, idx) => {
      if (card.type !== 'video') return true;
      const mustWatch = card.mustWatch ?? mustWatchDefault;
      return !mustWatch || Boolean(videoProgress[idx]?.completed);
    });
    const allOpenDone = cards.every(
      (card, idx) =>
        card.type !== 'open_question' || Boolean(openAnswers[idx]?.submitted),
    );
    return isLast && allRequiredVideosDone && allOpenDone;
  }, [
    answers,
    cards,
    categorizeAnswers,
    hasTest,
    hotspotAnswers,
    isLast,
    isSummary,
    mustWatchDefault,
    numericAnswers,
    openAnswers,
    orderingAnswers,
    scenarioAnswers,
    videoProgress,
  ]);

  // Latched completion flag: once true, stays true for the entire session even if navigating back
  const hasCompletedOnceRef = useRef(false);
  const [hasCompletedOnce, setHasCompletedOnce] = useState(false);

  const latestStateRef = useRef({
    currentIndex,
    answers,
    mcqOrders,
    scenarioOrders,
    orderingOrders,
    videoProgress,
    openAnswers,
    scenarioAnswers,
    orderingAnswers,
    hotspotAnswers,
    categorizeAnswers,
    numericAnswers,
    hasCompletedOnce,
    isExited,
  });
  latestStateRef.current = {
    currentIndex,
    answers,
    mcqOrders,
    scenarioOrders,
    orderingOrders,
    videoProgress,
    openAnswers,
    scenarioAnswers,
    orderingAnswers,
    hotspotAnswers,
    categorizeAnswers,
    numericAnswers,
    hasCompletedOnce,
    isExited,
  };

  useEffect(() => {
    if (!isCompletionSatisfied || hasRecordedCompletionRef.current) return;
    hasRecordedCompletionRef.current = true;
    hasCompletedOnceRef.current = true;
    latestStateRef.current.hasCompletedOnce = true;
    setHasCompletedOnce(true);

    if (hasTest) {
      const rawScorePercent =
        totalPoints > 0 ? (earnedPoints / totalPoints) * 100 : 100;
      const passed = totalPoints === 0 || rawScorePercent >= passScore;
      scormService.recordCompletion({
        hasTest: true,
        scorePercent: Math.floor(rawScorePercent),
        passed,
      });
    } else {
      scormService.recordCompletion({ hasTest: false });
    }
  }, [earnedPoints, hasTest, isCompletionSatisfied, passScore, totalPoints]);

  useEffect(() => {
    if (!htmlMode || !isSummary || !htmlLearner) return;
    if (hasGeneratedHtmlAttemptRef.current) return;
    hasGeneratedHtmlAttemptRef.current = true;

    const rawScorePercent =
      totalPoints > 0 ? (earnedPoints / totalPoints) * 100 : 100;
    const scorePercent = Math.floor(rawScorePercent);
    const passed = totalPoints === 0 || rawScorePercent >= passScore;
    const now = new Date();
    const completedAtIso = formatLocalYyyyMmDd(now);
    const completedAtDisplay = formatLocalDateTime(now);
    const verificationCode = generateVerificationCode(
      htmlLearner.employeeId,
      lesson.id,
      scorePercent,
      completedAtIso,
    );

    const record: HtmlAttemptRecord = {
      lessonId: lesson.id,
      learnerName: htmlLearner.fullName,
      employeeId: htmlLearner.employeeId,
      scorePercent,
      earnedPoints,
      totalPoints,
      passed,
      completedAtIso,
      completedAtDisplay,
      verificationCode,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      openAnswers,
      scenarioAnswers,
      orderingAnswers,
      hotspotAnswers,
      categorizeAnswers,
      numericAnswers,
    };
    saveHtmlAttempt(lesson.id, record);
    clearHtmlProgress(lesson.id);
    setHtmlAttempt(record);
  }, [
    answers,
    categorizeAnswers,
    earnedPoints,
    hotspotAnswers,
    htmlLearner,
    htmlMode,
    isSummary,
    lesson.id,
    mcqOrders,
    numericAnswers,
    openAnswers,
    orderingAnswers,
    orderingOrders,
    passScore,
    scenarioAnswers,
    scenarioOrders,
    totalPoints,
  ]);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  const persistHtmlProgress = useCallback(
    (nextState?: {
      cardIndex?: number;
      answers?: Record<number, McqAnswerState>;
      videoProgress?: Record<number, VideoProgressState>;
      openAnswers?: Record<number, OpenQuestionAnswerState>;
      scenarioAnswers?: Record<number, ScenarioAnswerState>;
      orderingAnswers?: Record<number, OrderingAnswerState>;
      hotspotAnswers?: Record<number, HotspotAnswerState>;
      categorizeAnswers?: Record<number, CategorizeAnswerState>;
      numericAnswers?: Record<number, NumericAnswerState>;
    }) => {
      if (!htmlMode || !htmlLearner || hasGeneratedHtmlAttemptRef.current) {
        return;
      }
      const snap = latestStateRef.current;
      saveHtmlProgress(lesson.id, {
        lessonId: lesson.id,
        learnerName: htmlLearner.fullName,
        employeeId: htmlLearner.employeeId,
        cardIndex: nextState?.cardIndex ?? snap.currentIndex,
        answers: nextState?.answers ?? snap.answers,
        mcqOrders: snap.mcqOrders,
        scenarioOrders: snap.scenarioOrders,
        orderingOrders: snap.orderingOrders,
        videoProgress: nextState?.videoProgress ?? snap.videoProgress,
        openAnswers: nextState?.openAnswers ?? snap.openAnswers,
        scenarioAnswers: nextState?.scenarioAnswers ?? snap.scenarioAnswers,
        orderingAnswers: nextState?.orderingAnswers ?? snap.orderingAnswers,
        hotspotAnswers: nextState?.hotspotAnswers ?? snap.hotspotAnswers,
        categorizeAnswers: nextState?.categorizeAnswers ?? snap.categorizeAnswers,
        numericAnswers: nextState?.numericAnswers ?? snap.numericAnswers,
        updatedAt: Date.now(),
      });
    },
    [htmlLearner, htmlMode, lesson.id],
  );

  const isInitialMountRef = useRef(true);
  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    const snap = latestStateRef.current;
    scormService.saveProgress({
      cardIndex: currentIndex,
      answers: snap.answers,
      mcqOrders: snap.mcqOrders,
      scenarioOrders: snap.scenarioOrders,
      orderingOrders: snap.orderingOrders,
      videoProgress: snap.videoProgress,
      openAnswers: snap.openAnswers,
      scenarioAnswers: snap.scenarioAnswers,
      orderingAnswers: snap.orderingAnswers,
      hotspotAnswers: snap.hotspotAnswers,
      categorizeAnswers: snap.categorizeAnswers,
      numericAnswers: snap.numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ cardIndex: currentIndex });
  }, [currentIndex, persistHtmlProgress]);

  useEffect(() => {
    const handleUnload = () => {
      const snap = latestStateRef.current;
      if (htmlMode && htmlLearner && !hasGeneratedHtmlAttemptRef.current) {
        saveHtmlProgress(lesson.id, {
          lessonId: lesson.id,
          learnerName: htmlLearner.fullName,
          employeeId: htmlLearner.employeeId,
          cardIndex: snap.currentIndex,
          answers: snap.answers,
          mcqOrders: snap.mcqOrders,
          scenarioOrders: snap.scenarioOrders,
          orderingOrders: snap.orderingOrders,
          videoProgress: snap.videoProgress,
          openAnswers: snap.openAnswers,
          scenarioAnswers: snap.scenarioAnswers,
          orderingAnswers: snap.orderingAnswers,
          hotspotAnswers: snap.hotspotAnswers,
          categorizeAnswers: snap.categorizeAnswers,
          numericAnswers: snap.numericAnswers,
          updatedAt: Date.now(),
        });
      }
      if (snap.isExited || !scormService.isConnected()) return;
      if (snap.hasCompletedOnce || hasCompletedOnceRef.current) {
        scormService.completeAndFinish();
      } else {
        scormService.suspendAndFinish({
          cardIndex: snap.currentIndex,
          answers: snap.answers,
          mcqOrders: snap.mcqOrders,
          scenarioOrders: snap.scenarioOrders,
          orderingOrders: snap.orderingOrders,
          videoProgress: snap.videoProgress,
          openAnswers: snap.openAnswers,
          scenarioAnswers: snap.scenarioAnswers,
          orderingAnswers: snap.orderingAnswers,
          hotspotAnswers: snap.hotspotAnswers,
          categorizeAnswers: snap.categorizeAnswers,
          numericAnswers: snap.numericAnswers,
        });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        persistHtmlProgress();
      }
    };

    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [htmlLearner, htmlMode, lesson.id, persistHtmlProgress]);

  const getLockReason = useCallback(
    (index: number): string | null => {
      if (freeNav) return null;
      const card = cards[index];
      if (!card) return null;

      if (
        (card.type === 'mcq' || card.type === 'mcq_multi') &&
        answers[index] === undefined
      ) {
        return 'Vui lòng hoàn thành câu hỏi để tiếp tục.';
      }
      if (
        card.type === 'open_question' &&
        !openAnswers[index]?.submitted
      ) {
        return 'Vui lòng gửi câu trả lời để tiếp tục.';
      }
      if (card.type === 'ordering' && !orderingAnswers[index]?.submitted) {
        return 'Vui lòng sắp xếp và bấm Kiểm tra để tiếp tục.';
      }
      if (card.type === 'hotspot' && !hotspotAnswers[index]?.completed) {
        return 'Vui lòng hoàn thành tìm lỗi trên ảnh (hoặc bấm "Tôi không tìm thêm được") để tiếp tục.';
      }
      if (card.type === 'categorize' && !categorizeAnswers[index]?.submitted) {
        return 'Vui lòng phân loại đủ các mục và bấm Kiểm tra để tiếp tục.';
      }
      if (card.type === 'numeric' && !numericAnswers[index]?.submitted) {
        return 'Vui lòng nhập đáp án và bấm Kiểm tra để tiếp tục.';
      }
      if (card.type === 'scenario' && !scenarioAnswers[index]?.completed) {
        return 'Vui lòng hoàn thành tình huống để tiếp tục.';
      }
      if (card.type === 'roleplay' && !scenarioAnswers[index]?.completed) {
        return 'Vui lòng hoàn thành hội thoại đóng vai để tiếp tục.';
      }
      if (card.type === 'video') {
        const mustWatch = card.mustWatch ?? mustWatchDefault;
        if (mustWatch && !videoProgress[index]?.completed) {
          return 'Vui lòng xem hết video để tiếp tục.';
        }
      }
      return null;
    },
    [
      answers,
      cards,
      categorizeAnswers,
      freeNav,
      hotspotAnswers,
      mustWatchDefault,
      numericAnswers,
      openAnswers,
      orderingAnswers,
      scenarioAnswers,
      videoProgress,
    ],
  );

  const currentLockReason = unlockAllCards ? null : getLockReason(currentIndex);
  const canGoNext = !isLast && currentLockReason === null;

  const maxReachableIndex = useMemo(() => {
    if (freeNav) return cards.length - 1;
    for (let i = 0; i < cards.length - 1; i++) {
      if (getLockReason(i) !== null) {
        return i;
      }
    }
    return cards.length - 1;
  }, [cards.length, freeNav, getLockReason]);

  useEffect(() => {
    if (!lockNotice) return;
    const timer = window.setTimeout(() => setLockNotice(null), 3000);
    return () => window.clearTimeout(timer);
  }, [lockNotice]);

  useEffect(() => {
    setLockNotice(null);
    setShowSummaryReview(false);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [currentIndex]);

  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [showSummaryReview]);

  const goToIndex = useCallback(
    (targetIndex: number) => {
      if (targetIndex < 0 || targetIndex >= cards.length || targetIndex === currentIndex) {
        return;
      }
      if (!freeNav && targetIndex > maxReachableIndex) {
        const blockingReason = getLockReason(maxReachableIndex);
        setLockNotice(blockingReason ?? 'Vui lòng hoàn thành thẻ hiện tại trước.');
        setShakeTrigger((n) => n + 1);
        return;
      }
      setDirection(targetIndex > currentIndex ? 1 : -1);
      setCurrentIndex(targetIndex);
      setIsOutlineOpen(false);
    },
    [cards.length, currentIndex, freeNav, getLockReason, maxReachableIndex],
  );

  const handleNext = useCallback(() => {
    if (isLast) return;
    if (currentLockReason) {
      setLockNotice(currentLockReason);
      setShakeTrigger((n) => n + 1);
      return;
    }
    setDirection(1);
    setCurrentIndex((prev) => Math.min(cards.length - 1, prev + 1));
  }, [cards.length, currentLockReason, isLast]);

  const handlePrev = useCallback(() => {
    if (isFirst) return;
    setDirection(-1);
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  }, [isFirst]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        isExited ||
        isOutlineOpen ||
        document.querySelector('[data-mm-lightbox="true"]')
      ) {
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, isExited, isOutlineOpen]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement;
    if (target.closest('input[type="range"]')) return;

    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
  };

  const handleSelectMcq = (cardIndex: number, optionIndex: number) => {
    const card = cards[cardIndex];
    if (!card || card.type !== 'mcq' || answers[cardIndex] !== undefined) return;
    const maxPoints = card.points ?? 1;
    const isCorrect = optionIndex === card.answer;
    const order = card.optionOrder ?? mcqOrders[cardIndex];
    const originalSelectedIndex =
      order && order[optionIndex] !== undefined ? order[optionIndex] : optionIndex;

    const nextAnswers: Record<number, McqAnswerState> = {
      ...answers,
      [cardIndex]: {
        selectedIndex: optionIndex,
        originalSelectedIndex,
        isCorrect,
        pointsEarned: isCorrect ? maxPoints : 0,
        maxPoints,
        optionOrder: order ? [...order] : undefined,
      },
    };
    setAnswers(nextAnswers);
    setLockNotice(null);

    scormService.saveProgress({
      cardIndex: currentIndex,
      answers: nextAnswers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers,
      scenarioAnswers,
      orderingAnswers,
      hotspotAnswers,
      categorizeAnswers,
      numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ answers: nextAnswers });
  };

  const handleSubmitMcqMulti = (cardIndex: number, selectedIndices: number[]) => {
    const card = cards[cardIndex];
    if (!card || card.type !== 'mcq_multi' || answers[cardIndex] !== undefined) {
      return;
    }

    const sortedSel = [...selectedIndices].sort((a, b) => a - b);
    const sortedAns = [...card.answers].sort((a, b) => a - b);
    const isCorrect =
      sortedSel.length === sortedAns.length &&
      sortedSel.every((val, i) => val === sortedAns[i]);
    const maxPoints = card.points ?? 1;
    const order = card.optionOrder ?? mcqOrders[cardIndex];
    const originalSelectedIndices = sortedSel.map((idx) =>
      order && order[idx] !== undefined ? order[idx] : idx,
    );

    const nextAnswers: Record<number, McqAnswerState> = {
      ...answers,
      [cardIndex]: {
        selectedIndex: sortedSel[0] ?? 0,
        selectedIndices: sortedSel,
        originalSelectedIndices,
        isCorrect,
        pointsEarned: isCorrect ? maxPoints : 0,
        maxPoints,
        optionOrder: order ? [...order] : undefined,
      },
    };
    setAnswers(nextAnswers);
    setLockNotice(null);

    scormService.saveProgress({
      cardIndex: currentIndex,
      answers: nextAnswers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers,
      scenarioAnswers,
      orderingAnswers,
      hotspotAnswers,
      categorizeAnswers,
      numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ answers: nextAnswers });
  };

  const handleSubmitOpenQuestion = (cardIndex: number, response: string) => {
    const card = cards[cardIndex];
    if (!card || card.type !== 'open_question' || openAnswers[cardIndex]?.submitted) {
      return;
    }

    const trimmed = response.trim().slice(0, 300);
    const nextOpenAnswers: Record<number, OpenQuestionAnswerState> = {
      ...openAnswers,
      [cardIndex]: {
        response: trimmed,
        submitted: true,
        checkedCriteria: [],
      },
    };
    setOpenAnswers(nextOpenAnswers);
    setLockNotice(null);

    const cardId = card.id?.trim() || `${lesson.id || 'card'}_open_${cardIndex + 1}`;
    scormService.recordOpenQuestionInteraction({
      cardId,
      response: trimmed,
    });
    scormService.saveProgress({
      cardIndex: currentIndex,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers: nextOpenAnswers,
      scenarioAnswers,
      orderingAnswers,
      hotspotAnswers,
      categorizeAnswers,
      numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ openAnswers: nextOpenAnswers });
  };

  const handleToggleOpenCriterion = (cardIndex: number, criterionIndex: number) => {
    const existing = openAnswers[cardIndex];
    if (!existing?.submitted) return;
    const currentChecked = existing.checkedCriteria ?? [];
    const nextChecked = currentChecked.includes(criterionIndex)
      ? currentChecked.filter((i) => i !== criterionIndex)
      : [...currentChecked, criterionIndex].sort((a, b) => a - b);

    const nextOpenAnswers: Record<number, OpenQuestionAnswerState> = {
      ...openAnswers,
      [cardIndex]: {
        ...existing,
        checkedCriteria: nextChecked,
      },
    };
    setOpenAnswers(nextOpenAnswers);
    scormService.saveProgress({
      cardIndex: currentIndex,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers: nextOpenAnswers,
      scenarioAnswers,
      orderingAnswers,
      hotspotAnswers,
      categorizeAnswers,
      numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ openAnswers: nextOpenAnswers });
    if (htmlMode && htmlAttempt) {
      const updatedAttempt: HtmlAttemptRecord = {
        ...htmlAttempt,
        openAnswers: nextOpenAnswers,
      };
      setHtmlAttempt(updatedAttempt);
      saveHtmlAttempt(lesson.id, updatedAttempt);
    }
  };

  const handleUpdateScenario = (
    cardIndex: number,
    nextState: ScenarioAnswerState,
  ) => {
    const prevPathLen = scenarioAnswers[cardIndex]?.path?.length ?? 0;
    const nextScenarioAnswers: Record<number, ScenarioAnswerState> = {
      ...scenarioAnswers,
      [cardIndex]: nextState,
    };
    setScenarioAnswers(nextScenarioAnswers);
    if (nextState.completed) {
      setLockNotice(null);
    }

    if (nextState.path.length > prevPathLen) {
      const targetCard = cards[cardIndex];
      const latestEntry = nextState.path[nextState.path.length - 1];
      if (
        latestEntry &&
        (targetCard?.type === 'scenario' || targetCard?.type === 'roleplay')
      ) {
        const pickedChoice =
          targetCard.steps[latestEntry.stepIndex]?.choices[
            latestEntry.choiceIndex
          ];
        const result =
          latestEntry.result === 'correct' || latestEntry.result === 'wrong'
            ? latestEntry.result
            : normalizeScenarioChoiceLevel(pickedChoice?.level);
        const cardId = `${lesson.id || 'lesson'}_${targetCard.type}_${cardIndex + 1}`;
        scormService.recordBranchingStepInteraction({
          cardId,
          stepIndex: latestEntry.stepIndex,
          choiceIndex: latestEntry.choiceIndex,
          result,
        });
      }
    }

    scormService.saveProgress({
      cardIndex: currentIndex,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers,
      scenarioAnswers: nextScenarioAnswers,
      orderingAnswers,
      hotspotAnswers,
      categorizeAnswers,
      numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ scenarioAnswers: nextScenarioAnswers });
  };

  const handleChangeOrderingOrder = (cardIndex: number, nextOrder: number[]) => {
    const card = cards[cardIndex];
    if (!card || card.type !== 'ordering' || orderingAnswers[cardIndex]?.submitted) {
      return;
    }
    const initOrder = card.itemOrder ?? orderingOrders[cardIndex];
    const nextState = evaluateOrderingAnswer(card, nextOrder, false, initOrder);
    const nextOrderingAnswers: Record<number, OrderingAnswerState> = {
      ...orderingAnswers,
      [cardIndex]: nextState,
    };
    setOrderingAnswers(nextOrderingAnswers);
    scormService.saveProgress({
      cardIndex: currentIndex,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers,
      scenarioAnswers,
      orderingAnswers: nextOrderingAnswers,
      hotspotAnswers,
      categorizeAnswers,
      numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ orderingAnswers: nextOrderingAnswers });
  };

  const handleSubmitOrdering = (cardIndex: number, finalOrder: number[]) => {
    const card = cards[cardIndex];
    if (!card || card.type !== 'ordering' || orderingAnswers[cardIndex]?.submitted) {
      return;
    }
    const initOrder = card.itemOrder ?? orderingOrders[cardIndex];
    const nextState = evaluateOrderingAnswer(card, finalOrder, true, initOrder);
    const nextOrderingAnswers: Record<number, OrderingAnswerState> = {
      ...orderingAnswers,
      [cardIndex]: nextState,
    };
    setOrderingAnswers(nextOrderingAnswers);
    setLockNotice(null);

    const cardId = `${lesson.id || 'lesson'}_ordering_${cardIndex + 1}`;
    scormService.recordOrderingInteraction({
      cardId,
      order: nextState.currentOrder,
      isCorrect: nextState.isCorrect,
    });
    scormService.saveProgress({
      cardIndex: currentIndex,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers,
      scenarioAnswers,
      orderingAnswers: nextOrderingAnswers,
      hotspotAnswers,
      categorizeAnswers,
      numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ orderingAnswers: nextOrderingAnswers });
  };

  const handleUpdateHotspot = (
    cardIndex: number,
    nextState: HotspotAnswerState,
    justCompleted: boolean,
  ) => {
    const card = cards[cardIndex];
    if (!card || card.type !== 'hotspot') return;
    if (hotspotAnswers[cardIndex]?.completed) return;

    const nextHotspotAnswers: Record<number, HotspotAnswerState> = {
      ...hotspotAnswers,
      [cardIndex]: nextState,
    };
    setHotspotAnswers(nextHotspotAnswers);
    if (nextState.completed) {
      setLockNotice(null);
    }

    if (justCompleted) {
      const cardId = `${lesson.id || 'lesson'}_hotspot_${cardIndex + 1}`;
      scormService.recordHotspotInteraction({
        cardId,
        foundCount: nextState.foundCount,
        totalCount: nextState.totalCount,
        wrongTaps: nextState.wrongTaps,
        isCorrect: nextState.isCorrect,
      });
    }

    scormService.saveProgress({
      cardIndex: currentIndex,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers,
      scenarioAnswers,
      orderingAnswers,
      hotspotAnswers: nextHotspotAnswers,
      categorizeAnswers,
      numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ hotspotAnswers: nextHotspotAnswers });
  };

  const handleChangeCategorize = (cardIndex: number, nextAssignments: number[]) => {
    const card = cards[cardIndex];
    if (!card || card.type !== 'categorize' || categorizeAnswers[cardIndex]?.submitted) {
      return;
    }
    const nextState = evaluateCategorizeAnswer(card, nextAssignments, false);
    const nextCatAnswers: Record<number, CategorizeAnswerState> = {
      ...categorizeAnswers,
      [cardIndex]: nextState,
    };
    setCategorizeAnswers(nextCatAnswers);
    scormService.saveProgress({
      cardIndex: currentIndex,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers,
      scenarioAnswers,
      orderingAnswers,
      hotspotAnswers,
      categorizeAnswers: nextCatAnswers,
      numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ categorizeAnswers: nextCatAnswers });
  };

  const handleSubmitCategorize = (cardIndex: number, finalAssignments: number[]) => {
    const card = cards[cardIndex];
    if (!card || card.type !== 'categorize' || categorizeAnswers[cardIndex]?.submitted) {
      return;
    }
    const nextState = evaluateCategorizeAnswer(card, finalAssignments, true);
    const nextCatAnswers: Record<number, CategorizeAnswerState> = {
      ...categorizeAnswers,
      [cardIndex]: nextState,
    };
    setCategorizeAnswers(nextCatAnswers);
    setLockNotice(null);

    const cardId = `${lesson.id || 'lesson'}_categorize_${cardIndex + 1}`;
    scormService.recordCategorizeInteraction({
      cardId,
      assignments: nextState.assignments,
      isCorrect: nextState.isCorrect,
    });
    scormService.saveProgress({
      cardIndex: currentIndex,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers,
      scenarioAnswers,
      orderingAnswers,
      hotspotAnswers,
      categorizeAnswers: nextCatAnswers,
      numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ categorizeAnswers: nextCatAnswers });
  };

  const handleChangeNumericDraft = (cardIndex: number, rawInput: string) => {
    const card = cards[cardIndex];
    if (!card || card.type !== 'numeric' || numericAnswers[cardIndex]?.submitted) {
      return;
    }
    const nextState = evaluateNumericAnswer(card, rawInput, false);
    const nextNumericAnswers: Record<number, NumericAnswerState> = {
      ...numericAnswers,
      [cardIndex]: nextState,
    };
    setNumericAnswers(nextNumericAnswers);
    scormService.saveProgress({
      cardIndex: currentIndex,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers,
      scenarioAnswers,
      orderingAnswers,
      hotspotAnswers,
      categorizeAnswers,
      numericAnswers: nextNumericAnswers,
      commit: false,
    });
    persistHtmlProgress({ numericAnswers: nextNumericAnswers });
  };

  const handleSubmitNumeric = (cardIndex: number, rawInput: string) => {
    const card = cards[cardIndex];
    if (!card || card.type !== 'numeric' || numericAnswers[cardIndex]?.submitted) {
      return;
    }
    const nextState = evaluateNumericAnswer(card, rawInput, true);
    const nextNumericAnswers: Record<number, NumericAnswerState> = {
      ...numericAnswers,
      [cardIndex]: nextState,
    };
    setNumericAnswers(nextNumericAnswers);
    setLockNotice(null);

    const cardId = `${lesson.id || 'lesson'}_numeric_${cardIndex + 1}`;
    scormService.recordNumericInteraction({
      cardId,
      response: nextState.numericValue !== null ? String(nextState.numericValue) : rawInput.trim(),
      isCorrect: nextState.isCorrect,
    });
    scormService.saveProgress({
      cardIndex: currentIndex,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress,
      openAnswers,
      scenarioAnswers,
      orderingAnswers,
      hotspotAnswers,
      categorizeAnswers,
      numericAnswers: nextNumericAnswers,
      commit: true,
    });
    persistHtmlProgress({ numericAnswers: nextNumericAnswers });
  };

  const handleVideoCommit = (cardIndex: number, next: VideoProgressState) => {
    const nextVideoProgress = {
      ...videoProgress,
      [cardIndex]: next,
    };
    setVideoProgress(nextVideoProgress);
    scormService.saveProgress({
      cardIndex: currentIndex,
      answers,
      mcqOrders,
      scenarioOrders,
      orderingOrders,
      videoProgress: nextVideoProgress,
      openAnswers,
      scenarioAnswers,
      orderingAnswers,
      hotspotAnswers,
      categorizeAnswers,
      numericAnswers,
      commit: true,
    });
    persistHtmlProgress({ videoProgress: nextVideoProgress });
  };

  const handleExitLesson = () => {
    if (onBackToEditor) {
      onBackToEditor();
      return;
    }
    if (hasCompletedOnce || hasCompletedOnceRef.current) {
      scormService.completeAndFinish();
    } else {
      scormService.suspendAndFinish({
        cardIndex: currentIndex,
        answers,
        mcqOrders,
        scenarioOrders,
        orderingOrders,
        videoProgress,
        openAnswers,
        scenarioAnswers,
        orderingAnswers,
        hotspotAnswers,
        categorizeAnswers,
        numericAnswers,
      });
    }
    setIsExited(true);
  };

  const handleSendGoogleForm = () => {
    const formTemplate = lesson.settings?.googleFormUrl?.trim();
    if (!formTemplate || !htmlAttempt) return;
    const filledUrl = buildFilledGoogleFormUrl(
      formTemplate,
      htmlAttempt,
      lesson.title,
    );
    const openedAt = formatTimeHm(new Date());
    const updated: HtmlAttemptRecord = {
      ...htmlAttempt,
      lastFormOpenedTime: openedAt,
    };
    setHtmlAttempt(updated);
    saveHtmlAttempt(lesson.id, updated);
    window.open(filledUrl, '_blank', 'noopener');
  };

  const handleCopyResult = async () => {
    if (!htmlAttempt) return;
    const line = formatCopyResultLine(htmlAttempt, lesson.title);
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(line);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = line;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopySuccess(true);
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = window.setTimeout(() => {
        setCopySuccess(false);
      }, 3000);
    }
  };

  const progressRatio = cards.length > 0 ? (currentIndex + 1) / cards.length : 1;

  const themeStyle = {
    '--color-primary': primaryColor,
    '--color-accent': accentColor,
  } as React.CSSProperties;

  if (isExited) {
    const rawScorePercent =
      totalPoints > 0 ? (earnedPoints / totalPoints) * 100 : 100;
    const passed = totalPoints === 0 || rawScorePercent >= passScore;
    const displayScorePercent = Math.floor(rawScorePercent);

    return (
      <div
        style={themeStyle}
        className="flex min-h-[100dvh] flex-col items-center justify-center bg-slate-50 p-6"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div
            className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: passed ? '#ECFDF5' : '#FEF2F2',
              color: passed ? 'var(--color-success)' : 'var(--color-primary)',
            }}
          >
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1
            className="text-2xl font-bold"
            style={{ color: 'var(--color-accent)' }}
          >
            Đã thoát bài học
          </h1>
          <p className="mt-2 text-base text-slate-700">
            {applyKeepTogether(toSingleLineText(lesson.title))}
          </p>
          {totalPoints > 0 && (
            <p className="mt-3 text-lg font-semibold tabular-nums text-slate-900">
              Kết quả: {displayScorePercent}% ({passed ? 'Đạt' : 'Chưa đạt'})
            </p>
          )}
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Bạn có thể đóng thẻ trình duyệt này hoặc quay lại cổng đào tạo.
          </p>
        </div>
      </div>
    );
  }

  const isAutoLandscapeVideo =
    !fillContainer &&
    currentCard?.type === 'video' &&
    isLandscapeMobileViewport;
  const isVideoImmersive =
    currentCard?.type === 'video' &&
    (isAutoLandscapeVideo || isVideoOverlayOpen);

  return (
    <MediaResolverProvider value={assetUrls}>
      <div
        style={themeStyle}
        className={`relative flex ${
          fillContainer ? 'h-full' : 'h-[100dvh]'
        } flex-col overflow-hidden ${
          isVideoImmersive ? 'bg-black' : 'bg-[#F5F6F8]'
        } text-slate-900`}
      >
        {/* Top Progress Bar + Compact Header */}
        <header
          className={`shrink-0 border-b border-slate-200 bg-white ${
            isVideoImmersive ? 'hidden' : ''
          }`}
        >
          {htmlMode && Boolean(lesson.settings?.showOfflineNotice) && (
            <div className="border-b border-amber-200 bg-amber-50 px-3 py-1 text-center text-sm font-medium text-amber-900">
              Bản học ngoài eLearning – kết quả không được ghi nhận tự động
            </div>
          )}
          <div
            className={`${isCompactChrome ? 'h-1' : 'h-1.5'} w-full bg-slate-200 overflow-hidden`}
          >
            <div
              className="h-full origin-left transition-transform duration-300 ease-out"
              style={{
                backgroundColor: 'var(--color-primary)',
                transform: `scaleX(${progressRatio})`,
              }}
            />
          </div>

          <div
            className={`mx-auto flex items-center gap-3 ${
              isEmbeddedLms ? 'justify-end' : 'justify-between'
            } ${
              isCompactChrome
                ? 'h-10 px-3'
                : applyWideScale
                  ? 'h-14 px-4'
                  : 'h-12 px-4'
            } ${applyWideScale ? 'max-w-[1290px]' : 'max-w-6xl'}`}
          >
            {!isEmbeddedLms && (
              <div className="flex min-w-0 items-center gap-2">
                {onBackToEditor && (
                  <button
                    type="button"
                    onClick={onBackToEditor}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl px-2 text-base font-semibold text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                    <span className="hidden sm:inline">Quay lại trình soạn</span>
                  </button>
                )}
                <p
                  className={`truncate font-bold text-slate-900 ${
                    applyWideScale ? 'text-lg' : 'text-base'
                  }`}
                >
                  {toSingleLineText(lesson.title)}
                </p>
              </div>
            )}

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <div
                className="flex items-center rounded-xl border border-slate-200 bg-slate-50"
                role="group"
                aria-label={`Cỡ chữ: ${PLAYER_ZOOM_LABELS[fontZoom]}`}
              >
                <button
                  type="button"
                  onClick={() => handleChangeFontZoom(-1)}
                  disabled={fontZoom <= 0}
                  aria-label="Giảm cỡ chữ"
                  title="Giảm cỡ chữ"
                  className={`flex min-h-[38px] min-w-[36px] items-center justify-center rounded-l-xl px-2 text-sm font-bold text-slate-700 transition-colors ${
                    fontZoom <= 0
                      ? 'opacity-35 cursor-not-allowed'
                      : 'hover:bg-slate-200/70 active:bg-slate-200 cursor-pointer'
                  }`}
                >
                  A−
                </button>
                <span className="h-4 w-px bg-slate-200" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => handleChangeFontZoom(1)}
                  disabled={fontZoom >= 2}
                  aria-label="Tăng cỡ chữ"
                  title="Tăng cỡ chữ"
                  className={`flex min-h-[38px] min-w-[36px] items-center justify-center rounded-r-xl px-2 text-sm font-bold text-slate-700 transition-colors ${
                    fontZoom >= 2
                      ? 'opacity-35 cursor-not-allowed'
                      : 'hover:bg-slate-200/70 active:bg-slate-200 cursor-pointer'
                  }`}
                >
                  A+
                </button>
              </div>
              <span className="px-1 text-sm sm:text-base font-semibold tabular-nums text-slate-600">
                {currentIndex + 1}/{cards.length}
              </span>
              {!compactMobileFrame && isDesktopOutlineCollapsed && (
                <button
                  type="button"
                  onClick={handleToggleDesktopOutline}
                  aria-label="Mở mục lục bài học"
                  title="Mở mục lục"
                  className="hidden lg:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                  <span>Mục lục</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOutlineOpen(true)}
                aria-label="Danh sách thẻ bài học"
                className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer ${
                  compactMobileFrame ? '' : 'lg:hidden'
                }`}
              >
                <ListIcon className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Content Stage (no outer page scrollbar; card & outline scroll independently) */}
        <main className="min-h-0 flex-1 overflow-hidden">
          <div
            className={
              isVideoImmersive
                ? 'flex h-full w-full min-h-0 items-stretch justify-center p-0'
                : `mx-auto flex h-full min-h-0 items-stretch justify-center gap-6 px-4 ${
                    applyWideScale ? 'max-w-[1290px]' : 'max-w-6xl'
                  }`
            }
          >
            {/* Active Card Viewport */}
            <div
              ref={scrollContainerRef}
              onTouchStart={isVideoImmersive ? undefined : handleTouchStart}
              onTouchEnd={isVideoImmersive ? undefined : handleTouchEnd}
              className={
                isVideoImmersive
                  ? 'flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-black p-0'
                  : `flex min-h-0 w-full flex-1 flex-col overflow-y-auto overscroll-contain ${
                      isCompactChrome ? 'py-2.5' : 'py-4 sm:py-6'
                    } ${applyWideScale ? 'max-w-[752px]' : 'max-w-2xl'}`
              }
            >
              <div
                className={
                  isVideoImmersive
                    ? 'h-full w-full'
                    : compactMobileFrame
                      ? 'w-full'
                      : 'w-full sm:my-auto'
                }
              >
                <motion.div
                  key={shakeTrigger}
                  animate={
                    !isVideoImmersive && shakeTrigger > 0
                      ? { x: [0, -8, 8, -5, 5, 0] }
                      : { x: 0 }
                  }
                  transition={{ duration: 0.28 }}
                  style={isVideoImmersive ? { transform: 'none' } : undefined}
                  className={isVideoImmersive ? 'h-full w-full' : 'w-full'}
                >
                  <AnimatePresence mode="wait" initial={false} custom={direction}>
                    <motion.div
                      key={currentIndex}
                      custom={direction}
                      initial={{ opacity: 0, x: direction * 28 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: direction * -28 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className={
                        isVideoImmersive
                          ? '@container h-full w-full'
                          : '@container w-full'
                      }
                      style={{
                        ...(isVideoImmersive ? { transform: 'none' } : {}),
                        fontSize: `${
                          Math.round(
                            resolveCardBodyFontSizePx(
                              lesson.settings?.defaultFontSize,
                              currentCard?.fontSize,
                              fontZoom,
                            ) *
                              (applyWideScale ? WIDE_SCREEN_SCALE : 1) *
                              100,
                          ) / 100
                        }px`,
                      }}
                    >
                      {currentCard?.type === 'title' && (
                        <TitleCard
                          card={currentCard}
                          lessonTitle={lesson.title}
                          onStart={handleNext}
                        />
                      )}
                      {currentCard?.type === 'text_image' && (
                        <TextImageCard card={currentCard} />
                      )}
                      {currentCard?.type === 'list' && (
                        <ListCard card={currentCard} />
                      )}
                      {currentCard?.type === 'flip' && (
                        <FlipCard card={currentCard} />
                      )}
                      {currentCard?.type === 'steps' && (
                        <StepsCard card={currentCard} />
                      )}
                      {currentCard?.type === 'video' && (
                        <VideoCard
                          card={currentCard}
                          mustWatchDefault={mustWatchDefault}
                          progress={videoProgress[currentIndex]}
                          isLandscapeImmersive={isAutoLandscapeVideo}
                          onImmersiveChange={setIsVideoOverlayOpen}
                          containedOverlay={fillContainer}
                          suppressExternalBrowserHints={
                            Boolean(onBackToEditor) ||
                            isEmbeddedLms ||
                            scormService.isConnected()
                          }
                          onProgressChange={(next) =>
                            setVideoProgress((prev) => ({
                              ...prev,
                              [currentIndex]: next,
                            }))
                          }
                          onCommitProgress={(next) =>
                            handleVideoCommit(currentIndex, next)
                          }
                        />
                      )}
                      {currentCard?.type === 'mcq' && (
                        <McqCard
                          card={currentCard}
                          answerState={answers[currentIndex]}
                          onSelectOption={(optIdx) =>
                            handleSelectMcq(currentIndex, optIdx)
                          }
                        />
                      )}
                      {currentCard?.type === 'mcq_multi' && (
                        <McqMultiCard
                          card={currentCard}
                          answerState={answers[currentIndex]}
                          onSubmitAnswer={(indices) =>
                            handleSubmitMcqMulti(currentIndex, indices)
                          }
                        />
                      )}
                      {currentCard?.type === 'open_question' && (
                        <OpenQuestionCard
                          card={currentCard}
                          answerState={openAnswers[currentIndex]}
                          onSubmitAnswer={(response) =>
                            handleSubmitOpenQuestion(currentIndex, response)
                          }
                          onToggleCriterion={(criterionIdx) =>
                            handleToggleOpenCriterion(currentIndex, criterionIdx)
                          }
                        />
                      )}
                      {currentCard?.type === 'ordering' && (
                        <OrderingCard
                          card={currentCard}
                          answerState={orderingAnswers[currentIndex]}
                          onChangeOrder={(nextOrder) =>
                            handleChangeOrderingOrder(currentIndex, nextOrder)
                          }
                          onSubmitOrder={(finalOrder) =>
                            handleSubmitOrdering(currentIndex, finalOrder)
                          }
                        />
                      )}
                      {currentCard?.type === 'hotspot' && (
                        <HotspotCard
                          card={currentCard}
                          answerState={hotspotAnswers[currentIndex]}
                          onUpdateAnswer={(nextState, justCompleted) =>
                            handleUpdateHotspot(
                              currentIndex,
                              nextState,
                              justCompleted,
                            )
                          }
                        />
                      )}
                      {currentCard?.type === 'categorize' && (
                        <CategorizeCard
                          card={currentCard}
                          answerState={categorizeAnswers[currentIndex]}
                          onChangeAssignments={(nextAssignments) =>
                            handleChangeCategorize(currentIndex, nextAssignments)
                          }
                          onSubmitAssignments={(finalAssignments) =>
                            handleSubmitCategorize(currentIndex, finalAssignments)
                          }
                        />
                      )}
                      {currentCard?.type === 'numeric' && (
                        <NumericCard
                          card={currentCard}
                          answerState={numericAnswers[currentIndex]}
                          onChangeDraft={(rawInput) =>
                            handleChangeNumericDraft(currentIndex, rawInput)
                          }
                          onSubmitAnswer={(rawInput) =>
                            handleSubmitNumeric(currentIndex, rawInput)
                          }
                        />
                      )}
                      {currentCard?.type === 'scenario' && (
                        <ScenarioCard
                          card={currentCard}
                          answerState={scenarioAnswers[currentIndex]}
                          onUpdateState={(next) =>
                            handleUpdateScenario(currentIndex, next)
                          }
                        />
                      )}
                      {currentCard?.type === 'roleplay' && (
                        <RoleplayCard
                          card={currentCard}
                          answerState={scenarioAnswers[currentIndex]}
                          onUpdateState={(next) =>
                            handleUpdateScenario(currentIndex, next)
                          }
                        />
                      )}
                      {currentCard?.type === 'summary' && (
                        <SummaryCard
                          card={currentCard}
                          lessonTitle={lesson.title}
                          passScore={passScore}
                          earnedPoints={earnedPoints}
                          totalPoints={totalPoints}
                          wrongAnswers={wrongAnswers}
                          showReview={showSummaryReview}
                          htmlMode={htmlMode}
                          htmlAttempt={htmlAttempt}
                          hasGoogleForm={Boolean(lesson.settings?.googleFormUrl?.trim())}
                          onSendGoogleForm={handleSendGoogleForm}
                          onCopyResult={handleCopyResult}
                          copySuccess={copySuccess}
                          version={lesson.version}
                          exportedAt={lesson.exportedAt}
                        />
                      )}
                    </motion.div>
                  </AnimatePresence>
                </motion.div>

                {lockNotice && (
                  <p
                    role="status"
                    className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-base font-semibold"
                    style={{ color: 'var(--color-primary)' }}
                  >
                    {lockNotice}
                  </p>
                )}
              </div>
            </div>

            {/* Desktop Companion Outline (exact height between header & footer, internal scroll) */}
            {showDesktopOutline && !isVideoImmersive && (
              <aside
                aria-label="Mục lục bài học"
                className={`hidden lg:flex my-4 sm:my-6 min-h-0 shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${
                  applyWideScale ? 'w-[358px]' : 'w-80'
                }`}
              >
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                  <h3
                    className={`font-bold text-slate-900 ${
                      applyWideScale ? 'text-lg' : 'text-base'
                    }`}
                  >
                    Nội dung bài học
                  </h3>
                  <button
                    type="button"
                    onClick={handleToggleDesktopOutline}
                    aria-label="Thu gọn mục lục"
                    title="Thu gọn mục lục"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                  >
                    <PanelRightClose className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5 flex flex-col gap-1">
                  {cards.map((card, idx) => {
                    const isActive = idx === currentIndex;
                    const isLocked = !freeNav && idx > maxReachableIndex;
                    const isCompleted =
                      idx < currentIndex ||
                      ((card.type === 'mcq' || card.type === 'mcq_multi') &&
                        answers[idx] !== undefined) ||
                      (card.type === 'open_question' &&
                        Boolean(openAnswers[idx]?.submitted)) ||
                      (card.type === 'ordering' &&
                        Boolean(orderingAnswers[idx]?.submitted)) ||
                      (card.type === 'hotspot' &&
                        Boolean(hotspotAnswers[idx]?.completed)) ||
                      (card.type === 'categorize' &&
                        Boolean(categorizeAnswers[idx]?.submitted)) ||
                      (card.type === 'numeric' &&
                        Boolean(numericAnswers[idx]?.submitted)) ||
                      ((card.type === 'scenario' || card.type === 'roleplay') &&
                        Boolean(scenarioAnswers[idx]?.completed)) ||
                      (card.type === 'video' && videoProgress[idx]?.completed);

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => goToIndex(idx)}
                        disabled={isLocked}
                        className={`flex min-h-[48px] w-full shrink-0 items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-left transition-colors ${
                          isActive
                            ? 'bg-slate-100 font-semibold text-slate-900'
                            : isLocked
                              ? 'text-slate-400 cursor-not-allowed'
                              : 'text-slate-700 hover:bg-slate-50 cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p
                            className={`font-medium text-slate-500 ${
                              applyWideScale ? 'text-sm' : 'text-xs'
                            }`}
                          >
                            {idx + 1}. {getCardTypeName(card)}
                          </p>
                          <p
                            className={`truncate font-semibold ${
                              applyWideScale ? 'text-base' : 'text-[15px]'
                            }`}
                          >
                            {getCardLabel(card, idx)}
                          </p>
                        </div>
                        {isLocked ? (
                          <Lock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                        ) : isCompleted ? (
                          <CheckCircle2
                            className="h-5 w-5 shrink-0"
                            style={{ color: 'var(--color-success)' }}
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </nav>
              </aside>
            )}
          </div>
        </main>

        {/* Bottom Thumb-Zone Navigation Bar (Desktop aligned flush with card edges) */}
        <footer
          className={`shrink-0 border-t border-slate-200 bg-white ${
            isCompactChrome ? 'py-1.5' : applyWideScale ? 'py-2.5' : 'py-2'
          } ${isVideoImmersive ? 'hidden' : ''}`}
        >
          <div
            className={`mx-auto flex items-center justify-center gap-6 px-4 ${
              applyWideScale ? 'max-w-[1290px]' : 'max-w-6xl'
            }`}
          >
            <div
              className={`flex w-full flex-1 items-center justify-between ${
                isSummary ? 'gap-2.5' : 'gap-3'
              } ${applyWideScale ? 'max-w-[752px]' : 'max-w-2xl'}`}
            >
              {isSummary ? (
                <>
                  {!showSummaryReview && !isFirst && (
                    <button
                      type="button"
                      onClick={handlePrev}
                      aria-label="Quay lại"
                      className={`inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-2.5 text-slate-800 hover:bg-slate-50 active:scale-[0.98] cursor-pointer shrink-0 ${
                        applyWideScale
                          ? 'min-h-[50px] min-w-[50px]'
                          : 'min-h-[44px] min-w-[44px]'
                      }`}
                    >
                      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}

                  {showSummaryReview ? (
                    <button
                      type="button"
                      onClick={() => setShowSummaryReview(false)}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                        applyWideScale
                          ? 'min-h-[50px] text-[1.1rem]'
                          : 'min-h-[44px] min-w-[44px] text-base'
                      }`}
                    >
                      <ChevronLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span>Đóng xem lại</span>
                    </button>
                  ) : (
                    wrongAnswers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowSummaryReview(true)}
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                          applyWideScale
                            ? 'min-h-[50px] text-[1.1rem]'
                            : 'min-h-[44px] min-w-[44px] text-base'
                        }`}
                      >
                        <Eye className="h-5 w-5 shrink-0" aria-hidden="true" />
                        <span>Xem lại câu sai</span>
                      </button>
                    )
                  )}

                  {htmlMode && !onBackToEditor ? (
                    <button
                      type="button"
                      onClick={onHtmlRetry}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 font-semibold text-white transition-transform active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                        applyWideScale
                          ? 'min-h-[50px] text-[1.1rem]'
                          : 'min-h-[44px] min-w-[44px] text-base'
                      }`}
                      style={{ backgroundColor: 'var(--color-primary)' }}
                    >
                      <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span>Làm lại</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleExitLesson}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 font-semibold text-white transition-transform active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                        applyWideScale
                          ? 'min-h-[50px] text-[1.1rem]'
                          : 'min-h-[44px] min-w-[44px] text-base'
                      }`}
                      style={{ backgroundColor: 'var(--color-primary)' }}
                    >
                      <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span>{onBackToEditor ? 'Đóng xem trước' : 'Thoát bài'}</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handlePrev}
                    disabled={isFirst}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isCompactChrome
                        ? 'min-h-[38px] min-w-[38px] px-3.5 py-1.5 text-sm sm:text-base'
                        : applyWideScale
                          ? 'min-h-[50px] min-w-[50px] px-5 py-2.5 text-[1.1rem]'
                          : 'min-h-[44px] min-w-[44px] px-4 py-2 text-base'
                    } ${
                      isFirst
                        ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 active:scale-[0.98] cursor-pointer'
                    }`}
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    <span>Quay lại</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleNext}
                    aria-disabled={!canGoNext}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl font-semibold text-white transition-transform whitespace-nowrap cursor-pointer ${
                      isCompactChrome
                        ? 'min-h-[38px] min-w-[110px] max-w-[200px] px-4 py-1.5 text-sm sm:text-base'
                        : applyWideScale
                          ? 'min-h-[50px] min-w-[136px] max-w-[246px] px-6 py-2.5 text-[1.1rem]'
                          : 'min-h-[44px] min-w-[120px] max-w-[220px] px-5 py-2 text-base'
                    } ${canGoNext ? 'active:scale-[0.98]' : 'opacity-55'}`}
                    style={{ backgroundColor: 'var(--color-primary)' }}
                  >
                    {!canGoNext && <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />}
                    <span>Tiếp</span>
                    <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {showDesktopOutline && (
              <div
                aria-hidden="true"
                className={`hidden lg:block shrink-0 ${
                  applyWideScale ? 'w-[358px]' : 'w-80'
                }`}
              />
            )}
          </div>
        </footer>

        {/* Mobile Outline Bottom Sheet */}
        {isOutlineOpen && (
          <div
            className={`${
              compactMobileFrame ? 'absolute' : 'fixed lg:hidden'
            } inset-0 z-50 flex items-end bg-slate-950/50`}
            onClick={() => setIsOutlineOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Danh sách thẻ bài học"
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[75dvh] w-full flex-col rounded-t-3xl bg-white p-5 shadow-xl"
            >
              <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-slate-900">
                  Danh sách thẻ ({cards.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setIsOutlineOpen(false)}
                  aria-label="Đóng danh sách"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-6 w-6" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-col gap-1.5 overflow-y-auto">
                {cards.map((card, idx) => {
                  const isActive = idx === currentIndex;
                  const isLocked = !freeNav && idx > maxReachableIndex;

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => goToIndex(idx)}
                      disabled={isLocked}
                      className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left ${
                        isActive
                          ? 'bg-slate-100 font-semibold text-slate-900'
                          : isLocked
                            ? 'text-slate-400 cursor-not-allowed'
                            : 'text-slate-800 hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <span className="truncate text-base">
                        {idx + 1}. {getCardLabel(card, idx)}
                      </span>
                      {isLocked && (
                        <Lock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </MediaResolverProvider>
  );
}
