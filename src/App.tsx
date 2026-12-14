import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Play, RefreshCw, RotateCcw, UserCheck } from 'lucide-react';
import {
  HtmlAttemptRecord,
  HtmlLearnerInfo,
  HtmlProgressRecord,
  LessonCard,
  LessonContent,
  McqAnswerState,
  OpenQuestionAnswerState,
  CategorizeAnswerState,
  HotspotAnswerState,
  NumericAnswerState,
  OrderingAnswerState,
  ScenarioAnswerState,
  VideoProgressState,
} from './types/lesson';
import { loadLessonContent, prepareLessonCards } from './utils/lessonLoader';
import { applyKeepTogether, toSingleLineText } from './utils/keepTogether';
import { buildScenarioAnswerState } from './utils/scenarioUtils';
import { evaluateOrderingAnswer } from './utils/orderingUtils';
import { evaluateHotspotAnswer } from './utils/hotspotUtils';
import { evaluateCategorizeAnswer } from './utils/categorizeUtils';
import { evaluateNumericAnswer } from './utils/numericUtils';
import {
  ScormResumeData,
  scormService,
  shouldShowScormResumePrompt,
} from './scorm/scormService';
import {
  clearHtmlAttempt,
  clearHtmlProgress,
  loadHtmlAttempt,
  loadHtmlLearnerInfo,
  loadHtmlProgress,
  saveHtmlLearnerInfo,
  saveHtmlProgress,
  shouldShowHtmlResumePrompt,
} from './utils/htmlResultStorage';
import {
  EditorProject,
  createStarterLesson,
  deleteProject,
  getProject,
  importProjectFile,
  listProjects,
  requestPersistentStorage,
  saveProject,
  seedDefaultProjectIfEmpty,
} from './utils/editorStorage';
import { Player } from './components/Player';
import { InAppBrowserGate } from './components/InAppBrowserGate';
import { EditorHome } from './components/editor/EditorHome';
import { EditorWorkspace } from './components/editor/EditorWorkspace';
import {
  dismissInAppInterstitialForSession,
  isInAppInterstitialDismissedForSession,
  shouldShowInAppBrowserPrompt,
} from './utils/inAppBrowser';

export default function App() {
  const [appMode, setAppMode] = useState<'loading' | 'player' | 'editor'>('loading');

  // Player state
  const [lesson, setLesson] = useState<LessonContent | null>(null);
  const [cards, setCards] = useState<LessonCard[]>([]);
  const [mcqOrders, setMcqOrders] = useState<Record<number, number[]>>({});
  const [scenarioOrders, setScenarioOrders] = useState<
    Record<number, number[][]>
  >({});
  const [orderingOrders, setOrderingOrders] = useState<
    Record<number, number[]>
  >({});
  const [initialIndex, setInitialIndex] = useState(0);
  const [initialAnswers, setInitialAnswers] = useState<
    Record<number, McqAnswerState>
  >({});
  const [initialVideoProgress, setInitialVideoProgress] = useState<
    Record<number, VideoProgressState>
  >({});
  const [initialOpenAnswers, setInitialOpenAnswers] = useState<
    Record<number, OpenQuestionAnswerState>
  >({});
  const [initialScenarioAnswers, setInitialScenarioAnswers] = useState<
    Record<number, ScenarioAnswerState>
  >({});
  const [initialOrderingAnswers, setInitialOrderingAnswers] = useState<
    Record<number, OrderingAnswerState>
  >({});
  const [initialHotspotAnswers, setInitialHotspotAnswers] = useState<
    Record<number, HotspotAnswerState>
  >({});
  const [initialCategorizeAnswers, setInitialCategorizeAnswers] = useState<
    Record<number, CategorizeAnswerState>
  >({});
  const [initialNumericAnswers, setInitialNumericAnswers] = useState<
    Record<number, NumericAnswerState>
  >({});
  const [pendingResume, setPendingResume] = useState<{
    lesson: LessonContent;
    resumeData: ScormResumeData;
  } | null>(null);
  const [canReturnToEditor, setCanReturnToEditor] = useState(false);
  const [isHtmlSession, setIsHtmlSession] = useState(false);
  const [htmlLearner, setHtmlLearner] = useState<HtmlLearnerInfo | null>(null);
  const [pendingHtmlEntry, setPendingHtmlEntry] =
    useState<LessonContent | null>(null);
  const [pendingHtmlResume, setPendingHtmlResume] = useState<{
    lesson: LessonContent;
    progress: HtmlProgressRecord;
  } | null>(null);
  const [htmlFormName, setHtmlFormName] = useState('');
  const [htmlFormEmpId, setHtmlFormEmpId] = useState('');
  const [htmlFormError, setHtmlFormError] = useState<string | null>(null);
  const [initialHtmlAttempt, setInitialHtmlAttempt] =
    useState<HtmlAttemptRecord | null>(null);
  const [playerRetryKey, setPlayerRetryKey] = useState(0);
  const [showInAppGate, setShowInAppGate] = useState(false);

  // Editor state
  const [projects, setProjects] = useState<EditorProject[]>([]);
  const [activeProject, setActiveProject] = useState<EditorProject | null>(null);
  const [activeProjectWarnings, setActiveProjectWarnings] = useState<string[]>([]);
  const [isStoragePersisted, setIsStoragePersisted] = useState<boolean | null>(
    null,
  );

  const [error, setError] = useState<string | null>(null);

  const startFresh = useCallback((data: LessonContent, notifyScorm: boolean) => {
    const prepared = prepareLessonCards(data);
    setLesson(data);
    setCards(prepared.cards);
    setMcqOrders(prepared.mcqOrders);
    setScenarioOrders(prepared.scenarioOrders);
    setOrderingOrders(prepared.orderingOrders);
    setInitialIndex(0);
    setInitialAnswers({});
    setInitialVideoProgress({});
    setInitialOpenAnswers({});
    setInitialScenarioAnswers({});
    setInitialOrderingAnswers({});
    setInitialHotspotAnswers({});
    setInitialCategorizeAnswers({});
    setInitialNumericAnswers({});
    setPendingResume(null);
    if (notifyScorm) {
      scormService.startFreshSession();
    }
  }, []);

  const handleContinueResume = () => {
    if (!pendingResume) return;
    const { lesson: data, resumeData } = pendingResume;
    const savedOrders = resumeData.suspendPayload?.mcqOrders;
    const savedScenarioOrders = resumeData.suspendPayload?.scenarioOrders;
    const savedOrderingOrders = resumeData.suspendPayload?.orderingOrders;
    const prepared = prepareLessonCards(data, savedOrders, {
      savedScenarioOrders,
      savedOrderingOrders,
    });

    const restoredAnswers: Record<number, McqAnswerState> = {};
    const rawAnswers = resumeData.suspendPayload?.answers ?? {};

    for (const [key, origVal] of Object.entries(rawAnswers)) {
      const cardIdx = Number(key);
      const card = prepared.cards[cardIdx];
      if (!card) continue;
      const order = prepared.mcqOrders[cardIdx];

      if (card.type === 'mcq' && typeof origVal === 'number') {
        const displayedIdx = order ? order.indexOf(origVal) : origVal;
        if (displayedIdx < 0 || displayedIdx >= card.options.length) continue;

        const maxPoints = card.points ?? 1;
        const isCorrect = displayedIdx === card.answer;
        restoredAnswers[cardIdx] = {
          selectedIndex: displayedIdx,
          originalSelectedIndex: origVal,
          isCorrect,
          pointsEarned: isCorrect ? maxPoints : 0,
          maxPoints,
          optionOrder: order,
        };
      } else if (card.type === 'mcq_multi' && Array.isArray(origVal)) {
        const displayedIndices = origVal
          .map((origIdx) => (order ? order.indexOf(origIdx) : origIdx))
          .filter((idx) => idx >= 0 && idx < card.options.length)
          .sort((a, b) => a - b);
        if (displayedIndices.length === 0) continue;

        const sortedAns = [...card.answers].sort((a, b) => a - b);
        const isCorrect =
          displayedIndices.length === sortedAns.length &&
          displayedIndices.every((val, i) => val === sortedAns[i]);
        const maxPoints = card.points ?? 1;
        restoredAnswers[cardIdx] = {
          selectedIndex: displayedIndices[0],
          selectedIndices: displayedIndices,
          originalSelectedIndices: [...origVal],
          isCorrect,
          pointsEarned: isCorrect ? maxPoints : 0,
          maxPoints,
          optionOrder: order,
        };
      }
    }

    const restoredScenarioAnswers: Record<number, ScenarioAnswerState> = {};
    const rawScenarios = resumeData.suspendPayload?.scenarioAnswers ?? {};
    for (const [key, raw] of Object.entries(rawScenarios)) {
      const cardIdx = Number(key);
      const card = prepared.cards[cardIdx];
      if (!card || (card.type !== 'scenario' && card.type !== 'roleplay')) continue;
      restoredScenarioAnswers[cardIdx] = buildScenarioAnswerState(
        card,
        raw.path,
        raw.completed,
      );
    }

    const restoredOrderingAnswers: Record<number, OrderingAnswerState> = {};
    const rawOrdering = resumeData.suspendPayload?.orderingAnswers ?? {};
    for (const [key, raw] of Object.entries(rawOrdering)) {
      const cardIdx = Number(key);
      const card = prepared.cards[cardIdx];
      if (!card || card.type !== 'ordering') continue;
      restoredOrderingAnswers[cardIdx] = evaluateOrderingAnswer(
        card,
        raw.currentOrder,
        raw.submitted,
        prepared.orderingOrders[cardIdx],
      );
    }

    const restoredHotspotAnswers: Record<number, HotspotAnswerState> = {};
    const rawHotspot = resumeData.suspendPayload?.hotspotAnswers ?? {};
    for (const [key, raw] of Object.entries(rawHotspot)) {
      const cardIdx = Number(key);
      const card = prepared.cards[cardIdx];
      if (!card || card.type !== 'hotspot') continue;
      restoredHotspotAnswers[cardIdx] = evaluateHotspotAnswer(card, {
        foundIndices: raw.foundIndices,
        wrongTaps: raw.wrongTaps,
        gaveUp: raw.gaveUp,
        completed: raw.completed,
      });
    }

    const restoredCategorizeAnswers: Record<number, CategorizeAnswerState> = {};
    const rawCat = resumeData.suspendPayload?.categorizeAnswers ?? {};
    for (const [key, raw] of Object.entries(rawCat)) {
      const cardIdx = Number(key);
      const card = prepared.cards[cardIdx];
      if (!card || card.type !== 'categorize') continue;
      restoredCategorizeAnswers[cardIdx] = evaluateCategorizeAnswer(
        card,
        raw.assignments,
        raw.submitted,
      );
    }

    const restoredNumericAnswers: Record<number, NumericAnswerState> = {};
    const rawNum = resumeData.suspendPayload?.numericAnswers ?? {};
    for (const [key, raw] of Object.entries(rawNum)) {
      const cardIdx = Number(key);
      const card = prepared.cards[cardIdx];
      if (!card || card.type !== 'numeric') continue;
      restoredNumericAnswers[cardIdx] = evaluateNumericAnswer(
        card,
        raw.rawInput,
        raw.submitted,
      );
    }

    const clampedIndex = Math.max(
      0,
      Math.min(prepared.cards.length - 1, resumeData.savedCardIndex),
    );

    setLesson(data);
    setCards(prepared.cards);
    setMcqOrders(prepared.mcqOrders);
    setScenarioOrders(prepared.scenarioOrders);
    setOrderingOrders(prepared.orderingOrders);
    setInitialIndex(clampedIndex);
    setInitialAnswers(restoredAnswers);
    setInitialVideoProgress(resumeData.suspendPayload?.videoProgress ?? {});
    setInitialOpenAnswers(resumeData.suspendPayload?.openAnswers ?? {});
    setInitialScenarioAnswers(restoredScenarioAnswers);
    setInitialOrderingAnswers(restoredOrderingAnswers);
    setInitialHotspotAnswers(restoredHotspotAnswers);
    setInitialCategorizeAnswers(restoredCategorizeAnswers);
    setInitialNumericAnswers(restoredNumericAnswers);
    setPendingResume(null);
  };

  const handleRestartFromPrompt = () => {
    if (!pendingResume) return;
    startFresh(pendingResume.lesson, true);
  };

  const bootstrapApp = useCallback(async () => {
    setAppMode('loading');
    setError(null);
    setShowInAppGate(false);

    try {
      const searchParams = new URLSearchParams(window.location.search);
      const isHtmlMode =
        Boolean(window.__MM_HTML_MODE__) || searchParams.get('mode') === 'html';
      const isFileProtocol = window.location.protocol === 'file:';
      const isPlayerParam = searchParams.get('mode') === 'player';

      let sampleData: LessonContent | null = null;
      let sampleError: unknown = null;

      try {
        sampleData = await loadLessonContent('./content.json');
      } catch (err) {
        sampleError = err;
      }

      if (isHtmlMode) {
        setCanReturnToEditor(false);
        setIsHtmlSession(true);
        setAppMode('player');
        if (!sampleData) {
          throw sampleError ?? new Error('Không thể tải dữ liệu bài học.');
        }
        if (
          !isInAppInterstitialDismissedForSession() &&
          shouldShowInAppBrowserPrompt({ scormActive: false })
        ) {
          setShowInAppGate(true);
        }

        const savedAttempt = loadHtmlAttempt(sampleData.id);
        if (savedAttempt) {
          const prepared = prepareLessonCards(sampleData, savedAttempt.mcqOrders, {
            savedScenarioOrders: savedAttempt.scenarioOrders,
            savedOrderingOrders: savedAttempt.orderingOrders,
          });
          const summaryIdx = prepared.cards.findIndex(
            (card) => card.type === 'summary',
          );
          const targetIdx =
            summaryIdx >= 0
              ? summaryIdx
              : Math.max(0, prepared.cards.length - 1);

          setLesson(sampleData);
          setCards(prepared.cards);
          setMcqOrders(prepared.mcqOrders);
          setScenarioOrders(prepared.scenarioOrders);
          setOrderingOrders(prepared.orderingOrders);
          setInitialIndex(targetIdx);
          setInitialAnswers(savedAttempt.answers ?? {});
          setInitialVideoProgress({});
          setInitialOpenAnswers(savedAttempt.openAnswers ?? {});
          setInitialScenarioAnswers(savedAttempt.scenarioAnswers ?? {});
          setInitialOrderingAnswers(savedAttempt.orderingAnswers ?? {});
          setInitialHotspotAnswers(savedAttempt.hotspotAnswers ?? {});
          setInitialCategorizeAnswers(savedAttempt.categorizeAnswers ?? {});
          setInitialNumericAnswers(savedAttempt.numericAnswers ?? {});
          setPendingResume(null);
          setPendingHtmlEntry(null);
          setPendingHtmlResume(null);
          setHtmlLearner({
            fullName: savedAttempt.learnerName,
            employeeId: savedAttempt.employeeId,
          });
          setInitialHtmlAttempt(savedAttempt);
        } else {
          const savedProgress = loadHtmlProgress(sampleData.id);
          if (savedProgress) {
            const hasStarted = shouldShowHtmlResumePrompt(savedProgress);

            setPendingResume(null);
            setPendingHtmlEntry(null);
            setInitialHtmlAttempt(null);
            setHtmlLearner({
              fullName: savedProgress.learnerName,
              employeeId: savedProgress.employeeId,
            });

            if (hasStarted) {
              setPendingHtmlResume({
                lesson: sampleData,
                progress: savedProgress,
              });
            } else {
              const prepared = prepareLessonCards(
                sampleData,
                savedProgress.mcqOrders,
                {
                  savedScenarioOrders: savedProgress.scenarioOrders,
                  savedOrderingOrders: savedProgress.orderingOrders,
                },
              );
              setLesson(sampleData);
              setCards(prepared.cards);
              setMcqOrders(prepared.mcqOrders);
              setScenarioOrders(prepared.scenarioOrders);
              setOrderingOrders(prepared.orderingOrders);
              setInitialIndex(0);
              setInitialAnswers({});
              setInitialVideoProgress({});
              setInitialOpenAnswers({});
              setInitialScenarioAnswers({});
              setInitialOrderingAnswers({});
              setInitialHotspotAnswers({});
              setInitialCategorizeAnswers({});
              setInitialNumericAnswers({});
              setPendingHtmlResume(null);
            }
          } else {
            const savedLearner = loadHtmlLearnerInfo(sampleData.id);
            setHtmlFormName(savedLearner?.fullName ?? '');
            setHtmlFormEmpId(
              (savedLearner?.employeeId ?? '').replace(/\D/g, '').slice(0, 8),
            );
            setHtmlFormError(null);
            setInitialHtmlAttempt(null);
            setPendingHtmlResume(null);
            setPendingHtmlEntry(sampleData);
          }
        }
        return;
      }

      setIsHtmlSession(false);
      const scormInfo = scormService.initialize(sampleData?.cards.length ?? 1);

      if (scormInfo !== null || isFileProtocol || isPlayerParam) {
        setCanReturnToEditor(false);
        setAppMode('player');
        if (!sampleData) {
          throw sampleError ?? new Error('Không thể tải dữ liệu bài học.');
        }
        if (
          !isInAppInterstitialDismissedForSession() &&
          shouldShowInAppBrowserPrompt({ scormActive: scormInfo !== null })
        ) {
          setShowInAppGate(true);
        }

        if (scormInfo && shouldShowScormResumePrompt(scormInfo)) {
          setPendingResume({ lesson: sampleData, resumeData: scormInfo });
        } else {
          startFresh(sampleData, scormInfo !== null);
        }
      } else {
        await seedDefaultProjectIfEmpty();
        const loaded = await listProjects();
        setProjects(loaded);
        setAppMode('editor');
      }
    } catch (err) {
      const friendlyMessage =
        err instanceof Error &&
        !err.message.includes('Failed to fetch') &&
        !err.message.includes('Unexpected') &&
        !err.message.includes('JSON')
          ? err.message
          : 'Không thể tải dữ liệu bài học. Vui lòng kiểm tra lại tệp content.json hoặc content.js.';
      setError(friendlyMessage);
      setAppMode('player');
    }
  }, [startFresh]);

  const handleStartHtmlLesson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingHtmlEntry) return;
    const fullName = htmlFormName.trim();
    const employeeId = htmlFormEmpId.replace(/\s+/g, '');
    if (!fullName) {
      setHtmlFormError('Vui lòng nhập Họ và tên.');
      return;
    }
    if (!/^\d{8}$/.test(employeeId)) {
      setHtmlFormError('Mã nhân viên gồm 8 chữ số, ví dụ 60060060');
      return;
    }

    const learnerInfo: HtmlLearnerInfo = { fullName, employeeId };
    saveHtmlLearnerInfo(pendingHtmlEntry.id, learnerInfo);
    const prepared = prepareLessonCards(pendingHtmlEntry);
    saveHtmlProgress(pendingHtmlEntry.id, {
      lessonId: pendingHtmlEntry.id,
      learnerName: fullName,
      employeeId,
      cardIndex: 0,
      answers: {},
      mcqOrders: prepared.mcqOrders,
      scenarioOrders: prepared.scenarioOrders,
      orderingOrders: prepared.orderingOrders,
      videoProgress: {},
      updatedAt: Date.now(),
    });

    setHtmlFormError(null);
    setHtmlLearner(learnerInfo);
    setInitialHtmlAttempt(null);
    setPendingHtmlEntry(null);
    setPendingHtmlResume(null);
    setLesson(pendingHtmlEntry);
    setCards(prepared.cards);
    setMcqOrders(prepared.mcqOrders);
    setScenarioOrders(prepared.scenarioOrders);
    setOrderingOrders(prepared.orderingOrders);
    setInitialIndex(0);
    setInitialAnswers({});
    setInitialVideoProgress({});
    setInitialOpenAnswers({});
    setInitialScenarioAnswers({});
    setInitialOrderingAnswers({});
    setInitialHotspotAnswers({});
    setInitialCategorizeAnswers({});
    setInitialNumericAnswers({});
    setPendingResume(null);
    setPlayerRetryKey((k) => k + 1);
  };

  const handleContinueHtmlResume = () => {
    if (!pendingHtmlResume) return;
    const { lesson: data, progress } = pendingHtmlResume;
    const prepared = prepareLessonCards(data, progress.mcqOrders, {
      savedScenarioOrders: progress.scenarioOrders,
      savedOrderingOrders: progress.orderingOrders,
    });
    const clampedIndex = Math.max(
      0,
      Math.min(prepared.cards.length - 1, progress.cardIndex),
    );

    setLesson(data);
    setCards(prepared.cards);
    setMcqOrders(prepared.mcqOrders);
    setScenarioOrders(prepared.scenarioOrders);
    setOrderingOrders(prepared.orderingOrders);
    setInitialIndex(clampedIndex);
    setInitialAnswers(progress.answers ?? {});
    setInitialVideoProgress(progress.videoProgress ?? {});
    setInitialOpenAnswers(progress.openAnswers ?? {});
    setInitialScenarioAnswers(progress.scenarioAnswers ?? {});
    setInitialOrderingAnswers(progress.orderingAnswers ?? {});
    setInitialHotspotAnswers(progress.hotspotAnswers ?? {});
    setInitialCategorizeAnswers(progress.categorizeAnswers ?? {});
    setInitialNumericAnswers(progress.numericAnswers ?? {});
    setHtmlLearner({
      fullName: progress.learnerName,
      employeeId: progress.employeeId,
    });
    setInitialHtmlAttempt(null);
    setPendingHtmlResume(null);
    setPlayerRetryKey((k) => k + 1);
  };

  const handleRestartHtmlFromPrompt = () => {
    if (!pendingHtmlResume) return;
    const { lesson: data, progress } = pendingHtmlResume;
    clearHtmlAttempt(data.id);
    clearHtmlProgress(data.id);
    const prepared = prepareLessonCards(data);
    saveHtmlProgress(data.id, {
      lessonId: data.id,
      learnerName: progress.learnerName,
      employeeId: progress.employeeId,
      cardIndex: 0,
      answers: {},
      mcqOrders: prepared.mcqOrders,
      scenarioOrders: prepared.scenarioOrders,
      orderingOrders: prepared.orderingOrders,
      videoProgress: {},
      updatedAt: Date.now(),
    });

    setHtmlLearner({
      fullName: progress.learnerName,
      employeeId: progress.employeeId,
    });
    setLesson(data);
    setCards(prepared.cards);
    setMcqOrders(prepared.mcqOrders);
    setScenarioOrders(prepared.scenarioOrders);
    setOrderingOrders(prepared.orderingOrders);
    setInitialIndex(0);
    setInitialAnswers({});
    setInitialVideoProgress({});
    setInitialOpenAnswers({});
    setInitialScenarioAnswers({});
    setInitialOrderingAnswers({});
    setInitialHotspotAnswers({});
    setInitialCategorizeAnswers({});
    setInitialNumericAnswers({});
    setInitialHtmlAttempt(null);
    setPendingHtmlResume(null);
    setPlayerRetryKey((k) => k + 1);
  };

  const handleHtmlRetry = useCallback(() => {
    if (!lesson) return;
    clearHtmlAttempt(lesson.id);
    clearHtmlProgress(lesson.id);
    const prepared = prepareLessonCards(lesson);
    if (htmlLearner) {
      saveHtmlProgress(lesson.id, {
        lessonId: lesson.id,
        learnerName: htmlLearner.fullName,
        employeeId: htmlLearner.employeeId,
        cardIndex: 0,
        answers: {},
        mcqOrders: prepared.mcqOrders,
        scenarioOrders: prepared.scenarioOrders,
        orderingOrders: prepared.orderingOrders,
        videoProgress: {},
        updatedAt: Date.now(),
      });
    }
    setLesson(lesson);
    setCards(prepared.cards);
    setMcqOrders(prepared.mcqOrders);
    setScenarioOrders(prepared.scenarioOrders);
    setOrderingOrders(prepared.orderingOrders);
    setInitialIndex(0);
    setInitialAnswers({});
    setInitialVideoProgress({});
    setInitialOpenAnswers({});
    setInitialScenarioAnswers({});
    setInitialOrderingAnswers({});
    setInitialHotspotAnswers({});
    setInitialCategorizeAnswers({});
    setInitialNumericAnswers({});
    setInitialHtmlAttempt(null);
    setPlayerRetryKey((k) => k + 1);
  }, [htmlLearner, lesson]);

  useEffect(() => {
    bootstrapApp();
  }, [bootstrapApp]);

  useEffect(() => {
    if (appMode !== 'editor') return;
    let active = true;
    requestPersistentStorage().then((persisted) => {
      if (active) setIsStoragePersisted(persisted);
    });
    return () => {
      active = false;
    };
  }, [appMode]);

  const handleCreateProject = async () => {
    const newLesson = createStarterLesson(projects.length + 1);
    const newProject: EditorProject = {
      projectId: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      lesson: newLesson,
      assetMetas: {},
      updatedAt: Date.now(),
    };
    await saveProject(newProject);
    const updated = await listProjects();
    setProjects(updated);
    setActiveProjectWarnings([]);
    setActiveProject(newProject);
  };

  const handleOpenProject = async (projectId: string) => {
    const found = await getProject(projectId);
    if (found) {
      setActiveProjectWarnings([]);
      setActiveProject(found);
    }
  };

  const handleImportProjectFile = async (file: File) => {
    const { project: imported, warnings } = await importProjectFile(file);
    const updated = await listProjects();
    setProjects(updated);
    setActiveProjectWarnings(warnings);
    setActiveProject(imported);
  };

  const handleDeleteProject = async (projectId: string) => {
    await deleteProject(projectId);
    const updated = await listProjects();
    setProjects(updated);
  };

  const handleOpenSamplePlayer = async () => {
    setAppMode('loading');
    setError(null);
    try {
      const data = await loadLessonContent('./content.json');
      setCanReturnToEditor(true);
      startFresh(data, false);
      setAppMode('player');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải bài học mẫu content.json.',
      );
      setCanReturnToEditor(true);
      setAppMode('player');
    }
  };

  const handleProjectSaved = useCallback((updated: EditorProject) => {
    setProjects((prev) =>
      prev
        .map((p) => (p.projectId === updated.projectId ? updated : p))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    );
  }, []);

  if (appMode === 'loading') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F5F6F8] p-6">
        <div className="text-center">
          <div
            className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-slate-200"
            style={{ borderTopColor: '#C8102E' }}
            aria-hidden="true"
          />
          <p className="text-base font-medium text-slate-700">
            Đang tải dữ liệu...
          </p>
        </div>
      </div>
    );
  }

  if (appMode === 'editor') {
    if (activeProject) {
      return (
        <EditorWorkspace
          project={activeProject}
          initialWarnings={activeProjectWarnings}
          onBackHome={async () => {
            const refreshed = await listProjects();
            setProjects(refreshed);
            setActiveProjectWarnings([]);
            setActiveProject(null);
          }}
          onProjectSaved={handleProjectSaved}
          onSwitchProject={async (nextProject, warnings = []) => {
            const refreshed = await listProjects();
            setProjects(refreshed);
            setActiveProjectWarnings(warnings);
            setActiveProject(nextProject);
          }}
        />
      );
    }

    return (
      <EditorHome
        projects={projects}
        isStoragePersisted={isStoragePersisted}
        onCreateNew={handleCreateProject}
        onOpenProject={handleOpenProject}
        onImportProjectFile={handleImportProjectFile}
        onDeleteProject={handleDeleteProject}
        onOpenSamplePlayer={handleOpenSamplePlayer}
      />
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F5F6F8] p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 text-center shadow-sm">
          <AlertCircle
            className="mx-auto mb-4 h-12 w-12 text-[#C8102E]"
            aria-hidden="true"
          />
          <h1 className="text-xl font-bold text-[#0068B8]">
            Chưa thể mở bài học
          </h1>
          <p className="mt-2 text-base leading-relaxed text-slate-700">
            {error}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {canReturnToEditor && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setAppMode('editor');
                }}
                className="inline-flex min-h-[48px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-base font-semibold text-slate-800 cursor-pointer"
              >
                Quay lại trình soạn
              </button>
            )}
            <button
              type="button"
              onClick={bootstrapApp}
              className="inline-flex min-h-[48px] min-w-[44px] items-center justify-center gap-2 rounded-xl bg-[#C8102E] px-6 py-3 text-base font-semibold text-white cursor-pointer"
            >
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
              <span>Tải lại</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const gateLesson =
    lesson ??
    pendingResume?.lesson ??
    pendingHtmlResume?.lesson ??
    pendingHtmlEntry;

  if (showInAppGate && gateLesson) {
    return (
      <InAppBrowserGate
        lessonTitle={gateLesson.title}
        primaryColor={gateLesson.theme?.primary || '#C8102E'}
        accentColor={gateLesson.theme?.accent || '#0068B8'}
        onContinueInApp={() => {
          dismissInAppInterstitialForSession();
          setShowInAppGate(false);
        }}
      />
    );
  }

  if (pendingResume) {
    const resumeCardNumber = pendingResume.resumeData.savedCardIndex + 1;
    const totalCards = pendingResume.lesson.cards.length;
    const primaryColor = pendingResume.lesson.theme?.primary || '#C8102E';
    const accentColor = pendingResume.lesson.theme?.accent || '#0068B8';

    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F5F6F8] p-4 sm:p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <p className="text-base font-medium text-slate-500">
            {pendingResume.lesson.title}
          </p>
          <h1
            className="mt-2 text-2xl font-bold leading-snug"
            style={{ color: accentColor }}
          >
            Tiếp tục bài học?
          </h1>
          <p className="mt-3 text-base sm:text-lg leading-relaxed text-slate-700">
            Bạn đang học đến thẻ{' '}
            <span className="font-bold tabular-nums text-slate-900">
              {resumeCardNumber}/{totalCards}
            </span>
            . Tiếp tục hay học lại từ đầu?
          </p>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={handleContinueResume}
              className="inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold text-white transition-transform active:scale-[0.99] cursor-pointer"
              style={{ backgroundColor: primaryColor }}
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              <span>Tiếp tục</span>
            </button>

            <button
              type="button"
              onClick={handleRestartFromPrompt}
              className="inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-base font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.99] cursor-pointer"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              <span>Học lại từ đầu</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (pendingHtmlResume) {
    const resumeCardNumber = pendingHtmlResume.progress.cardIndex + 1;
    const totalCards = pendingHtmlResume.lesson.cards.filter(
      (c) => !c.hidden,
    ).length;
    const primaryColor = pendingHtmlResume.lesson.theme?.primary || '#C8102E';
    const accentColor = pendingHtmlResume.lesson.theme?.accent || '#0068B8';

    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F5F6F8] p-4 sm:p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <p className="text-base font-medium text-slate-500">
            {applyKeepTogether(toSingleLineText(pendingHtmlResume.lesson.title))}
          </p>
          <p className="mt-1 text-base font-semibold text-slate-700">
            {pendingHtmlResume.progress.learnerName} ·{' '}
            <span className="tabular-nums">
              {pendingHtmlResume.progress.employeeId}
            </span>
          </p>
          <h1
            className="mt-2 text-2xl font-bold leading-snug"
            style={{ color: accentColor }}
          >
            Tiếp tục bài học?
          </h1>
          <p className="mt-3 text-base sm:text-lg leading-relaxed text-slate-700">
            Bạn đang học đến thẻ{' '}
            <span className="font-bold tabular-nums text-slate-900">
              {resumeCardNumber}/{totalCards}
            </span>
            . Tiếp tục hay học lại từ đầu?
          </p>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={handleContinueHtmlResume}
              className="inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold text-white transition-transform active:scale-[0.99] cursor-pointer"
              style={{ backgroundColor: primaryColor }}
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              <span>Tiếp tục</span>
            </button>

            <button
              type="button"
              onClick={handleRestartHtmlFromPrompt}
              className="inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-base font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.99] cursor-pointer"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              <span>Học lại từ đầu</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (pendingHtmlEntry) {
    const primaryColor = pendingHtmlEntry.theme?.primary || '#C8102E';
    const accentColor = pendingHtmlEntry.theme?.accent || '#0068B8';

    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F5F6F8] p-4 sm:p-6">
        <form
          onSubmit={handleStartHtmlLesson}
          className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm"
        >
          <div className="mb-4 flex items-center gap-3">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50"
              style={{ color: accentColor }}
            >
              <UserCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-base font-medium text-slate-500">
                Thông tin học viên
              </p>
              <h1
                className="truncate text-xl font-bold leading-snug"
                style={{ color: accentColor }}
              >
                {applyKeepTogether(toSingleLineText(pendingHtmlEntry.title))}
              </h1>
            </div>
          </div>

          <p className="text-base leading-relaxed text-slate-600">
            {applyKeepTogether(
              'Nhập họ tên và mã nhân viên để bắt đầu bài học và ghi nhận kết quả.',
            )}
          </p>

          <div className="mt-5 flex flex-col gap-4">
            <label className="block">
              <span className="mb-1.5 block text-base font-semibold text-slate-800">
                Họ và tên <span className="text-[#C8102E]">*</span>
              </span>
              <input
                type="text"
                value={htmlFormName}
                onChange={(e) => {
                  setHtmlFormName(e.target.value);
                  if (htmlFormError) setHtmlFormError(null);
                }}
                placeholder="Ví dụ: Nguyễn Văn An"
                autoComplete="name"
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 focus:border-[#0068B8] focus:outline-none"
              />
              <span className="mt-1.5 block text-sm text-slate-500">
                Viết đầy đủ, có dấu, ví dụ Nguyễn Văn An
              </span>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-base font-semibold text-slate-800">
                {applyKeepTogether('Mã nhân viên')}{' '}
                <span className="text-[#C8102E]">*</span>
              </span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={8}
                autoComplete="off"
                value={htmlFormEmpId}
                onChange={(e) => {
                  const digitsOnly = e.target.value
                    .replace(/\D/g, '')
                    .slice(0, 8);
                  setHtmlFormEmpId(digitsOnly);
                  if (htmlFormError) setHtmlFormError(null);
                }}
                placeholder="Ví dụ: 60060060"
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 focus:border-[#0068B8] focus:outline-none"
              />
            </label>

            {htmlFormError && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-base font-semibold text-[#C8102E]"
              >
                {htmlFormError}
              </p>
            )}

            <button
              type="submit"
              className="mt-1 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold text-white transition-transform active:scale-[0.99] cursor-pointer"
              style={{ backgroundColor: primaryColor }}
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              <span>Bắt đầu bài học</span>
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (!lesson) return null;

  return (
    <Player
      key={playerRetryKey}
      lesson={lesson}
      cards={cards}
      initialIndex={initialIndex}
      initialAnswers={initialAnswers}
      initialMcqOrders={mcqOrders}
      initialScenarioOrders={scenarioOrders}
      initialOrderingOrders={orderingOrders}
      initialVideoProgress={initialVideoProgress}
      initialOpenAnswers={initialOpenAnswers}
      initialScenarioAnswers={initialScenarioAnswers}
      initialOrderingAnswers={initialOrderingAnswers}
      initialHotspotAnswers={initialHotspotAnswers}
      initialCategorizeAnswers={initialCategorizeAnswers}
      initialNumericAnswers={initialNumericAnswers}
      htmlMode={isHtmlSession}
      htmlLearner={htmlLearner}
      initialHtmlAttempt={initialHtmlAttempt}
      onHtmlRetry={isHtmlSession ? handleHtmlRetry : undefined}
      onBackToEditor={
        canReturnToEditor ? () => setAppMode('editor') : undefined
      }
    />
  );
}
