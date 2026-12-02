import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  List as ListIcon,
  Lock,
  LogOut,
  X,
} from 'lucide-react';
import {
  LessonCard,
  LessonContent,
  McqAnswerState,
  VideoProgressState,
  WrongAnswerDetail,
} from '../types/lesson';
import { scormService } from '../scorm/scormService';
import { TitleCard } from './cards/TitleCard';
import { TextImageCard } from './cards/TextImageCard';
import { ListCard } from './cards/ListCard';
import { FlipCard } from './cards/FlipCard';
import { VideoCard } from './cards/VideoCard';
import { McqCard } from './cards/McqCard';
import { SummaryCard } from './cards/SummaryCard';

interface PlayerProps {
  lesson: LessonContent;
  cards: LessonCard[];
  initialIndex?: number;
  initialAnswers?: Record<number, McqAnswerState>;
  initialMcqOrders?: Record<number, number[]>;
  initialVideoProgress?: Record<number, VideoProgressState>;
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
    case 'mcq':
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
    case 'mcq':
      return 'Trắc nghiệm';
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

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hasRecordedCompletionRef = useRef(false);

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
    () => cards.some((card) => card.type === 'mcq'),
    [cards],
  );

  const { earnedPoints, totalPoints, wrongAnswers } = useMemo(() => {
    let earned = 0;
    let total = 0;
    const wrong: WrongAnswerDetail[] = [];

    cards.forEach((card, idx) => {
      if (card.type !== 'mcq') return;
      const pts = card.points ?? 1;
      total += pts;
      const ans = answers[idx];
      if (ans) {
        earned += ans.pointsEarned;
        if (!ans.isCorrect) {
          wrong.push({
            cardIndex: idx,
            question: card.question,
            selectedOptionText: card.options[ans.selectedIndex] ?? '',
            correctOptionText: card.options[card.answer] ?? '',
            explain: card.explain,
          });
        }
      }
    });

    return { earnedPoints: earned, totalPoints: total, wrongAnswers: wrong };
  }, [answers, cards]);

  // Determine whether completion criteria are met right now
  const isCompletionSatisfied = useMemo(() => {
    if (hasTest) {
      const allMcqsAnswered = cards.every(
        (card, idx) => card.type !== 'mcq' || answers[idx] !== undefined,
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

  // Keep latest snapshot in ref for pagehide/beforeunload handlers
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

  // Record final SCORM completion (passed/failed + score OR completed) once achieved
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

  // Commit bookmark & suspend_data whenever card changes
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
  }, [currentIndex]);

  // Commit and set exit status when closing tab (pagehide / beforeunload)
  useEffect(() => {
    const handleUnload = () => {
      const snap = latestStateRef.current;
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

    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, []);

  const getLockReason = useCallback(
    (index: number): string | null => {
      if (freeNav) return null;
      const card = cards[index];
      if (!card) return null;

      if (card.type === 'mcq' && answers[index] === undefined) {
        return 'Vui lòng chọn một đáp án để tiếp tục.';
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
      if (isExited || isOutlineOpen) return;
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

    const nextAnswers: Record<number, McqAnswerState> = {
      ...answers,
      [cardIndex]: {
        selectedIndex: optionIndex,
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
  };

  const handleExitLesson = () => {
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
    <div
      style={themeStyle}
      className="flex h-[100dvh] flex-col overflow-hidden bg-[#F5F6F8] text-slate-900"
    >
      {/* Top Progress Bar + Compact Header */}
      <header className="shrink-0 border-b border-slate-200 bg-white">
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
          <p className="truncate text-base font-bold text-slate-900">
            {lesson.title}
          </p>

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
                  {currentCard.type === 'title' && (
                    <TitleCard
                      card={currentCard}
                      lessonTitle={lesson.title}
                      onStart={handleNext}
                    />
                  )}
                  {currentCard.type === 'text_image' && (
                    <TextImageCard card={currentCard} />
                  )}
                  {currentCard.type === 'list' && <ListCard card={currentCard} />}
                  {currentCard.type === 'flip' && <FlipCard card={currentCard} />}
                  {currentCard.type === 'video' && (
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
                  {currentCard.type === 'mcq' && (
                    <McqCard
                      card={currentCard}
                      answerState={answers[currentIndex]}
                      onSelectOption={(optIdx) =>
                        handleSelectMcq(currentIndex, optIdx)
                      }
                    />
                  )}
                  {currentCard.type === 'summary' && (
                    <SummaryCard
                      card={currentCard}
                      lessonTitle={lesson.title}
                      passScore={passScore}
                      earnedPoints={earnedPoints}
                      totalPoints={totalPoints}
                      wrongAnswers={wrongAnswers}
                      showReview={showSummaryReview}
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
                  (card.type === 'mcq' && answers[idx] !== undefined) ||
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

            <button
              type="button"
              onClick={handleExitLesson}
              className="inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-base font-semibold text-white transition-transform active:scale-[0.98] whitespace-nowrap cursor-pointer"
              style={{ backgroundColor: 'var(--color-primary)' }}
            >
              <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Thoát bài</span>
            </button>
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
  );
}
