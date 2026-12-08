import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Mic,
  XCircle,
} from 'lucide-react';
import {
  RoleplayCardData,
  ScenarioAnswerState,
  ScenarioChoiceLevel,
} from '../../types/lesson';
import { useResolvedMediaUrl } from '../../context/MediaContext';
import { RichText } from '../RichText';
import { applyKeepTogether } from '../../utils/keepTogether';
import { CardHeader } from './CardHeader';
import { CARD_TYPOGRAPHY } from '../../utils/typography';
import { formatOrderingPoints } from '../../utils/orderingUtils';
import {
  computeBranchingCorrectStats,
  computeScenarioScore,
  findBestScenarioPath,
  getRoleplayInitials,
  getScenarioLevelShortLabel,
  getValidChoiceOrder,
  isStepSpeakAloudEnabled,
  normalizeScenarioChoiceLevel,
  resolveNextScenarioStep,
} from '../../utils/scenarioUtils';

interface RoleplayCardProps {
  card: RoleplayCardData;
  answerState?: ScenarioAnswerState;
  onUpdateState: (next: ScenarioAnswerState) => void;
}

const CHOICE_LABELS = ['A', 'B', 'C'];

function getLevelStyles(level: ScenarioChoiceLevel) {
  if (normalizeScenarioChoiceLevel(level) === 'correct') {
    return {
      border: 'border-[#53833A]',
      bg: 'bg-emerald-50/80',
      pill: 'border-emerald-200 bg-emerald-50 text-[#53833A]',
      text: 'text-[#53833A]',
    };
  }
  return {
    border: 'border-[#C8102E]',
    bg: 'bg-red-50/80',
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

function CharacterAvatar({
  name,
  avatarUrl,
  bgColor,
  size = 'md',
}: {
  name: string;
  avatarUrl?: string;
  bgColor: string;
  size?: 'sm' | 'md';
}) {
  const dim = size === 'sm' ? 'h-8 w-8 text-xs' : 'h-11 w-11 text-sm';
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name || 'Nhân vật'}
        className={`${dim} shrink-0 rounded-full border border-slate-200 object-cover`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${dim} inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-xs`}
      style={{ backgroundColor: bgColor }}
    >
      {getRoleplayInitials(name)}
    </span>
  );
}

export function RoleplayCard({
  card,
  answerState,
  onUpdateState,
}: RoleplayCardProps) {
  const steps = card.steps ?? [];
  const path = answerState?.path ?? [];
  const isCompleted = Boolean(answerState?.completed);

  const characterName = applyKeepTogether(
    card.character?.name?.trim() || 'Khách hàng',
  );
  const characterRole = applyKeepTogether(card.character?.role?.trim() || '');
  const avatarColor = card.character?.avatarColor || '#0068B8';
  const avatarUrl = useResolvedMediaUrl(card.character?.avatar);

  const [showingFeedbackForIndex, setShowingFeedbackForIndex] = useState<
    number | null
  >(() => {
    if (!answerState || answerState.completed || answerState.path.length === 0) {
      return null;
    }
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

  // Tracks which step indices have passed the per-step speak-aloud gate
  const [spokenStepIndices, setSpokenStepIndices] = useState<Set<number>>(
    () => new Set(),
  );
  const [checkedKeyPoints, setCheckedKeyPoints] = useState<
    Record<number, number[]>
  >({});
  const [showTranscript, setShowTranscript] = useState(false);

  useEffect(() => {
    if (!answerState || answerState.path.length === 0) {
      setShowingFeedbackForIndex(null);
      setSpokenStepIndices(new Set());
      setCheckedKeyPoints({});
      setShowTranscript(false);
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

  const selectedEntryForActive =
    showingFeedbackForIndex === activeStepIndex
      ? path.find((p) => p.stepIndex === activeStepIndex)
      : undefined;
  const selectedChoice =
    selectedEntryForActive !== undefined
      ? currentStep?.choices[selectedEntryForActive.choiceIndex]
      : undefined;

  const priorPathEntries = useMemo(() => {
    if (showingFeedbackForIndex === null) return path;
    return path.filter((entry) => entry.stepIndex !== showingFeedbackForIndex);
  }, [path, showingFeedbackForIndex]);

  const visitedSet = useMemo(
    () => new Set(path.map((p) => p.stepIndex)),
    [path],
  );
  const nextTargetAfterSelected = selectedChoice
    ? resolveNextScenarioStep(steps, selectedChoice.nextStep, visitedSet)
    : 'end';

  const bestPath = useMemo(() => findBestScenarioPath(steps), [steps]);

  const speakAloudEnabled = currentStep
    ? isStepSpeakAloudEnabled('roleplay', currentStep)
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

  const handlePickChoice = (origChoiceIdx: number) => {
    if (isCompleted || selectedEntryForActive) return;
    const picked = currentStep?.choices[origChoiceIdx];
    const result = normalizeScenarioChoiceLevel(picked?.level);
    const nextPath = [
      ...path,
      { stepIndex: activeStepIndex, choiceIndex: origChoiceIdx, result },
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
        Thẻ đóng vai chưa có lượt hội thoại nào.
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
    <article className={`${CARD_TYPOGRAPHY.cardSurface} overflow-hidden`}>
      <CardHeader
        title={card.title}
        variant="content"
        points={maxPoints}
        className="mb-3.5"
      />

      {/* Character Header */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 @lg:p-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <CharacterAvatar
            name={characterName}
            avatarUrl={avatarUrl}
            bgColor={avatarColor}
            size="md"
          />
          <div className="min-w-0">
            <p className="truncate text-[0.98em] font-bold text-slate-900">
              {characterName}
            </p>
            {characterRole && (
              <p className="truncate text-[0.82em] font-medium text-slate-500">
                {characterRole}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Active Chat View */}
      {!isCompleted && currentStep && (
        <div className="flex min-w-0 flex-col gap-3.5">
          <div className="flex items-center justify-between text-[0.82em] font-semibold text-slate-500">
            <span>
              Lượt {activeStepIndex + 1}/{steps.length}
            </span>
          </div>

          {/* Chat Thread */}
          <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200/80 bg-[#F7F8FA] p-3 @lg:p-4">
            {/* Prior turns */}
            {priorPathEntries.map((entry, idx) => {
              const st = steps[entry.stepIndex];
              const ch = st?.choices[entry.choiceIndex];
              if (!st || !ch) return null;
              return (
                <div
                  key={`hist-${entry.stepIndex}-${idx}`}
                  className="flex min-w-0 flex-col gap-2 opacity-80"
                >
                  <div className="flex min-w-0 items-end gap-2">
                    <CharacterAvatar
                      name={characterName}
                      avatarUrl={avatarUrl}
                      bgColor={avatarColor}
                      size="sm"
                    />
                    <div className="min-w-0 max-w-[85%] break-words rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3 py-2 text-[0.9em] leading-relaxed text-slate-800">
                      <RichText text={st.situation} />
                    </div>
                  </div>
                  <div className="flex min-w-0 justify-end">
                    <div
                      className="min-w-0 max-w-[85%] break-words rounded-2xl rounded-br-sm px-3 py-2 text-[0.9em] leading-relaxed text-white"
                      style={{ backgroundColor: 'var(--color-accent)' }}
                    >
                      <RichText text={ch.text} />
                    </div>
                  </div>
                  {ch.reply?.trim() && (
                    <div className="flex min-w-0 items-end gap-2">
                      <CharacterAvatar
                        name={characterName}
                        avatarUrl={avatarUrl}
                        bgColor={avatarColor}
                        size="sm"
                      />
                      <div className="min-w-0 max-w-[85%] break-words rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3 py-2 text-[0.9em] leading-relaxed text-slate-800">
                        <RichText text={ch.reply} />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Current turn: character line */}
            <div className="flex min-w-0 items-end gap-2">
              <CharacterAvatar
                name={characterName}
                avatarUrl={avatarUrl}
                bgColor={avatarColor}
                size="sm"
              />
              <div
                className={`min-w-0 max-w-[85%] break-words rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-slate-900 shadow-2xs ${CARD_TYPOGRAPHY.body}`}
              >
                <p className="mb-0.5 text-[0.7647em] font-bold text-slate-500">
                  {characterName}
                </p>
                <RichText text={currentStep.situation} />
              </div>
            </div>

            {/* If chosen: learner bubble + character reply bubble */}
            {selectedChoice && (
              <>
                <div className="flex min-w-0 justify-end">
                  <div
                    className={`min-w-0 max-w-[85%] break-words rounded-2xl rounded-br-sm px-3.5 py-2.5 text-white shadow-2xs ${CARD_TYPOGRAPHY.body}`}
                    style={{ backgroundColor: 'var(--color-accent)' }}
                  >
                    <p className="mb-0.5 text-[0.7647em] font-semibold text-white/80">
                      Bạn
                    </p>
                    <RichText text={selectedChoice.text} />
                  </div>
                </div>

                {selectedChoice.reply?.trim() && (
                  <div className="flex min-w-0 items-end gap-2">
                    <CharacterAvatar
                      name={characterName}
                      avatarUrl={avatarUrl}
                      bgColor={avatarColor}
                      size="sm"
                    />
                    <div
                      className={`min-w-0 max-w-[85%] break-words rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-slate-900 shadow-2xs ${CARD_TYPOGRAPHY.body}`}
                    >
                      <p className="mb-0.5 text-[0.7647em] font-bold text-slate-500">
                        {characterName} đáp lại
                      </p>
                      <RichText text={selectedChoice.reply} />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Speak-aloud gate (decorative icon only, no mic/recording) */}
          {needsSpeakAloudGate && (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-center">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-xs"
                style={{ color: 'var(--color-accent)' }}
              >
                <Mic className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="break-words text-[0.96em] font-semibold text-slate-900">
                Hãy nói thành tiếng câu bạn sẽ trả lời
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

          {/* Reply choices (2-3) — shown immediately after clicking "Tôi đã nói xong" */}
          {!selectedChoice && !needsSpeakAloudGate && (
            <div className="flex min-w-0 flex-col gap-2" role="radiogroup">
              <p className={`font-semibold ${CARD_TYPOGRAPHY.instruction}`}>
                Chọn câu trả lời của bạn:
              </p>
              {displayOrder.map((origIdx, dispIdx) => {
                const choice = currentStep.choices[origIdx];
                if (!choice) return null;
                return (
                  <button
                    key={origIdx}
                    type="button"
                    role="radio"
                    aria-checked={false}
                    onClick={() => handlePickChoice(origIdx)}
                    className="flex min-h-[48px] w-full min-w-0 items-start gap-2.5 rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 text-left text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50 active:scale-[0.99] cursor-pointer"
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-[0.84em] font-bold text-slate-700">
                      {CHOICE_LABELS[dispIdx] ?? dispIdx + 1}
                    </span>
                    <span className={`min-w-0 flex-1 break-words font-medium ${CARD_TYPOGRAPHY.body}`}>
                      <RichText text={choice.text} inline />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Coaching feedback + optional sample answer / key points + Next button */}
          {selectedChoice && (
            <div
              role="status"
              className={`min-w-0 rounded-xl border p-3.5 @lg:p-4 ${getLevelStyles(selectedChoice.level).border} ${getLevelStyles(selectedChoice.level).bg}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <LevelIcon level={selectedChoice.level} />
                  <p
                    className={`text-[0.98em] font-bold ${getLevelStyles(selectedChoice.level).text}`}
                  >
                    {getScenarioLevelShortLabel(selectedChoice.level)}
                  </p>
                </div>
              </div>
              {selectedChoice.feedback && (
                <RichText
                  text={selectedChoice.feedback}
                  className="mt-2 break-words text-[0.93em] leading-relaxed text-slate-800"
                />
              )}

              {/* Reveal sample answer & key points ONLY after learner selected a choice */}
              {speakAloudEnabled &&
                (sampleAnswerText || visibleKeyPoints.length > 0) && (
                  <div className="mt-3.5 flex min-w-0 flex-col gap-3 rounded-xl border border-blue-200 bg-white/90 p-3.5">
                    {sampleAnswerText && (
                      <div>
                        <p className="text-[0.8em] font-bold uppercase tracking-wide text-[#0068B8]">
                          Câu trả lời mẫu
                        </p>
                        <RichText
                          text={sampleAnswerText}
                          className="mt-1 break-words text-[0.93em] leading-relaxed text-slate-900"
                        />
                      </div>
                    )}
                    {visibleKeyPoints.length > 0 && (
                      <div>
                        <p className="text-[0.8em] font-bold text-slate-700">
                          Các ý cần có:
                        </p>
                        <ul className="mt-1.5 flex flex-col gap-1.5">
                          {visibleKeyPoints.map((kp, kpIdx) => {
                            const checked = currentCheckedPoints.includes(kpIdx);
                            return (
                              <li key={kpIdx}>
                                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/40 px-3 py-2 text-[0.88em] text-slate-800">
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
                className="mt-3.5 inline-flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-[0.96em] font-semibold text-white hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: 'var(--color-primary)' }}
              >
                <span>
                  {nextTargetAfterSelected === 'end'
                    ? 'Tiếp · Xem kết quả hội thoại'
                    : `Tiếp · Sang lượt ${nextTargetAfterSelected + 1}`}
                </span>
                <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* End Summary */}
      {isCompleted && (
        <div className="flex min-w-0 flex-col gap-4" role="status">
          <div
            className={`rounded-xl border p-4 ${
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
              <div className="min-w-0">
                <p className="text-[1.12em] font-bold text-slate-900 tabular-nums">
                  Kết quả: {stats.correctCount}/{stats.visitedCount} lượt Đúng –{' '}
                  {summaryPercent}%
                </p>
                <p className="mt-0.5 text-[0.88em] font-medium text-slate-600 tabular-nums">
                  Điểm thẻ: {formatOrderingPoints(summaryScore.pointsEarned)}/
                  {formatOrderingPoints(summaryScore.maxPoints)} điểm
                </p>
              </div>
            </div>
          </div>

          {/* Collapsible learner transcript */}
          <div className="rounded-xl border border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => setShowTranscript((v) => !v)}
              className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-[0.92em] font-semibold text-slate-800 cursor-pointer"
            >
              <span>Xem lại lựa chọn của bạn ({path.length} lượt)</span>
              {showTranscript ? (
                <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </button>
            {showTranscript && (
              <ol className="flex flex-col gap-2 border-t border-slate-200 p-3">
                {path.map((entry, idx) => {
                  const st = steps[entry.stepIndex];
                  const ch = st?.choices[entry.choiceIndex];
                  if (!st || !ch) return null;
                  const style = getLevelStyles(ch.level);
                  return (
                    <li
                      key={`sum-${entry.stepIndex}-${idx}`}
                      className="rounded-lg border border-slate-200 bg-white p-3 text-[0.88em]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-semibold text-slate-500">
                          Lượt {entry.stepIndex + 1}/{steps.length}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[0.82em] font-semibold tabular-nums ${style.pill}`}
                        >
                          {getScenarioLevelShortLabel(ch.level)}
                        </span>
                      </div>
                      <p className="mt-1 break-words font-semibold text-slate-900">
                        Bạn: <RichText text={ch.text} inline />
                      </p>
                      {ch.feedback && (
                        <RichText
                          text={ch.feedback}
                          className="mt-1 break-words text-slate-600"
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* Correct answers per turn */}
          {bestPath.length > 0 && (
            <div className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 @lg:p-4">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-[#53833A]"
                  aria-hidden="true"
                />
                <h3 className="text-[0.98em] font-bold text-[#53833A]">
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
                      className="min-w-0 rounded-lg border border-emerald-200/80 bg-white p-3 text-[0.9em]"
                    >
                      <span className="font-bold text-[#53833A]">
                        Lượt {entry.stepIndex + 1}/{steps.length}
                      </span>
                      <p className="mt-1 break-words text-[0.88em] text-slate-500">
                        {characterName}: <RichText text={st.situation} inline />
                      </p>
                      <p className="mt-1 break-words font-semibold text-slate-900">
                        Đáp án đúng: <RichText text={ch.text} inline />
                      </p>
                      {ch.feedback && (
                        <RichText
                          text={ch.feedback}
                          className="mt-1 break-words text-[0.86em] leading-relaxed text-slate-600"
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
