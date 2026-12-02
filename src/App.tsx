import { useEffect, useState } from 'react';
import { AlertCircle, Play, RefreshCw, RotateCcw } from 'lucide-react';
import {
  LessonCard,
  LessonContent,
  McqAnswerState,
  VideoProgressState,
} from './types/lesson';
import { loadLessonContent, prepareLessonCards } from './utils/lessonLoader';
import { ScormResumeData, scormService } from './scorm/scormService';
import { Player } from './components/Player';

export default function App() {
  const [lesson, setLesson] = useState<LessonContent | null>(null);
  const [cards, setCards] = useState<LessonCard[]>([]);
  const [mcqOrders, setMcqOrders] = useState<Record<number, number[]>>({});
  const [initialIndex, setInitialIndex] = useState(0);
  const [initialAnswers, setInitialAnswers] = useState<
    Record<number, McqAnswerState>
  >({});
  const [initialVideoProgress, setInitialVideoProgress] = useState<
    Record<number, VideoProgressState>
  >({});
  const [pendingResume, setPendingResume] = useState<{
    lesson: LessonContent;
    resumeData: ScormResumeData;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const startFresh = (data: LessonContent, notifyScorm: boolean) => {
    const prepared = prepareLessonCards(data);
    setLesson(data);
    setCards(prepared.cards);
    setMcqOrders(prepared.mcqOrders);
    setInitialIndex(0);
    setInitialAnswers({});
    setInitialVideoProgress({});
    setPendingResume(null);
    if (notifyScorm) {
      scormService.startFreshSession();
    }
  };

  const handleContinueResume = () => {
    if (!pendingResume) return;
    const { lesson: data, resumeData } = pendingResume;
    const savedOrders = resumeData.suspendPayload?.mcqOrders;
    const prepared = prepareLessonCards(data, savedOrders);

    const restoredAnswers: Record<number, McqAnswerState> = {};
    const rawAnswers = resumeData.suspendPayload?.answers ?? {};
    for (const [key, selectedIdx] of Object.entries(rawAnswers)) {
      const cardIdx = Number(key);
      const card = prepared.cards[cardIdx];
      if (!card || card.type !== 'mcq') continue;
      const maxPoints = card.points ?? 1;
      const isCorrect = selectedIdx === card.answer;
      restoredAnswers[cardIdx] = {
        selectedIndex: selectedIdx,
        isCorrect,
        pointsEarned: isCorrect ? maxPoints : 0,
        maxPoints,
        optionOrder: prepared.mcqOrders[cardIdx],
      };
    }

    setLesson(data);
    setCards(prepared.cards);
    setMcqOrders(prepared.mcqOrders);
    setInitialIndex(resumeData.savedCardIndex);
    setInitialAnswers(restoredAnswers);
    setInitialVideoProgress(resumeData.suspendPayload?.videoProgress ?? {});
    setPendingResume(null);
  };

  const handleRestartFromPrompt = () => {
    if (!pendingResume) return;
    startFresh(pendingResume.lesson, true);
  };

  const fetchLesson = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await loadLessonContent('./content.json');
      const scormInfo = scormService.initialize(data.cards.length);

      if (
        scormInfo &&
        (scormInfo.entry === 'resume' ||
          (scormInfo.lessonStatus === 'incomplete' &&
            (scormInfo.hasRawSuspendData || scormInfo.hasRawLocation)))
      ) {
        setPendingResume({ lesson: data, resumeData: scormInfo });
      } else {
        startFresh(data, scormInfo !== null);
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
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLesson();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F5F6F8] p-6">
        <div className="text-center">
          <div
            className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-slate-200"
            style={{ borderTopColor: '#C8102E' }}
            aria-hidden="true"
          />
          <p className="text-base font-medium text-slate-700">
            Đang tải bài học...
          </p>
        </div>
      </div>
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
          <button
            type="button"
            onClick={fetchLesson}
            className="mt-6 inline-flex min-h-[48px] min-w-[44px] items-center justify-center gap-2 rounded-xl bg-[#C8102E] px-6 py-3 text-base font-semibold text-white cursor-pointer"
          >
            <RefreshCw className="h-5 w-5" aria-hidden="true" />
            <span>Tải lại</span>
          </button>
        </div>
      </div>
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

  if (!lesson) return null;

  return (
    <Player
      lesson={lesson}
      cards={cards}
      initialIndex={initialIndex}
      initialAnswers={initialAnswers}
      initialMcqOrders={mcqOrders}
      initialVideoProgress={initialVideoProgress}
    />
  );
}
