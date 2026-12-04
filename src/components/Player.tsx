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
  RotateCcw,
  X,
} from 'lucide-react';
import {
  HtmlAttemptRecord,
  HtmlLearnerInfo,
  LessonCard,
  LessonContent,
  McqAnswerState,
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
import { TitleCard } from './cards/TitleCard';
import { TextImageCard } from './cards/TextImageCard';
import { ListCard } from './cards/ListCard';
import { FlipCard } from './cards/FlipCard';
import { VideoCard } from './cards/VideoCard';
import { StepsCard } from './cards/StepsCard';
import { McqCard } from './cards/McqCard';
import { McqMultiCard } from './cards/McqMultiCard';
import { SummaryCard } from './cards/SummaryCard';

interface PlayerProps {
  lesson: LessonContent;
  cards: LessonCard[];
  initialIndex?: number;
  initialAnswers?: Record<number, McqAnswerState>;
  initialMcqOrders?: Record<number, number[]>;
  initialVideoProgress?: Record<number, VideoProgressState>;
  assetUrls?: Record<string, string>;
  onBackToEditor?: () => void;
  htmlMode?: boolean;
  htmlLearner?: HtmlLearnerInfo | null;
  initialHtmlAttempt?: HtmlAttemptRecord | null;
  onHtmlRetry?: () => void;
}

function getCardLabel(card: LessonCard, index: number): string {
  switch (card.type) {
    case 'title':
      return card.title;
    case 'text_image':
      return card.title;
    case 'list':
      return card.title;
    case 'flip':
      return card.title;
    case 'video':
      return card.title;
    case 'steps':
      return card.title;
    case 'mcq':
    case 'mcq_multi':
      return `Câu hỏi ${index + 1}`;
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
  initialVideoProgress = {},
  assetUrls = {},
  onBackToEditor,
  htmlMode = false,
  htmlLearner = null,
  initialHtmlAttempt = null,
  onHtmlRetry,
}: PlayerProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [answers, setAnswers] =
    useState<Record<number, McqAnswerState>>(initialAnswers);
  const [mcqOrders] = useState<Record<number, number[]>>(
    () => initialMcqOrders,
  );
  const [videoProgress, setVideoProgress] =
    useState<Record<number, VideoProgressState>>(initialVideoProgress);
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

  const freeNav = Boolean(lesson.settings?.freeNav);
  const mustWatchDefault = Boolean(lesson.settings?.mustWatchVideo);
  const passScore = lesson.settings?.passScore ?? 80;

  const primaryColor = lesson.theme?.primary || '#C8102E';
  const accentColor = lesson.theme?.accent || '#0068B8';

  const currentCard = cards[currentIndex];
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === cards.length - 1;
  const isSummary = currentCard?.type === 'summary';

  const hasTest = useMemo(
    () => cards.some((card) => card.type === 'mcq' || card.type === 'mcq_multi'),
    [cards],
  );

  const { earnedPoints, totalPoints, wrongAnswers } = useMemo(() => {
    let earned = 0;
    let total = 0;
    const wrong: WrongAnswerDetail[] = [];

    cards.forEach((card, idx) => {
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
  }, [answers, cards]);

  // Determine whether completion criteria are met right now
  const isCompletionSatisfied = useMemo(() => {
    if (hasTest) {
      const allMcqsAnswered = cards.every(
        (card, idx) =>
          (card.type !== 'mcq' && card.type !== 'mcq_multi') ||
          answers[idx] !== undefined,
      );
      return isSummary && allMcqsAnswered;
    }

    const allRequiredVideosDone = cards.every((card, idx) => {
      if (card.type !== 'video') return true;
      const mustWatch = card.mustWatch ?? mustWatchDefault;
      return !mustWatch || Boolean(videoProgress[idx]?.completed);
    });
    return isLast && allRequiredVideosDone;
  }, [answers, cards, hasTest, isLast, isSummary, mustWatchDefault, videoProgress]);

  // Latched completion flag: once true, stays true for the entire session even if navigating back
  const hasCompletedOnceRef = useRef(false);
  const [hasCompletedOnce, setHasCompletedOnce] = useState(false);

  const latestStateRef = useRef({
    currentIndex,
    answers,
    mcqOrders,
    videoProgress,
    hasCompletedOnce,
    isExited,
  });
  latestStateRef.current = {
    currentIndex,
    answers,
    mcqOrders,
    videoProgress,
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
    };
    saveHtmlAttempt(lesson.id, record);
    clearHtmlProgress(lesson.id);
    setHtmlAttempt(record);
  }, [
    answers,
    earnedPoints,
    htmlLearner,
    htmlMode,
    isSummary,
    lesson.id,
    mcqOrders,
    passScore,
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
        videoProgress: nextState?.videoProgress ?? snap.videoProgress,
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
      videoProgress: snap.videoProgress,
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
          videoProgress: snap.videoProgress,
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
          videoProgress: snap.videoProgress,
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
      if (card.type === 'video') {
        const mustWatch = card.mustWatch ?? mustWatchDefault;
        if (mustWatch && !videoProgress[index]?.completed) {
          return 'Vui lòng xem hết video để tiếp tục.';
        }
      }
      return null;
    },
    [answers, cards, freeNav, mustWatchDefault, videoProgress],
  );

  const currentLockReason = getLockReason(currentIndex);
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
      videoProgress,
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
      videoProgress,
      commit: true,
    });
    persistHtmlProgress({ answers: nextAnswers });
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
      videoProgress: nextVideoProgress,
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
        videoProgress,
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
          <p className="mt-2 text-base text-slate-700">{lesson.title}</p>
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

  return (
    <MediaResolverProvider value={assetUrls}>
      <div
        style={themeStyle}
        className="flex h-[100dvh] flex-col overflow-hidden bg-[#F5F6F8] text-slate-900"
      >
        {/* Top Progress Bar + Compact Header */}
        <header className="shrink-0 border-b border-slate-200 bg-white">
          {htmlMode && (
            <div className="border-b border-amber-200 bg-amber-50 px-3 py-1 text-center text-sm font-medium text-amber-900">
              Bản học ngoài eLearning – kết quả không được ghi nhận tự động
            </div>
          )}
          <div className="h-1.5 w-full bg-slate-200 overflow-hidden">
            <div
              className="h-full origin-left transition-transform duration-300 ease-out"
              style={{
                backgroundColor: 'var(--color-primary)',
                transform: `scaleX(${progressRatio})`,
              }}
            />
          </div>

          <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-3 px-4">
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
              <p className="truncate text-base font-bold text-slate-900">
                {lesson.title}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="text-base font-semibold tabular-nums text-slate-600">
                {currentIndex + 1}/{cards.length}
              </span>
              <button
                type="button"
                onClick={() => setIsOutlineOpen(true)}
                aria-label="Danh sách thẻ bài học"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 lg:hidden cursor-pointer"
              >
                <ListIcon className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Content Stage */}
        <main
          ref={scrollContainerRef}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="flex-1 overflow-y-auto px-4 py-4 sm:py-6"
        >
          <div className="mx-auto flex min-h-full max-w-6xl items-stretch justify-center gap-6">
            {/* Active Card Viewport */}
            <div className="flex w-full max-w-2xl flex-col justify-center">
              <motion.div
                key={shakeTrigger}
                animate={
                  shakeTrigger > 0 ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }
                }
                transition={{ duration: 0.28 }}
                className="w-full"
              >
                <AnimatePresence mode="wait" initial={false} custom={direction}>
                  <motion.div
                    key={currentIndex}
                    custom={direction}
                    initial={{ opacity: 0, x: direction * 28 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -28 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="w-full"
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

            {/* Desktop Companion Outline */}
            <aside
              aria-label="Mục lục bài học"
              className="hidden lg:flex w-80 shrink-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm self-start"
            >
              <h3 className="mb-3 text-lg font-bold text-slate-900">
                Nội dung bài học
              </h3>
              <nav className="flex flex-col gap-1.5">
                {cards.map((card, idx) => {
                  const isActive = idx === currentIndex;
                  const isLocked = !freeNav && idx > maxReachableIndex;
                  const isCompleted =
                    idx < currentIndex ||
                    ((card.type === 'mcq' || card.type === 'mcq_multi') &&
                      answers[idx] !== undefined) ||
                    (card.type === 'video' && videoProgress[idx]?.completed);

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => goToIndex(idx)}
                      disabled={isLocked}
                      className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                        isActive
                          ? 'bg-slate-100 font-semibold text-slate-900'
                          : isLocked
                            ? 'text-slate-400 cursor-not-allowed'
                            : 'text-slate-700 hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-base font-medium text-slate-500">
                          {idx + 1}. {getCardTypeName(card)}
                        </p>
                        <p className="truncate text-base font-semibold">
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
          </div>
        </main>

        {/* Bottom Thumb-Zone Navigation Bar (Always pinned without scrolling) */}
        <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-2">
          {isSummary ? (
            <div className="mx-auto flex max-w-2xl items-center justify-between gap-2.5">
              {!showSummaryReview && !isFirst && (
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Quay lại"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-2.5 text-slate-800 hover:bg-slate-50 active:scale-[0.98] cursor-pointer shrink-0"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
              )}

              {showSummaryReview ? (
                <button
                  type="button"
                  onClick={() => setShowSummaryReview(false)}
                  className="inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>Đóng xem lại</span>
                </button>
              ) : (
                wrongAnswers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowSummaryReview(true)}
                    className="inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap cursor-pointer"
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
                  className="inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-base font-semibold text-white transition-transform active:scale-[0.98] whitespace-nowrap cursor-pointer"
                  style={{ backgroundColor: 'var(--color-primary)' }}
                >
                  <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>Làm lại</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleExitLesson}
                  className="inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-base font-semibold text-white transition-transform active:scale-[0.98] whitespace-nowrap cursor-pointer"
                  style={{ backgroundColor: 'var(--color-primary)' }}
                >
                  <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{onBackToEditor ? 'Đóng xem trước' : 'Thoát bài'}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
              <button
                type="button"
                onClick={handlePrev}
                disabled={isFirst}
                className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-base font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
                className={`inline-flex min-h-[44px] min-w-[120px] flex-1 max-w-[220px] items-center justify-center gap-1.5 rounded-xl px-5 py-2 text-base font-semibold text-white transition-transform whitespace-nowrap cursor-pointer ${
                  canGoNext ? 'active:scale-[0.98]' : 'opacity-55'
                }`}
                style={{ backgroundColor: 'var(--color-primary)' }}
              >
                {!canGoNext && <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span>Tiếp</span>
                <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}
        </footer>

        {/* Mobile Outline Bottom Sheet */}
        {isOutlineOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end bg-slate-950/50 lg:hidden"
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
