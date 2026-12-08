import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Mic,
  XCircle,
} from 'lucide-react';
import {
  ScenarioAnswerState,
  ScenarioCardData,
  ScenarioChoiceLevel,
} from '../../types/lesson';
import { useResolvedMediaUrl } from '../../context/MediaContext';
import { RichText } from '../RichText';
import { CardHeader } from './CardHeader';
import { CARD_TYPOGRAPHY } from '../../utils/typography';
import { formatOrderingPoints } from '../../utils/orderingUtils';
import {
  computeBranchingCorrectStats,
  computeScenarioScore,
  findBestScenarioPath,
  getScenarioLevelShortLabel,
  getValidChoiceOrder,
  isStepSpeakAloudEnabled,
  normalizeScenarioChoiceLevel,
  resolveNextScenarioStep,
} from '../../utils/scenarioUtils';

interface ScenarioCardProps {
  card: ScenarioCardData;
  answerState?: ScenarioAnswerState;
  onUpdateState: (next: ScenarioAnswerState) => void;
}

const CHOICE_LABELS = ['A', 'B', 'C', 'D'];

function getLevelStyles(level: ScenarioChoiceLevel) {
  const normalized = normalizeScenarioChoiceLevel(level);
  if (normalized === 'correct') {
    return {
      border: 'border-[#53833A]',
      bg: 'bg-emerald-50/80',
      badge: 'bg-[#53833A] text-white',
      pill: 'border-emerald-200 bg-emerald-50 text-[#53833A]',
      text: 'text-[#53833A]',
    };
  }
  return {
    border: 'border-[#C8102E]',
    bg: 'bg-red-50/80',
    badge: 'bg-[#C8102E] text-white',
    pill: 'border-red-200 bg-red-50 text-[#C8102E]',
    text: 'text-[#C8102E]',
  };
}

function LevelIcon({
  level,
  className = 'h-5 w-5 shrink-0',
}: {
  level: ScenarioChoiceLevel;
  className?: string;
}) {
  if (normalizeScenarioChoiceLevel(level) === 'correct') {
    return (
      <CheckCircle2
        className={`${className} text-[#53833A]`}
        aria-hidden="true"
      />
    );
  }
  return (
    <XCircle className={`${className} text-[#C8102E]`} aria-hidden="true" />
  );
}

export function ScenarioCard({
  card,
  answerState,
  onUpdateState,
}: ScenarioCardProps) {
  const steps = card.steps ?? [];
  const path = answerState?.path ?? [];
  const isCompleted = Boolean(answerState?.completed);

  // When a learner clicks a choice, we show feedback on that step before advancing on "Tiếp"
  const [showingFeedbackForIndex, setShowingFeedbackForIndex] = useState<
    number | null
  >(() => {
    if (!answerState || answerState.completed || answerState.path.length === 0) {
      return null;
    }
    // If resumed on a final step that hadn't clicked "Xem tóm tắt", show its feedback
    const last = answerState.path[answerState.path.length - 1];
    const lastChoice = steps[last.stepIndex]?.choices[last.choiceIndex];
    const visited = new Set(answerState.path.map((p) => p.stepIndex));
    if (
      lastChoice &&
      resolveNextScenarioStep(steps, lastChoice.nextStep, visited) === 'end'
    ) {
      return last.stepIndex;
    }
    return null;
  });

  const [spokenStepIndices, setSpokenStepIndices] = useState<Set<number>>(
    () => new Set(),
  );
  const [checkedKeyPoints, setCheckedKeyPoints] = useState<
    Record<number, number[]>
  >({});

  // Reset local feedback screen when preview resets answerState to undefined
  useEffect(() => {
    if (!answerState || answerState.path.length === 0) {
      setShowingFeedbackForIndex(null);
      setSpokenStepIndices(new Set());
      setCheckedKeyPoints({});
    }
  }, [answerState]);

  const activeStepIndex = useMemo(() => {
    if (steps.length === 0) return 0;
    if (showingFeedbackForIndex !== null && steps[showingFeedbackForIndex]) {
      return showingFeedbackForIndex;
    }
    if (path.length === 0) return 0;
    const last = path[path.length - 1];
    const lastChoice = steps[last.stepIndex]?.choices[last.choiceIndex];
    if (!lastChoice) return 0;
    const visited = new Set(path.map((p) => p.stepIndex));
    const next = resolveNextScenarioStep(steps, lastChoice.nextStep, visited);
    return next === 'end' ? last.stepIndex : next;
  }, [path, showingFeedbackForIndex, steps]);

  const currentStep = steps[activeStepIndex];
  const stepImageUrl = useResolvedMediaUrl(currentStep?.image);
  const speakAloudEnabled = currentStep
    ? isStepSpeakAloudEnabled('scenario', currentStep)
    : false;

  // React immediately when trainer toggles speakAloud in Editor live preview
  useEffect(() => {
    setSpokenStepIndices((prev) => {
      if (!prev.has(activeStepIndex)) return prev;
      const next = new Set(prev);
      next.delete(activeStepIndex);
      return next;
    });
  }, [speakAloudEnabled, activeStepIndex]);

  const selectedEntryForActive =
    showingFeedbackForIndex === activeStepIndex
      ? path.find((p) => p.stepIndex === activeStepIndex)
      : undefined;
  const selectedChoice =
    selectedEntryForActive !== undefined
      ? currentStep?.choices[selectedEntryForActive.choiceIndex]
      : undefined;

  const visitedSet = useMemo(
    () => new Set(path.map((p) => p.stepIndex)),
    [path],
  );
  const nextTargetAfterSelected = selectedChoice
    ? resolveNextScenarioStep(steps, selectedChoice.nextStep, visitedSet)
    : 'end';

  const bestPath = useMemo(() => findBestScenarioPath(steps), [steps]);

  const hasSpokenCurrent = spokenStepIndices.has(activeStepIndex);
  const needsSpeakAloudGate =
    speakAloudEnabled && !selectedChoice && !hasSpokenCurrent;

  const sampleAnswerText = currentStep?.sampleAnswer?.trim() || '';
  const visibleKeyPoints = (currentStep?.keyPoints ?? [])
    .map((kp) => kp.trim())
    .filter(Boolean);
  const currentCheckedPoints = checkedKeyPoints[activeStepIndex] ?? [];

  const displayOrder = useMemo(
    () =>
      currentStep
        ? getValidChoiceOrder(currentStep.choices.length, currentStep.choiceOrder)
        : [],
    [currentStep],
  );

  const handleMarkSpoken = () => {
    setSpokenStepIndices((prev) => {
      const next = new Set(prev);
      next.add(activeStepIndex);
      return next;
    });
  };

  const handleToggleKeyPoint = (kpIdx: number) => {
    setCheckedKeyPoints((prev) => {
      const cur = prev[activeStepIndex] ?? [];
      const next = cur.includes(kpIdx)
        ? cur.filter((i) => i !== kpIdx)
        : [...cur, kpIdx];
      return { ...prev, [activeStepIndex]: next };
    });
  };

  const handlePickChoice = (choiceIdx: number) => {
    if (isCompleted || selectedEntryForActive) return;
    const picked = currentStep?.choices[choiceIdx];
    const result = normalizeScenarioChoiceLevel(picked?.level);
    const nextPath = [
      ...path,
      { stepIndex: activeStepIndex, choiceIndex: choiceIdx, result },
    ];
    const scored = computeScenarioScore(card, nextPath);
    setShowingFeedbackForIndex(activeStepIndex);
    onUpdateState({
      path: nextPath,
      completed: false,
      ...scored,
    });
  };

  const handleAdvanceStep = () => {
    if (!selectedChoice) return;
    const resolvedNext = resolveNextScenarioStep(
      steps,
      selectedChoice.nextStep,
      visitedSet,
    );
    if (resolvedNext === 'end') {
      const scored = computeScenarioScore(card, path);
      setShowingFeedbackForIndex(null);
      onUpdateState({
        path,
        completed: true,
        ...scored,
      });
    } else {
      setShowingFeedbackForIndex(null);
    }
  };

  if (steps.length === 0) {
    return (
      <article className="flex h-full flex-col justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center text-slate-500 shadow-sm">
        Thẻ tình huống chưa có bước nào.
      </article>
    );
  }

  const maxPoints = card.points ?? 1;
  const summaryScore = answerState
    ? computeScenarioScore(card, answerState.path)
    : { scoreRatio: 0, pointsEarned: 0, maxPoints };
  const stats = computeBranchingCorrectStats(card, path);
  const summaryPercent = stats.rawPercent;

  return (
    <article className={CARD_TYPOGRAPHY.cardSurface}>
      <CardHeader
        title={card.title}
        variant="content"
        points={maxPoints}
        className="mb-4"
      />

      {!isCompleted && currentStep && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 text-[0.86em] font-semibold text-slate-500">
            <span>
              Lượt {activeStepIndex + 1}/{steps.length}
            </span>
          </div>

          {stepImageUrl && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <img
                src={stepImageUrl}
                alt={`Minh họa bước ${activeStepIndex + 1}`}
                className="max-h-60 w-full object-cover"
              />
            </div>
          )}

          <div
            className={`rounded-xl border border-slate-200 bg-slate-50 p-4 text-slate-900 ${CARD_TYPOGRAPHY.body}`}
          >
            <RichText text={currentStep.situation} />
          </div>

          {/* Per-step speak-aloud gate (decorative icon only, no mic/recording) */}
          {needsSpeakAloudGate && (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-center">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-xs"
                style={{ color: 'var(--color-accent)' }}
              >
                <Mic className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="break-words text-[0.98em] font-semibold text-slate-900">
                Hãy nói thành tiếng cách bạn sẽ xử lý
              </p>
              <button
                type="button"
                onClick={handleMarkSpoken}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[0.96em] font-semibold text-white hover:opacity-95 active:scale-[0.99] cursor-pointer"
                style={{ backgroundColor: 'var(--color-accent)' }}
              >
                <span>Tôi đã nói xong</span>
              </button>
            </div>
          )}

          {!needsSpeakAloudGate && (
            <div className="flex flex-col gap-2.5" role="radiogroup">
              {displayOrder.map((origIdx, dispIdx) => {
                const choice = currentStep.choices[origIdx];
                if (!choice) return null;
                const isPicked = selectedEntryForActive?.choiceIndex === origIdx;
                const locked = selectedEntryForActive !== undefined;
                const style = getLevelStyles(choice.level);

                let containerCls =
                  'border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 cursor-pointer active:scale-[0.99]';
                let badgeCls = 'border-slate-300 bg-slate-50 text-slate-700';

                if (locked) {
                  if (isPicked) {
                    containerCls = `${style.border} ${style.bg} text-slate-900 cursor-default`;
                    badgeCls = `${style.badge} border-transparent`;
                  } else {
                    containerCls =
                      'border-slate-200 bg-white text-slate-400 opacity-70 cursor-default';
                  }
                }

                return (
                  <button
                    key={origIdx}
                    type="button"
                    disabled={locked}
                    role="radio"
                    aria-checked={isPicked}
                    onClick={() => handlePickChoice(origIdx)}
                    className={`flex min-h-[54px] w-full min-w-0 items-center gap-3.5 rounded-xl border-2 px-4 py-3 text-left transition-colors ${containerCls}`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-[0.9em] font-bold ${badgeCls}`}
                    >
                      {CHOICE_LABELS[dispIdx] ?? dispIdx + 1}
                    </span>
                    <span className={`min-w-0 flex-1 break-words font-medium ${CARD_TYPOGRAPHY.body}`}>
                      <RichText text={choice.text} inline />
                    </span>
                    {locked && isPicked && <LevelIcon level={choice.level} />}
                  </button>
                );
              })}
            </div>
          )}

          {selectedChoice && (
            <div
              role="status"
              className={`rounded-xl border p-4 @lg:p-5 ${getLevelStyles(selectedChoice.level).border} ${getLevelStyles(selectedChoice.level).bg}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <LevelIcon level={selectedChoice.level} />
                  <p
                    className={`text-[1.02em] font-bold ${getLevelStyles(selectedChoice.level).text}`}
                  >
                    {getScenarioLevelShortLabel(selectedChoice.level)}
                  </p>
                </div>
              </div>
              {selectedChoice.feedback && (
                <RichText
                  text={selectedChoice.feedback}
                  className={`mt-2 text-slate-800 ${CARD_TYPOGRAPHY.body}`}
                />
              )}

              {/* Reveal sample answer & key points ONLY after learner selected a choice */}
              {speakAloudEnabled &&
                (sampleAnswerText || visibleKeyPoints.length > 0) && (
                  <div className="mt-3.5 flex min-w-0 flex-col gap-3 rounded-xl border border-blue-200 bg-white/90 p-3.5">
                    {sampleAnswerText && (
                      <div>
                        <p className="text-[0.82em] font-bold uppercase tracking-wide text-[#0068B8]">
                          Câu trả lời mẫu
                        </p>
                        <RichText
                          text={sampleAnswerText}
                          className="mt-1 break-words text-[0.94em] leading-relaxed text-slate-900"
                        />
                      </div>
                    )}
                    {visibleKeyPoints.length > 0 && (
                      <div>
                        <p className="text-[0.82em] font-bold text-slate-700">
                          Các ý cần có:
                        </p>
                        <ul className="mt-1.5 flex flex-col gap-1.5">
                          {visibleKeyPoints.map((kp, kpIdx) => {
                            const checked = currentCheckedPoints.includes(kpIdx);
                            return (
                              <li key={kpIdx}>
                                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/40 px-3 py-2 text-[0.9em] text-slate-800">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => handleToggleKeyPoint(kpIdx)}
                                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#0068B8]"
                                  />
                                  <span className="min-w-0 flex-1 break-words">
                                    <RichText text={kp} inline />
                                  </span>
                                </label>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                    <p className="text-[0.78em] text-slate-500">
                      Phần tự nói và tự đối chiếu không tính điểm.
                    </p>
                  </div>
                )}

              <button
                type="button"
                onClick={handleAdvanceStep}
                className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-[0.98em] font-semibold text-white hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: 'var(--color-primary)' }}
              >
                <span>
                  {nextTargetAfterSelected === 'end'
                    ? 'Tiếp · Xem tóm tắt tình huống'
                    : `Tiếp · Sang lượt ${nextTargetAfterSelected + 1}`}
                </span>
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {isCompleted && (
        <div className="flex flex-col gap-5" role="status">
          {/* Score summary */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 @lg:p-5 ${
              summaryPercent >= 80
                ? 'border-emerald-300 bg-emerald-50/70'
                : summaryPercent >= 50
                  ? 'border-amber-300 bg-amber-50/70'
                  : 'border-red-300 bg-red-50/70'
            }`}
          >
            <div className="flex items-center gap-3">
              <Award
                className={`h-7 w-7 shrink-0 ${
                  summaryPercent >= 80
                    ? 'text-[#53833A]'
                    : summaryPercent >= 50
                      ? 'text-amber-600'
                      : 'text-[#C8102E]'
                }`}
                aria-hidden="true"
              />
              <div>
                <p className="text-[1.12em] font-bold text-slate-900 tabular-nums">
                  Kết quả: {stats.correctCount}/{stats.visitedCount} lượt Đúng –{' '}
                  {summaryPercent}%
                </p>
                <p className="text-[0.88em] font-medium text-slate-600 tabular-nums">
                  Điểm thẻ: {formatOrderingPoints(summaryScore.pointsEarned)}/
                  {formatOrderingPoints(summaryScore.maxPoints)} điểm
                </p>
              </div>
            </div>
          </div>

          {/* Learner's actual path */}
          <div className="flex flex-col gap-2.5">
            <h3 className="text-[1em] font-bold text-slate-900">
              Đường đi của bạn
            </h3>
            <ol className="flex flex-col gap-2.5">
              {path.map((entry, idx) => {
                const st = steps[entry.stepIndex];
                const ch = st?.choices[entry.choiceIndex];
                if (!st || !ch) return null;
                const style = getLevelStyles(ch.level);
                return (
                  <li
                    key={`${entry.stepIndex}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[0.84em] font-semibold text-slate-500">
                        Lượt {entry.stepIndex + 1}/{steps.length}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[0.8em] font-semibold ${style.pill}`}
                      >
                        {getScenarioLevelShortLabel(ch.level)}
                      </span>
                    </div>
                    <p className="mt-1 text-[0.94em] font-semibold text-slate-900">
                      Bạn chọn: <RichText text={ch.text} inline />
                    </p>
                    {ch.feedback && (
                      <RichText
                        text={ch.feedback}
                        className="mt-1 text-[0.88em] leading-relaxed text-slate-600"
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Best recommended path */}
          {bestPath.length > 0 && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-[#53833A]"
                  aria-hidden="true"
                />
                <h3 className="text-[1em] font-bold text-[#53833A]">
                  Câu trả lời đúng ở từng lượt
                </h3>
              </div>
              <ol className="flex flex-col gap-2">
                {bestPath.map((entry, idx) => {
                  const st = steps[entry.stepIndex];
                  const ch = st?.choices[entry.choiceIndex];
                  if (!st || !ch) return null;
                  return (
                    <li
                      key={`best-${entry.stepIndex}-${idx}`}
                      className="rounded-lg border border-emerald-200/80 bg-white p-3 text-[0.92em]"
                    >
                      <p className="font-semibold text-slate-900">
                        <span className="text-[#53833A]">
                          Lượt {entry.stepIndex + 1}/{steps.length}:
                        </span>{' '}
                        <RichText text={ch.text} inline />
                      </p>
                      {ch.feedback && (
                        <RichText
                          text={ch.feedback}
                          className="mt-1 text-[0.88em] leading-relaxed text-slate-600"
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
