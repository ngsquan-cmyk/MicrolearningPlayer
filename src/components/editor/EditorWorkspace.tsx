import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Sortable from 'sortablejs';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Globe,
  GripVertical,
  Maximize2,
  Monitor,
  MoreVertical,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  CategorizeAnswerState,
  HotspotAnswerState,
  LessonCard,
  LessonContent,
  McqAnswerState,
  MediaAssetMeta,
  NumericAnswerState,
  OpenQuestionAnswerState,
  OrderingAnswerState,
  ScenarioAnswerState,
  VideoProgressState,
} from '../../types/lesson';
import {
  EditorProject,
  StoredAssetRecord,
  exportProjectZipFile,
  getProjectAssets,
  importProjectFile,
  saveProject,
} from '../../utils/editorStorage';
import { prepareLessonCards } from '../../utils/lessonLoader';
import { formatFileSize } from '../../utils/mediaProcessor';
import { formatOrderingPoints } from '../../utils/orderingUtils';
import { toSingleLineText } from '../../utils/keepTogether';
import {
  evaluateCategorizeAnswer,
  filterVisibleCategorizeCard,
} from '../../utils/categorizeUtils';
import { evaluateNumericAnswer } from '../../utils/numericUtils';
import {
  ExportValidationIssue,
  calculateTotalPackageBytes,
  exportLessonScormZip,
  validateLessonForExport,
} from '../../utils/scormExporter';
import {
  estimateOfflineHtmlBytes,
  exportLessonBothZip,
  exportLessonOfflineHtml,
} from '../../utils/htmlExporter';
import {
  buildExportFileNames,
  resolveExportVersionInfo,
} from '../../utils/exportPreparation';
import { resolveCardBodyFontSizePx } from '../../utils/fontSize';
import { stripRichTextMarkers } from '../../utils/richText';
import {
  findUnknownBloomIssues,
  normalizeLessonBloomLevels,
} from '../../utils/bloom';
import { normalizeLessonScenarioLevels } from '../../utils/scenarioUtils';
import {
  evaluateOrderingAnswer,
  shuffleNonIdentityOrder,
} from '../../utils/orderingUtils';
import { MediaResolverProvider } from '../../context/MediaContext';
import { VideoOrientationMeta } from '../../utils/mediaProcessor';
import { TitleCard } from '../cards/TitleCard';
import { TextImageCard } from '../cards/TextImageCard';
import { ListCard } from '../cards/ListCard';
import { FlipCard } from '../cards/FlipCard';
import { StepsCard } from '../cards/StepsCard';
import { VideoCard } from '../cards/VideoCard';
import { McqCard } from '../cards/McqCard';
import { McqMultiCard } from '../cards/McqMultiCard';
import { OpenQuestionCard } from '../cards/OpenQuestionCard';
import { OrderingCard } from '../cards/OrderingCard';
import { HotspotCard } from '../cards/HotspotCard';
import { CategorizeCard } from '../cards/CategorizeCard';
import { NumericCard } from '../cards/NumericCard';
import { ScenarioCard } from '../cards/ScenarioCard';
import { RoleplayCard } from '../cards/RoleplayCard';
import { SummaryCard } from '../cards/SummaryCard';
import { Player } from '../Player';
import { CardInspector } from './CardInspector';
import { LessonSettingsPanel } from './LessonSettingsPanel';
import { TemplatePickerModal } from './TemplatePickerModal';
import { VideoGuideModal } from './VideoGuideModal';
import { LessonQrModal } from './LessonQrModal';
import { APP_VERSION_LABEL } from '../../constants/appVersion';

interface EditorWorkspaceProps {
  project: EditorProject;
  initialWarnings?: string[];
  onBackHome: () => void;
  onProjectSaved: (updated: EditorProject) => void;
  onSwitchProject: (nextProject: EditorProject, warnings?: string[]) => void;
}

function getCardTypeLabel(card: LessonCard): string {
  switch (card.type) {
    case 'title':
      return 'Tiêu đề';
    case 'text_image':
      return 'Chữ + ảnh';
    case 'list':
      return 'Danh sách';
    case 'flip':
      return 'Lật thẻ';
    case 'steps':
      return 'Các bước';
    case 'video':
      return 'Video MP4';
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

function getCardPreviewTitle(card: LessonCard): string {
  switch (card.type) {
    case 'title':
    case 'text_image':
    case 'list':
    case 'flip':
    case 'steps':
    case 'video':
    case 'hotspot':
    case 'scenario':
    case 'roleplay':
      return (
        toSingleLineText(stripRichTextMarkers(card.title ?? '')) ||
        '(Chưa có tiêu đề)'
      );
    case 'mcq':
    case 'mcq_multi':
    case 'open_question':
    case 'ordering':
    case 'categorize':
    case 'numeric':
      return (
        toSingleLineText(stripRichTextMarkers(card.question ?? '')) ||
        '(Chưa có câu hỏi)'
      );
    case 'summary':
      return 'Tổng kết bài học';
  }
}

function getCardPreviewMetaLine(card: LessonCard): string {
  const parts: string[] = [getCardTypeLabel(card)];
  if (
    card.type === 'mcq' ||
    card.type === 'mcq_multi' ||
    card.type === 'ordering' ||
    card.type === 'hotspot' ||
    card.type === 'categorize' ||
    card.type === 'numeric' ||
    card.type === 'scenario' ||
    card.type === 'roleplay'
  ) {
    if (card.bloom?.trim()) {
      parts.push(card.bloom.trim());
    }
    parts.push(`${formatOrderingPoints(card.points ?? 1)} điểm`);
  } else if (card.type === 'open_question') {
    if (card.bloom?.trim()) {
      parts.push(card.bloom.trim());
    }
    parts.push('Không tính điểm');
  }
  return parts.join(' · ');
}

const MAX_HISTORY_STEPS = 50;
// Typical usable card viewport height inside Player on a 375px mobile screen (between header and footer)
const MOBILE_PREVIEW_VIEWPORT_HEIGHT = 560;

interface EditorHistoryEntry {
  lesson: LessonContent;
  selectedIndex: number;
}

export function EditorWorkspace({
  project,
  initialWarnings = [],
  onBackHome,
  onProjectSaved,
  onSwitchProject,
}: EditorWorkspaceProps) {
  const splitInitialWarnings = (warnings: string[]) => {
    const migration = warnings.find((w) =>
      w.includes("lựa chọn 'Chấp nhận được' đã chuyển thành Sai"),
    );
    const media = warnings.filter(
      (w) => !w.includes("lựa chọn 'Chấp nhận được' đã chuyển thành Sai"),
    );
    return { migration: migration ?? null, media };
  };

  const [lesson, setLesson] = useState<LessonContent>(() => {
    const bloomed = normalizeLessonBloomLevels(project.lesson).lesson;
    return normalizeLessonScenarioLevels(bloomed).lesson;
  });
  const [assetMetas, setAssetMetas] = useState<Record<string, MediaAssetMeta>>(
    project.assetMetas,
  );
  const [lastSavedFileAt, setLastSavedFileAt] = useState<number | undefined>(
    project.lastSavedFileAt,
  );
  const [lastExportHash, setLastExportHash] = useState<string | undefined>(
    project.lastExportHash,
  );
  const [assets, setAssets] = useState<Record<string, StoredAssetRecord>>({});
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [rightTab, setRightTab] = useState<'card' | 'settings'>('card');
  const [previewFrame, setPreviewFrame] = useState<
    'mobile' | 'mobile-landscape' | 'desktop'
  >('mobile');
  const [detectedVideoMetas, setDetectedVideoMetas] = useState<
    Record<string, VideoOrientationMeta>
  >({});
  const [isPreviewVideoOverlay, setIsPreviewVideoOverlay] = useState(false);
  const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);
  const [previewUnlockAll, setPreviewUnlockAll] = useState(false);
  const [fullscreenDevice, setFullscreenDevice] = useState<'desktop' | 'mobile'>('desktop');

  const [isTemplatePickerOpen, setIsTemplatePickerOpen] = useState(false);
  const [isVideoGuideOpen, setIsVideoGuideOpen] = useState(false);
  const [validationIssues, setValidationIssues] = useState<
    ExportValidationIssue[] | null
  >(null);
  const [importWarnings, setImportWarnings] = useState<string[]>(
    () => splitInitialWarnings(initialWarnings).media,
  );
  const [scenarioMigrationNotice, setScenarioMigrationNotice] = useState<
    string | null
  >(() => {
    const fromImport = splitInitialWarnings(initialWarnings).migration;
    if (fromImport) return fromImport;
    const count = normalizeLessonScenarioLevels(project.lesson)
      .acceptableConvertedCount;
    return count > 0
      ? `Có ${count} lựa chọn 'Chấp nhận được' đã chuyển thành Sai, vui lòng kiểm tra lại.`
      : null;
  });
  const [pendingExportType, setPendingExportType] = useState<
    'scorm' | 'html' | 'both'
  >('scorm');
  const [isHtmlExportModalOpen, setIsHtmlExportModalOpen] = useState(false);
  const [htmlExportResult, setHtmlExportResult] = useState<{
    fileName: string;
    totalBytes: number;
    versionNote: string;
  } | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isExportingScorm, setIsExportingScorm] = useState(false);
  const [isExportingHtml, setIsExportingHtml] = useState(false);
  const [isExportingBoth, setIsExportingBoth] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
    showQrAction?: boolean;
  } | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');

  // Local interactive preview state for the selected card inside the phone frame
  const [previewAnswer, setPreviewAnswer] = useState<McqAnswerState | undefined>(
    undefined,
  );
  const [previewVideoProgress, setPreviewVideoProgress] = useState<
    VideoProgressState | undefined
  >(undefined);
  const [previewOpenAnswer, setPreviewOpenAnswer] = useState<
    OpenQuestionAnswerState | undefined
  >(undefined);
  const [previewScenarioAnswer, setPreviewScenarioAnswer] = useState<
    ScenarioAnswerState | undefined
  >(undefined);
  const [previewOrderingAnswer, setPreviewOrderingAnswer] = useState<
    OrderingAnswerState | undefined
  >(undefined);
  const [previewHotspotAnswer, setPreviewHotspotAnswer] = useState<
    HotspotAnswerState | undefined
  >(undefined);
  const [previewCategorizeAnswer, setPreviewCategorizeAnswer] = useState<
    CategorizeAnswerState | undefined
  >(undefined);
  const [previewNumericAnswer, setPreviewNumericAnswer] = useState<
    NumericAnswerState | undefined
  >(undefined);
  const [previewOrderingSeed, setPreviewOrderingSeed] = useState(0);
  const [previewShowSummaryReview, setPreviewShowSummaryReview] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const previewCardRef = useRef<HTMLDivElement | null>(null);
  const [isMobileCardTooLong, setIsMobileCardTooLong] = useState(false);
  const [flashingCardIndex, setFlashingCardIndex] = useState<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const [openCardMenuIndex, setOpenCardMenuIndex] = useState<number | null>(null);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [moveTargetModal, setMoveTargetModal] = useState<{
    fromIndex: number;
    afterCardNumber: number;
  } | null>(null);
  const objectUrlsRef = useRef<Record<string, string>>({});
  const importJsonInputRef = useRef<HTMLInputElement | null>(null);
  const isDirtyRef = useRef(false);

  const lessonRef = useRef<LessonContent>(project.lesson);
  lessonRef.current = lesson;
  const selectedIndexRef = useRef<number>(selectedIndex);
  selectedIndexRef.current = selectedIndex;

  const historyPastRef = useRef<EditorHistoryEntry[]>([]);
  const historyFutureRef = useRef<EditorHistoryEntry[]>([]);
  const lastCoalesceRef = useRef<{ key: string | null; timestamp: number }>({
    key: null,
    timestamp: 0,
  });
  const [historyCounts, setHistoryCounts] = useState({ past: 0, future: 0 });

  // Sync state when switching project (auto-migrate legacy Bloom and legacy scenario/roleplay levels)
  useEffect(() => {
    const bloomNorm = normalizeLessonBloomLevels(project.lesson);
    const scenarioNorm = normalizeLessonScenarioLevels(bloomNorm.lesson);
    const finalLesson = scenarioNorm.lesson;
    const { migration: importMigration, media: mediaWarnings } =
      splitInitialWarnings(initialWarnings);

    setLesson(finalLesson);
    lessonRef.current = finalLesson;
    setAssetMetas(project.assetMetas);
    setLastSavedFileAt(project.lastSavedFileAt);
    setLastExportHash(project.lastExportHash);
    setSelectedIndex(0);
    selectedIndexRef.current = 0;
    setSaveStatus('saved');
    setImportWarnings(mediaWarnings);
    if (scenarioNorm.acceptableConvertedCount > 0) {
      setScenarioMigrationNotice(
        `Có ${scenarioNorm.acceptableConvertedCount} lựa chọn 'Chấp nhận được' đã chuyển thành Sai, vui lòng kiểm tra lại.`,
      );
    } else if (importMigration) {
      setScenarioMigrationNotice(importMigration);
    } else {
      setScenarioMigrationNotice(null);
    }
    isDirtyRef.current = false;
    historyPastRef.current = [];
    historyFutureRef.current = [];
    lastCoalesceRef.current = { key: null, timestamp: 0 };
    setHistoryCounts({ past: 0, future: 0 });

    if (bloomNorm.changed || scenarioNorm.changed) {
      const updatedProject: EditorProject = {
        ...project,
        lesson: finalLesson,
        updatedAt: Date.now(),
      };
      saveProject(updatedProject)
        .then(() => onProjectSaved(updatedProject))
        .catch(() => {
          // Non-fatal; normalized state stays in memory until next save
        });
    }
  }, [initialWarnings, project.projectId]);

  const unknownBloomIssues = useMemo(
    () => findUnknownBloomIssues(lesson.cards),
    [lesson.cards],
  );

  // Load IndexedDB assets and create Object URLs cleanly
  useEffect(() => {
    let active = true;

    const revokeAll = () => {
      for (const url of Object.values(objectUrlsRef.current)) {
        if (url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      }
      objectUrlsRef.current = {};
    };

    getProjectAssets(project.projectId)
      .then((loaded) => {
        if (!active) return;
        revokeAll();
        const urls: Record<string, string> = {};
        const nextMetas: Record<string, MediaAssetMeta> = {
          ...project.assetMetas,
        };

        for (const [relPath, rec] of Object.entries(loaded)) {
          if (rec.blob) {
            const objUrl = URL.createObjectURL(rec.blob);
            objectUrlsRef.current[relPath] = objUrl;
            urls[relPath] = objUrl;
          } else if (rec.dataUrl) {
            urls[relPath] = rec.dataUrl;
          }
          if (!nextMetas[relPath]) {
            nextMetas[relPath] = {
              relPath,
              name: rec.name,
              mimeType: rec.mimeType,
              sizeBytes: rec.sizeBytes,
              durationSeconds: rec.durationSeconds,
              width: rec.width,
              height: rec.height,
            };
          }
        }

        setAssets(loaded);
        setAssetUrls(urls);
        setAssetMetas(nextMetas);
      })
      .catch(() => {
        // Safe fallback if no stored assets
      });

    return () => {
      active = false;
      revokeAll();
    };
  }, [project.projectId]);

  // Reset interactive preview state when changing card or card type
  const selectedCard = lesson.cards[selectedIndex];
  useEffect(() => {
    setPreviewAnswer(undefined);
    setPreviewOpenAnswer(undefined);
    setPreviewScenarioAnswer(undefined);
    setPreviewOrderingAnswer(undefined);
    setPreviewHotspotAnswer(undefined);
    setPreviewCategorizeAnswer(undefined);
    setPreviewNumericAnswer(undefined);
    setPreviewVideoProgress(undefined);
    setPreviewShowSummaryReview(false);
  }, [selectedIndex, selectedCard?.type]);

  const previewCategorizeCard = useMemo(() => {
    if (selectedCard?.type !== 'categorize') return undefined;
    return filterVisibleCategorizeCard(selectedCard);
  }, [selectedCard]);

  const previewCategorizeStructureKey =
    previewCategorizeCard
      ? `${previewCategorizeCard.groups.length}:${previewCategorizeCard.items.map((i) => `${i.id}@${i.groupIndex}`).join(',')}`
      : '';

  useEffect(() => {
    setPreviewCategorizeAnswer(undefined);
  }, [previewCategorizeStructureKey]);

  const previewOrderingItemCount =
    selectedCard?.type === 'ordering' ? selectedCard.items.length : 0;
  const previewOrderingInitialOrder = useMemo(() => {
    if (selectedCard?.type !== 'ordering') return undefined;
    return shuffleNonIdentityOrder(previewOrderingItemCount);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndex, selectedCard?.type, previewOrderingItemCount, previewOrderingSeed]);

  // Measure rendered card height in 375px mobile preview for long-card warning
  useEffect(() => {
    if (previewFrame !== 'mobile' || isPreviewVideoOverlay) {
      setIsMobileCardTooLong(false);
      return;
    }
    const el = previewCardRef.current;
    if (!el) return;

    const measure = () => {
      setIsMobileCardTooLong(el.scrollHeight > MOBILE_PREVIEW_VIEWPORT_HEIGHT);
    };
    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
    return undefined;
  }, [
    previewFrame,
    isPreviewVideoOverlay,
    selectedIndex,
    selectedCard,
    lesson.settings?.defaultFontSize,
    previewAnswer,
  ]);

  // Auto-dismiss status banner
  useEffect(() => {
    if (!statusBanner) return;
    const delayMs = statusBanner.showQrAction ? 15000 : 4000;
    const t = window.setTimeout(() => setStatusBanner(null), delayMs);
    return () => window.clearTimeout(t);
  }, [statusBanner]);

  // Auto-save to IndexedDB on every edit (E-07)
  useEffect(() => {
    if (!isDirtyRef.current) return;
    setSaveStatus('saving');
    const timer = window.setTimeout(() => {
      const updatedProject: EditorProject = {
        projectId: project.projectId,
        lesson,
        assetMetas,
        updatedAt: Date.now(),
        lastSavedFileAt,
        lastExportHash,
      };
      saveProject(updatedProject)
        .then(() => {
          setSaveStatus('saved');
          onProjectSaved(updatedProject);
        })
        .catch(() => {
          setSaveStatus('saved');
        });
    }, 300);

    return () => window.clearTimeout(timer);
  }, [
    assetMetas,
    lastExportHash,
    lastSavedFileAt,
    lesson,
    onProjectSaved,
    project.projectId,
  ]);

  const updateLesson = useCallback(
    (
      updater: (prev: LessonContent) => LessonContent,
      options?: { nextSelectedIndex?: number; coalesceKey?: string },
    ) => {
      const prevLesson = lessonRef.current;
      const prevSelectedIndex = selectedIndexRef.current;
      const nextLesson = updater(prevLesson);
      if (nextLesson === prevLesson) return;

      const now = Date.now();
      const coalesceKey = options?.coalesceKey ?? null;
      const shouldCoalesce =
        Boolean(coalesceKey) &&
        lastCoalesceRef.current.key === coalesceKey &&
        now - lastCoalesceRef.current.timestamp <= 600 &&
        historyPastRef.current.length > 0;

      if (!shouldCoalesce) {
        const nextPast = [
          ...historyPastRef.current,
          { lesson: prevLesson, selectedIndex: prevSelectedIndex },
        ];
        historyPastRef.current =
          nextPast.length > MAX_HISTORY_STEPS
            ? nextPast.slice(nextPast.length - MAX_HISTORY_STEPS)
            : nextPast;
      }

      historyFutureRef.current = [];
      lastCoalesceRef.current = { key: coalesceKey, timestamp: now };
      setHistoryCounts({
        past: historyPastRef.current.length,
        future: 0,
      });

      isDirtyRef.current = true;
      lessonRef.current = nextLesson;
      setLesson(nextLesson);

      if (options?.nextSelectedIndex !== undefined) {
        const clamped = Math.max(
          0,
          Math.min(
            Math.max(0, nextLesson.cards.length - 1),
            options.nextSelectedIndex,
          ),
        );
        selectedIndexRef.current = clamped;
        setSelectedIndex(clamped);
      }
    },
    [],
  );

  const handleUndo = useCallback(() => {
    if (historyPastRef.current.length === 0) return;
    const previous = historyPastRef.current[historyPastRef.current.length - 1];
    historyPastRef.current = historyPastRef.current.slice(0, -1);

    const currentEntry: EditorHistoryEntry = {
      lesson: lessonRef.current,
      selectedIndex: selectedIndexRef.current,
    };
    const nextFuture = [currentEntry, ...historyFutureRef.current];
    historyFutureRef.current =
      nextFuture.length > MAX_HISTORY_STEPS
        ? nextFuture.slice(0, MAX_HISTORY_STEPS)
        : nextFuture;

    lastCoalesceRef.current = { key: null, timestamp: 0 };
    setHistoryCounts({
      past: historyPastRef.current.length,
      future: historyFutureRef.current.length,
    });

    isDirtyRef.current = true;
    lessonRef.current = previous.lesson;
    setLesson(previous.lesson);
    const clampedIndex = Math.max(
      0,
      Math.min(
        Math.max(0, previous.lesson.cards.length - 1),
        previous.selectedIndex,
      ),
    );
    selectedIndexRef.current = clampedIndex;
    setSelectedIndex(clampedIndex);
  }, []);

  const handleRedo = useCallback(() => {
    if (historyFutureRef.current.length === 0) return;
    const next = historyFutureRef.current[0];
    historyFutureRef.current = historyFutureRef.current.slice(1);

    const currentEntry: EditorHistoryEntry = {
      lesson: lessonRef.current,
      selectedIndex: selectedIndexRef.current,
    };
    const nextPast = [...historyPastRef.current, currentEntry];
    historyPastRef.current =
      nextPast.length > MAX_HISTORY_STEPS
        ? nextPast.slice(nextPast.length - MAX_HISTORY_STEPS)
        : nextPast;

    lastCoalesceRef.current = { key: null, timestamp: 0 };
    setHistoryCounts({
      past: historyPastRef.current.length,
      future: historyFutureRef.current.length,
    });

    isDirtyRef.current = true;
    lessonRef.current = next.lesson;
    setLesson(next.lesson);
    const clampedIndex = Math.max(
      0,
      Math.min(Math.max(0, next.lesson.cards.length - 1), next.selectedIndex),
    );
    selectedIndexRef.current = clampedIndex;
    setSelectedIndex(clampedIndex);
  }, []);

  // Clear flash timer on unmount
  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  // Close open card ⋮ menu when clicking outside
  useEffect(() => {
    if (openCardMenuIndex === null) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-card-menu-root]')) return;
      setOpenCardMenuIndex(null);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [openCardMenuIndex]);

  // Close top-bar "Xuất ▾" menu when clicking outside
  useEffect(() => {
    if (!isExportMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-export-menu-root]')) return;
      setIsExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isExportMenuOpen]);

  const triggerMovedCardFeedback = useCallback((targetIndex: number) => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setFlashingCardIndex(null);
    window.requestAnimationFrame(() => {
      setFlashingCardIndex(targetIndex);
      const cardEl = listRef.current?.querySelector<HTMLElement>(
        `[data-card-index="${targetIndex}"]`,
      );
      cardEl?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    flashTimerRef.current = window.setTimeout(() => {
      setFlashingCardIndex(null);
      flashTimerRef.current = null;
    }, 1050);
  }, []);

  // Card reordering (drag-and-drop, ↑/↓ buttons, ⋮ menu, Alt+↑/↓)
  const handleReorderCards = useCallback(
    (oldIndex: number, newIndex: number) => {
      const total = lessonRef.current.cards.length;
      if (oldIndex < 0 || oldIndex >= total) return;
      const clampedNew = Math.max(0, Math.min(total - 1, newIndex));
      if (oldIndex === clampedNew) return;

      setOpenCardMenuIndex(null);
      updateLesson(
        (prev) => {
          const nextCards = [...prev.cards];
          const [moved] = nextCards.splice(oldIndex, 1);
          if (!moved) return prev;
          nextCards.splice(clampedNew, 0, moved);
          return { ...prev, cards: nextCards };
        },
        { nextSelectedIndex: clampedNew },
      );
      triggerMovedCardFeedback(clampedNew);
    },
    [triggerMovedCardFeedback, updateLesson],
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isQrModalOpen) {
          setIsQrModalOpen(false);
          return;
        }
        if (isExportMenuOpen) {
          setIsExportMenuOpen(false);
          return;
        }
        if (openCardMenuIndex !== null) {
          setOpenCardMenuIndex(null);
          return;
        }
        if (moveTargetModal !== null) {
          setMoveTargetModal(null);
          return;
        }
      }

      if (
        isFullscreenPreview ||
        isTemplatePickerOpen ||
        isVideoGuideOpen ||
        isQrModalOpen ||
        validationIssues !== null ||
        isHtmlExportModalOpen ||
        moveTargetModal !== null ||
        importWarnings.length > 0
      ) {
        return;
      }

      // Alt+↑ / Alt+↓ moves the currently selected card when focus is not inside a text input
      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown')
      ) {
        const active = document.activeElement as HTMLElement | null;
        const tag = active?.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          active?.isContentEditable
        ) {
          return;
        }
        const cur = selectedIndexRef.current;
        const delta = e.key === 'ArrowUp' ? -1 : 1;
        const target = cur + delta;
        if (target >= 0 && target < lessonRef.current.cards.length) {
          e.preventDefault();
          handleReorderCards(cur, target);
        }
        return;
      }

      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleRedo,
    handleReorderCards,
    handleUndo,
    importWarnings.length,
    isExportMenuOpen,
    isFullscreenPreview,
    isHtmlExportModalOpen,
    isTemplatePickerOpen,
    isVideoGuideOpen,
    moveTargetModal,
    openCardMenuIndex,
    validationIssues,
  ]);

  const reorderRef = useRef(handleReorderCards);
  reorderRef.current = handleReorderCards;

  const cardOrderHints = useMemo(() => {
    const hints: string[] = [];
    const total = lesson.cards.length;
    if (total <= 1) return hints;
    const titleIdx = lesson.cards.findIndex((c) => c.type === 'title' && !c.hidden);
    if (titleIdx > 0) {
      hints.push('Thẻ Tiêu đề nên đặt ở đầu bài.');
    }
    const summaryIdx = lesson.cards.findIndex((c) => c.type === 'summary' && !c.hidden);
    if (summaryIdx !== -1 && summaryIdx < total - 1) {
      // Only warn if there is at least one visible card after the summary card
      const hasVisibleAfter = lesson.cards.slice(summaryIdx + 1).some((c) => !c.hidden);
      if (hasVisibleAfter) {
        hints.push('Thẻ Tổng kết nên đặt ở cuối bài.');
      }
    }
    return hints;
  }, [lesson.cards]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;

    const sortable = Sortable.create(el, {
      animation: 150,
      handle: '.drag-handle',
      ghostClass: 'sortable-drop-ghost',
      chosenClass: 'sortable-chosen-card',
      scroll: true,
      forceAutoScrollFallback: true,
      scrollSensitivity: 60,
      scrollSpeed: 14,
      bubbleScroll: true,
      onStart() {
        setOpenCardMenuIndex(null);
      },
      onEnd(evt) {
        const { oldIndex, newIndex, from, item } = evt;
        if (
          oldIndex === undefined ||
          newIndex === undefined ||
          oldIndex === newIndex
        ) {
          return;
        }
        // Revert Sortable's DOM mutation so React reconciles cleanly
        from.removeChild(item);
        if (oldIndex < from.children.length) {
          from.insertBefore(item, from.children[oldIndex]);
        } else {
          from.appendChild(item);
        }
        reorderRef.current(oldIndex, newIndex);
      },
    });

    return () => {
      sortable.destroy();
    };
  }, [isSidebarCollapsed]);

  const handleAddTemplate = (newCard: LessonCard) => {
    const insertAt = Math.min(lessonRef.current.cards.length, selectedIndexRef.current + 1);
    updateLesson(
      (prev) => {
        const idx = Math.min(prev.cards.length, selectedIndexRef.current + 1);
        const nextCards = [...prev.cards];
        nextCards.splice(idx, 0, newCard);
        return { ...prev, cards: nextCards };
      },
      { nextSelectedIndex: insertAt },
    );
    setRightTab('card');
  };

  const handleDuplicateCard = (idx: number) => {
    const source = lesson.cards[idx];
    if (!source) return;
    const cloned = JSON.parse(JSON.stringify(source)) as LessonCard;
    updateLesson(
      (prev) => {
        const nextCards = [...prev.cards];
        nextCards.splice(idx + 1, 0, cloned);
        return { ...prev, cards: nextCards };
      },
      { nextSelectedIndex: idx + 1 },
    );
  };

  const handleToggleHideCard = (idx: number) => {
    updateLesson((prev) => {
      const nextCards = prev.cards.map((c, i) =>
        i === idx ? { ...c, hidden: !c.hidden } : c,
      );
      return { ...prev, cards: nextCards };
    });
  };

  const handleDeleteCard = (idx: number) => {
    if (lesson.cards.length <= 1) {
      setStatusBanner({
        type: 'error',
        text: 'Bài học cần có ít nhất 1 thẻ.',
      });
      return;
    }
    const cur = selectedIndexRef.current;
    let nextSelected = cur;
    if (cur > idx) nextSelected = cur - 1;
    else if (cur === idx) {
      nextSelected = Math.max(0, Math.min(idx, lesson.cards.length - 2));
    }

    updateLesson(
      (prev) => ({
        ...prev,
        cards: prev.cards.filter((_, i) => i !== idx),
      }),
      { nextSelectedIndex: nextSelected },
    );
  };

  const handleAssetStored = useCallback(
    (record: StoredAssetRecord, meta: MediaAssetMeta) => {
      isDirtyRef.current = true;
      setAssets((prev) => ({ ...prev, [record.relPath]: record }));
      setAssetMetas((prev) => ({ ...prev, [record.relPath]: meta }));
      setAssetUrls((prev) => {
        const oldUrl = objectUrlsRef.current[record.relPath];
        if (oldUrl && oldUrl.startsWith('blob:')) {
          URL.revokeObjectURL(oldUrl);
        }
        const newUrl = record.blob
          ? URL.createObjectURL(record.blob)
          : record.dataUrl || '';
        objectUrlsRef.current[record.relPath] = newUrl;
        return { ...prev, [record.relPath]: newUrl };
      });
    },
    [],
  );

  const handlePreviewAssetUrl = useCallback(
    (relPath: string, previewUrl: string) => {
      setAssetUrls((prev) => ({ ...prev, [relPath]: previewUrl }));
    },
    [],
  );

  const handleSaveProjectZip = async () => {
    const zipPayload: EditorProject = {
      projectId: project.projectId,
      lesson,
      assetMetas,
      updatedAt: Date.now(),
      lastSavedFileAt,
      lastExportHash,
    };
    const zipName = await exportProjectZipFile(zipPayload, assets);
    const savedAt = Date.now();
    const currentProject: EditorProject = {
      ...zipPayload,
      updatedAt: savedAt,
      lastSavedFileAt: savedAt,
    };
    await saveProject(currentProject);
    setLastSavedFileAt(savedAt);
    onProjectSaved(currentProject);
    setStatusBanner({
      type: 'success',
      text: `Đã lưu gói dự án ${zipName} (gồm project.json và media/).`,
    });
  };

  const handleImportProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { project: imported, warnings } = await importProjectFile(file);
      onSwitchProject(imported, warnings);
      setStatusBanner({
        type: 'success',
        text: `Đã mở dự án "${imported.lesson.title}".`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể mở tệp dự án (.zip / .json).',
      });
    }
  };

  const persistExportedVersion = useCallback(
    async (versionedLesson: LessonContent, exportHash: string) => {
      lessonRef.current = versionedLesson;
      setLesson(versionedLesson);
      setLastExportHash(exportHash);
      const updatedProject: EditorProject = {
        projectId: project.projectId,
        lesson: versionedLesson,
        assetMetas,
        updatedAt: Date.now(),
        lastSavedFileAt,
        lastExportHash: exportHash,
      };
      await saveProject(updatedProject);
      onProjectSaved(updatedProject);
      setSaveStatus('saved');
      isDirtyRef.current = false;
    },
    [assetMetas, lastSavedFileAt, onProjectSaved, project.projectId],
  );

  const performScormExport = async () => {
    setIsExportingScorm(true);
    try {
      const {
        fileName,
        version,
        exportHash,
        versionUnchanged,
        versionedLesson,
      } = await exportLessonScormZip(lesson, assetMetas, assets, lastExportHash);
      await persistExportedVersion(versionedLesson, exportHash);
      const versionNote = versionUnchanged
        ? `Phiên bản v${version} (nội dung không đổi so với lần xuất trước)`
        : `Phiên bản mới v${version}`;
      setStatusBanner({
        type: 'success',
        text: `Đã xuất gói SCORM 1.2: ${fileName} — ${versionNote}.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể tạo gói SCORM 1.2.',
      });
    } finally {
      setIsExportingScorm(false);
    }
  };

  const performHtmlExport = async () => {
    setIsExportingHtml(true);
    try {
      const {
        fileName,
        totalBytes: finalBytes,
        version,
        exportHash,
        versionUnchanged,
        versionedLesson,
      } = await exportLessonOfflineHtml(
        lesson,
        assetMetas,
        assets,
        lastExportHash,
      );
      await persistExportedVersion(versionedLesson, exportHash);
      const versionNote = versionUnchanged
        ? `Phiên bản v${version} (nội dung không đổi so với lần xuất trước)`
        : `Phiên bản mới v${version}`;
      setHtmlExportResult({
        fileName,
        totalBytes: finalBytes,
        versionNote,
      });
      setStatusBanner({
        type: 'success',
        text: `Đã xuất tệp HTML ngoại tuyến: ${fileName} (${formatFileSize(finalBytes)}) — ${versionNote}.`,
        showQrAction: true,
      });
    } catch (err) {
      setHtmlExportResult(null);
      setIsHtmlExportModalOpen(false);
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể xuất tệp HTML ngoại tuyến.',
      });
    } finally {
      setIsExportingHtml(false);
    }
  };

  const performBothExport = async () => {
    setIsExportingBoth(true);
    try {
      const {
        fileName,
        scormFileName,
        htmlFileName,
        totalBytes: finalBytes,
        version,
        exportHash,
        versionUnchanged,
        versionedLesson,
      } = await exportLessonBothZip(lesson, assetMetas, assets, lastExportHash);
      await persistExportedVersion(versionedLesson, exportHash);
      const versionNote = versionUnchanged
        ? `Phiên bản v${version} (nội dung không đổi so với lần xuất trước)`
        : `Phiên bản mới v${version}`;
      setStatusBanner({
        type: 'success',
        text: `Đã xuất cả hai: ${fileName} (${formatFileSize(finalBytes)}) gồm ${scormFileName} và ${htmlFileName} — ${versionNote}.`,
        showQrAction: true,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể xuất gói SCORM + HTML.',
      });
    } finally {
      setIsExportingBoth(false);
    }
  };

  const handleExportScorm = async () => {
    const issues = validateLessonForExport(lesson, assetMetas, assets);
    if (issues.length > 0) {
      setPendingExportType('scorm');
      setValidationIssues(issues);
      return;
    }

    await performScormExport();
  };

  const handleExportHtml = () => {
    const issues = validateLessonForExport(lesson, assetMetas, assets);
    if (issues.length > 0) {
      setPendingExportType('html');
      setValidationIssues(issues);
      return;
    }

    setHtmlExportResult(null);
    setIsHtmlExportModalOpen(true);
  };

  const handleExportBoth = async () => {
    const issues = validateLessonForExport(lesson, assetMetas, assets);
    if (issues.length > 0) {
      setPendingExportType('both');
      setValidationIssues(issues);
      return;
    }

    await performBothExport();
  };

  const isAnyExporting = isExportingScorm || isExportingHtml || isExportingBoth;
  const exportVersionInfo = useMemo(
    () => resolveExportVersionInfo(lesson, assetMetas, assets, lastExportHash),
    [assetMetas, assets, lastExportHash, lesson],
  );
  const upcomingExportNames = useMemo(
    () => buildExportFileNames(lesson.id, exportVersionInfo.version),
    [exportVersionInfo.version, lesson.id],
  );

  const estimatedHtmlBytes = useMemo(
    () => estimateOfflineHtmlBytes(lesson, assetMetas, assets),
    [assetMetas, assets, lesson],
  );
  const isHtmlOver20MB = estimatedHtmlBytes > 20 * 1024 * 1024;

  const totalBytes = useMemo(
    () => calculateTotalPackageBytes(lesson.cards, assetMetas),
    [assetMetas, lesson.cards],
  );
  const maxMB = lesson.settings?.maxPackageMB ?? 50;
  const overLimit = totalBytes > maxMB * 1024 * 1024;

  const fullscreenPrepared = useMemo(() => {
    if (!isFullscreenPreview) return null;
    const prepared = prepareLessonCards(lesson);
    if (prepared.cards.length === 0) return null;
    return prepared;
  }, [isFullscreenPreview, lesson]);

  if (isFullscreenPreview && fullscreenPrepared) {
    return (
      <div className="flex h-[100dvh] flex-col overflow-hidden bg-slate-900">
        {/* Editor-only preview toolbar (never included in exported SCORM / HTML player.html) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-700 bg-slate-900 px-4 py-2 text-white">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsFullscreenPreview(false)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Quay lại trình soạn</span>
            </button>
            <span className="hidden md:inline text-sm text-slate-300">
              Chế độ xem trước (Editor)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-medium text-slate-100 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={previewUnlockAll}
                onChange={(e) => setPreviewUnlockAll(e.target.checked)}
                className="h-4 w-4 accent-[#C8102E] cursor-pointer"
              />
              <span>Mở khóa tất cả thẻ</span>
            </label>

            <div
              className="inline-flex items-center rounded-xl border border-slate-700 bg-slate-800 p-0.5"
              role="group"
              aria-label="Chuyển nhanh thiết bị xem trước"
            >
              <button
                type="button"
                onClick={() => setFullscreenDevice('mobile')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-sm font-semibold transition-colors cursor-pointer ${
                  fullscreenDevice === 'mobile'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Smartphone className="h-4 w-4" aria-hidden="true" />
                <span>Điện thoại</span>
              </button>
              <button
                type="button"
                onClick={() => setFullscreenDevice('desktop')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-sm font-semibold transition-colors cursor-pointer ${
                  fullscreenDevice === 'desktop'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Monitor className="h-4 w-4" aria-hidden="true" />
                <span>Máy tính</span>
              </button>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          {fullscreenDevice === 'mobile' ? (
            <div className="flex h-full items-center justify-center bg-slate-800 p-4">
              <div className="h-full max-h-[820px] w-[390px] max-w-full overflow-hidden rounded-[2rem] border-[6px] border-slate-950 bg-[#F5F6F8] shadow-2xl">
                <Player
                  lesson={lesson}
                  cards={fullscreenPrepared.cards}
                  initialMcqOrders={fullscreenPrepared.mcqOrders}
                  initialScenarioOrders={fullscreenPrepared.scenarioOrders}
                  initialOrderingOrders={fullscreenPrepared.orderingOrders}
                  assetUrls={assetUrls}
                  unlockAllCards={previewUnlockAll}
                  compactMobileFrame
                  fillContainer
                />
              </div>
            </div>
          ) : (
            <Player
              lesson={lesson}
              cards={fullscreenPrepared.cards}
              initialMcqOrders={fullscreenPrepared.mcqOrders}
              initialScenarioOrders={fullscreenPrepared.scenarioOrders}
              initialOrderingOrders={fullscreenPrepared.orderingOrders}
              assetUrls={assetUrls}
              unlockAllCards={previewUnlockAll}
              fillContainer
            />
          )}
        </div>
      </div>
    );
  }

  const themeStyle = {
    '--color-primary': lesson.theme?.primary || '#C8102E',
    '--color-accent': lesson.theme?.accent || '#0068B8',
  } as React.CSSProperties;

  return (
    <div
      style={themeStyle}
      className="flex h-[100dvh] flex-col overflow-hidden bg-[#F5F6F8] text-slate-900"
    >
      {/* Top Toolbar */}
      <header className="relative z-20 shrink-0 border-b border-slate-200 bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              <span className="hidden sm:inline">Danh sách bài</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-lg font-bold text-slate-900">
                  {toSingleLineText(lesson.title) || 'Bài học chưa đặt tên'}
                </h1>
              </div>
              <p className="text-base text-slate-500 flex flex-wrap items-center gap-2">
                <span>{lesson.id || 'Chưa có mã'}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-[#53833A] font-medium">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {saveStatus === 'saving' ? 'Đang lưu...' : 'Đã lưu tự động'}
                </span>
                <span>·</span>
                <span
                  className={`tabular-nums font-medium ${
                    overLimit ? 'text-[#C8102E]' : 'text-slate-600'
                  }`}
                >
                  Gói: {formatFileSize(totalBytes)} / {maxMB} MB
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importJsonInputRef}
              type="file"
              accept=".zip,.json,application/zip,application/json"
              className="hidden"
              onChange={handleImportProject}
            />

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyCounts.past === 0}
                aria-label="Hoàn tác (Ctrl+Z)"
                title="Hoàn tác (Ctrl+Z)"
                className={`flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white text-lg font-semibold leading-none text-slate-800 ${
                  historyCounts.past === 0
                    ? 'opacity-40 cursor-not-allowed'
                    : 'hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <span aria-hidden="true">↶</span>
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={historyCounts.future === 0}
                aria-label="Làm lại (Ctrl+Y)"
                title="Làm lại (Ctrl+Y)"
                className={`flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white text-lg font-semibold leading-none text-slate-800 ${
                  historyCounts.future === 0
                    ? 'opacity-40 cursor-not-allowed'
                    : 'hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <span aria-hidden="true">↷</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => importJsonInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <FolderOpen className="h-5 w-5" aria-hidden="true" />
              <span>Mở dự án</span>
            </button>

            <button
              type="button"
              onClick={handleSaveProjectZip}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Save className="h-5 w-5" aria-hidden="true" />
              <span>Lưu dự án (.zip)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (lesson.cards.every((c) => c.hidden)) {
                  setStatusBanner({
                    type: 'error',
                    text: 'Cần có ít nhất 1 thẻ đang hiển thị để xem trước.',
                  });
                  return;
                }
                setIsFullscreenPreview(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#0068B8] bg-white px-3.5 py-2 text-base font-semibold text-[#0068B8] hover:bg-blue-50 whitespace-nowrap cursor-pointer"
            >
              <Maximize2 className="h-5 w-5" aria-hidden="true" />
              <span>Xem trước toàn màn hình</span>
            </button>

            <div className="relative" data-export-menu-root>
              <button
                type="button"
                disabled={isAnyExporting}
                aria-haspopup="menu"
                aria-expanded={isExportMenuOpen}
                onClick={() => setIsExportMenuOpen((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#C8102E] px-4 py-2 text-base font-semibold text-white hover:opacity-95 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Download className="h-5 w-5" aria-hidden="true" />
                <span>
                  {isExportingScorm
                    ? 'Đang đóng gói...'
                    : isExportingHtml
                      ? 'Đang xuất HTML...'
                      : isExportingBoth
                        ? 'Đang xuất cả hai...'
                        : 'Xuất'}
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${
                    isExportMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {isExportMenuOpen && !isAnyExporting && (
                <div
                  role="menu"
                  aria-label="Tùy chọn xuất bài học"
                  className="absolute right-0 top-full z-40 mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      handleExportScorm();
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0 text-[#C8102E]" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block">Xuất SCORM 1.2</span>
                      <span className="block truncate text-xs font-normal text-slate-500">
                        {upcomingExportNames.scormZip}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      handleExportHtml();
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
                  >
                    <Globe className="h-4 w-4 shrink-0 text-[#0068B8]" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block">Xuất HTML</span>
                      <span className="block truncate text-xs font-normal text-slate-500">
                        {upcomingExportNames.offlineHtml}
                      </span>
                    </span>
                  </button>

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    role="menuitem"
                    title={`Tải 1 file .zip gồm ${upcomingExportNames.scormZip} và ${upcomingExportNames.offlineHtml}`}
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      handleExportBoth();
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
                  >
                    <PackageCheck className="h-4 w-4 shrink-0 text-slate-800" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block">Xuất cả hai</span>
                      <span className="block truncate text-xs font-normal text-slate-500">
                        Gồm SCORM 1.2 và HTML (.zip)
                      </span>
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {statusBanner && (
          <div
            role="status"
            className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-base font-medium ${
              statusBanner.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-[#53833A]'
                : 'border-red-200 bg-red-50 text-[#C8102E]'
            }`}
          >
            <span className="min-w-0 flex-1">{statusBanner.text}</span>
            <div className="flex shrink-0 items-center gap-1.5">
              {statusBanner.showQrAction && (
                <button
                  type="button"
                  onClick={() => setIsQrModalOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-emerald-100/60 cursor-pointer"
                >
                  <QrCode className="h-4 w-4 text-[#0068B8]" aria-hidden="true" />
                  <span>Tạo mã QR</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                aria-label="Đóng thông báo"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
        {scenarioMigrationNotice && (
          <div
            role="alert"
            className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-900"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle
                className="h-4 w-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <span>{scenarioMigrationNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setScenarioMigrationNotice(null)}
              aria-label="Đóng thông báo chuyển đổi"
              className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-amber-800 hover:bg-amber-100 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
        {unknownBloomIssues.length > 0 && (
          <div
            role="alert"
            className="mt-2.5 flex flex-col gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900"
          >
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle
                className="h-4 w-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <span>
                Phát hiện mức độ Bloom chưa chuẩn ({unknownBloomIssues.length} thẻ)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {unknownBloomIssues.map((issue) => (
                <button
                  key={issue.cardIndex}
                  type="button"
                  onClick={() => {
                    setSelectedIndex(issue.cardIndex);
                    setRightTab('card');
                  }}
                  className="text-left underline decoration-amber-600/60 underline-offset-2 hover:text-amber-950 cursor-pointer"
                >
                  {issue.message}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* 3-Column Editor Workspace (E-02) */}
      <div className="flex flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* Column 1 (Left): Card List with SortableJS + Collapse + Add Card */}
        <aside
          className={`flex shrink-0 flex-col border-b lg:border-b-0 lg:border-r border-slate-200 bg-white transition-all ${
            isSidebarCollapsed ? 'lg:w-20' : 'lg:w-80'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 p-3">
            {!isSidebarCollapsed && (
              <button
                type="button"
                onClick={() => setIsTemplatePickerOpen(true)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#C8102E] px-3.5 py-2 text-base font-semibold text-white hover:opacity-95 cursor-pointer"
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
                <span>Thêm thẻ</span>
              </button>
            )}

            {isSidebarCollapsed && (
              <button
                type="button"
                onClick={() => setIsTemplatePickerOpen(true)}
                aria-label="Thêm thẻ mới"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#C8102E] text-white cursor-pointer"
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsSidebarCollapsed((v) => !v)}
              aria-label={isSidebarCollapsed ? 'Mở rộng danh sách thẻ' : 'Thu nhỏ danh sách thẻ'}
              title={isSidebarCollapsed ? 'Mở rộng' : 'Thu nhỏ'}
              className="hidden lg:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>

          {!isSidebarCollapsed && cardOrderHints.length > 0 && (
            <div
              role="note"
              className="mx-3 mt-2.5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <div>
                <span className="font-semibold">Gợi ý: </span>
                {cardOrderHints.join(' ')}
              </div>
            </div>
          )}

          <div
            ref={listRef}
            className="flex flex-col gap-2 overflow-y-auto p-3 max-h-72 lg:max-h-none lg:flex-1"
          >
            {lesson.cards.map((card, idx) => {
              const isSelected = idx === selectedIndex;
              const isHidden = Boolean(card.hidden);
              const isFirst = idx === 0;
              const isLast = idx === lesson.cards.length - 1;
              const isFlashing = flashingCardIndex === idx;
              const isMenuOpen = openCardMenuIndex === idx;
              const openMenuUpward =
                lesson.cards.length >= 4 && idx >= lesson.cards.length - 2;

              if (isSidebarCollapsed) {
                return (
                  <button
                    key={idx}
                    data-card-index={idx}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    title={`${idx + 1}. ${getCardPreviewTitle(card)}`}
                    className={`flex min-h-[44px] w-full items-center justify-center rounded-xl border text-base font-bold tabular-nums cursor-pointer ${
                      isSelected
                        ? 'border-[#C8102E] bg-red-50 text-[#C8102E]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    } ${isHidden ? 'opacity-45' : ''} ${
                      isFlashing ? 'card-moved-flash' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              }

              return (
                <div
                  key={idx}
                  data-card-index={idx}
                  className={`rounded-xl border p-2.5 transition-colors ${
                    isSelected
                      ? 'border-[#C8102E] bg-red-50/50'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  } ${isHidden ? 'opacity-55' : ''} ${
                    isFlashing ? 'card-moved-flash' : ''
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      aria-label={`Kéo để đổi vị trí thẻ ${idx + 1}`}
                      className="drag-handle mt-0.5 flex min-h-[44px] min-w-[32px] shrink-0 cursor-grab items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing"
                    >
                      <GripVertical className="h-5 w-5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIndex(idx);
                        setRightTab('card');
                      }}
                      className="min-w-0 flex-1 text-left py-1 cursor-pointer"
                    >
                      <p className="text-base font-semibold text-slate-500">
                        {idx + 1}. {getCardTypeLabel(card)}
                        {isHidden ? ' · Đã ẩn' : ''}
                      </p>
                      <p className="truncate text-base font-bold text-slate-900">
                        {getCardPreviewTitle(card)}
                      </p>
                    </button>
                  </div>

                  {/* Per-card controls (icon-only, single line): ↑, ↓, Nhân bản, Ẩn/Hiện, Xóa, ⋮ */}
                  <div className="mt-1.5 flex flex-nowrap items-center justify-between gap-1 border-t border-slate-100 pt-1.5">
                    <div className="flex shrink-0 flex-nowrap items-center gap-0.5">
                      {!isFirst && (
                        <button
                          type="button"
                          onClick={() => handleReorderCards(idx, idx - 1)}
                          aria-label="Di chuyển lên"
                          title="Di chuyển lên (Alt+↑)"
                          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 hover:text-[#C8102E] cursor-pointer"
                        >
                          <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      {!isLast && (
                        <button
                          type="button"
                          onClick={() => handleReorderCards(idx, idx + 1)}
                          aria-label="Di chuyển xuống"
                          title="Di chuyển xuống (Alt+↓)"
                          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 hover:text-[#C8102E] cursor-pointer"
                        >
                          <ArrowDown className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-nowrap items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleDuplicateCard(idx)}
                        aria-label={`Nhân bản thẻ ${idx + 1}`}
                        title="Nhân bản thẻ"
                        className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleHideCard(idx)}
                        aria-label={isHidden ? `Hiện thẻ ${idx + 1}` : `Ẩn thẻ ${idx + 1}`}
                        title={isHidden ? 'Hiện thẻ' : 'Ẩn thẻ'}
                        className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        {isHidden ? (
                          <EyeOff className="h-4 w-4 text-slate-500" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteCard(idx)}
                        aria-label={`Xóa thẻ ${idx + 1}`}
                        title="Xóa thẻ"
                        className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-600 hover:bg-red-50 hover:text-[#C8102E] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>

                      {lesson.cards.length > 1 && (
                        <div className="relative" data-card-menu-root>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenCardMenuIndex((cur) => (cur === idx ? null : idx))
                            }
                            aria-label={`Tùy chọn di chuyển thẻ ${idx + 1}`}
                            aria-haspopup="menu"
                            aria-expanded={isMenuOpen}
                            title="Thêm thao tác di chuyển"
                            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                          >
                            <MoreVertical className="h-4 w-4" aria-hidden="true" />
                          </button>

                          {isMenuOpen && (
                            <div
                              role="menu"
                              className={`absolute right-0 z-30 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg ${
                                openMenuUpward ? 'bottom-full mb-1' : 'top-full mt-1'
                              }`}
                            >
                              <button
                                type="button"
                                role="menuitem"
                                disabled={isFirst}
                                onClick={() => handleReorderCards(idx, 0)}
                                className="flex min-h-[38px] w-full items-center px-3.5 py-2 text-left text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                              >
                                Lên đầu
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                disabled={isLast}
                                onClick={() =>
                                  handleReorderCards(idx, lesson.cards.length - 1)
                                }
                                className="flex min-h-[38px] w-full items-center px-3.5 py-2 text-left text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                              >
                                Xuống cuối
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenCardMenuIndex(null);
                                  setMoveTargetModal({
                                    fromIndex: idx,
                                    afterCardNumber: idx === 0 ? 1 : 0,
                                  });
                                }}
                                className="flex min-h-[38px] w-full items-center px-3.5 py-2 text-left text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                              >
                                Di chuyển tới sau thẻ số…
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Column 2 (Center): Live Mobile / Desktop Preview Frame */}
        <section className="flex flex-1 flex-col overflow-hidden bg-[#ECEFF4]">
          {/* Preview Controls Bar (E-08) */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white/80 px-4 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewFrame('mobile')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-base font-semibold cursor-pointer ${
                  previewFrame === 'mobile'
                    ? 'bg-[#0068B8] text-white'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                <Smartphone className="h-4 w-4" aria-hidden="true" />
                <span>Điện thoại (375px)</span>
              </button>

              <button
                type="button"
                onClick={() => setPreviewFrame('mobile-landscape')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-base font-semibold cursor-pointer ${
                  previewFrame === 'mobile-landscape'
                    ? 'bg-[#0068B8] text-white'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                <Smartphone className="h-4 w-4 rotate-90" aria-hidden="true" />
                <span>Điện thoại ngang (667×375)</span>
              </button>

              <button
                type="button"
                onClick={() => setPreviewFrame('desktop')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-base font-semibold cursor-pointer ${
                  previewFrame === 'desktop'
                    ? 'bg-[#0068B8] text-white'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                <Monitor className="h-4 w-4" aria-hidden="true" />
                <span>Máy tính</span>
              </button>
            </div>

            {(previewAnswer ||
              previewOpenAnswer ||
              previewScenarioAnswer ||
              previewOrderingAnswer ||
              previewHotspotAnswer ||
              previewCategorizeAnswer ||
              previewNumericAnswer) && (
              <button
                type="button"
                onClick={() => {
                  setPreviewAnswer(undefined);
                  setPreviewOpenAnswer(undefined);
                  setPreviewScenarioAnswer(undefined);
                  setPreviewOrderingAnswer(undefined);
                  setPreviewHotspotAnswer(undefined);
                  setPreviewCategorizeAnswer(undefined);
                  setPreviewNumericAnswer(undefined);
                  setPreviewOrderingSeed((s) => s + 1);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Thử trả lời lại</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="mx-auto flex min-h-full flex-col items-center justify-center">
              {selectedCard?.hidden && (
                <div className="mb-3 w-full max-w-[375px] rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-900">
                  Thẻ này đang bị ẩn — học viên sẽ không thấy khi học hoặc xuất SCORM.
                </div>
              )}

              {previewFrame === 'mobile' &&
                isMobileCardTooLong &&
                selectedCard?.type !== 'scenario' &&
                selectedCard?.type !== 'roleplay' &&
                selectedCard?.type !== 'ordering' &&
                selectedCard?.type !== 'hotspot' &&
                selectedCard?.type !== 'categorize' && (
                <div
                  role="status"
                  className="mb-3 flex w-full max-w-[375px] items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm font-medium text-amber-900"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                  <span>
                    Thẻ này dài hơn 1 màn hình điện thoại – nên tách thành 2 thẻ hoặc dùng gạch đầu dòng.
                  </span>
                </div>
              )}

              {selectedCard && (
                <div
                  className={`mb-2 flex w-full items-center justify-between gap-2 px-1 text-xs font-medium text-slate-500 ${
                    previewFrame === 'mobile'
                      ? 'max-w-[375px]'
                      : previewFrame === 'mobile-landscape'
                        ? 'max-w-[667px]'
                        : 'max-w-2xl'
                  }`}
                >
                  <span className="truncate">
                    {getCardPreviewMetaLine(selectedCard)}
                  </span>
                </div>
              )}

              {(() => {
                const isVideoFullInPreview =
                  selectedCard?.type === 'video' &&
                  (previewFrame === 'mobile-landscape' || isPreviewVideoOverlay);

                const frameClass =
                  previewFrame === 'mobile'
                    ? isVideoFullInPreview
                      ? 'relative h-[560px] w-full max-w-[375px] overflow-hidden rounded-[28px] border-[6px] border-slate-800 bg-black p-0 shadow-lg'
                      : 'relative w-full max-w-[375px] overflow-hidden rounded-[28px] border-[6px] border-slate-800 bg-[#F5F6F8] p-3 shadow-lg'
                    : previewFrame === 'mobile-landscape'
                      ? `relative h-[375px] w-full max-w-[667px] overflow-hidden rounded-[28px] border-[6px] border-slate-800 shadow-lg ${
                          isVideoFullInPreview
                            ? 'bg-black p-0'
                            : 'overflow-y-auto bg-[#F5F6F8] p-3'
                        }`
                      : isVideoFullInPreview
                        ? 'relative h-[420px] w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-300 bg-black p-0 shadow-sm'
                        : 'relative w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-300 bg-[#F5F6F8] p-4 shadow-sm';

                return (
              <div
                className={frameClass}
                style={isVideoFullInPreview ? { contain: 'layout' } : undefined}
              >
                {previewFrame === 'mobile' && (
                  <div
                    className={`mb-2 flex items-center justify-between px-2 text-sm font-medium text-slate-500 ${
                      isVideoFullInPreview ? 'hidden' : ''
                    }`}
                  >
                    <span>Thẻ {selectedIndex + 1}/{lesson.cards.length}</span>
                    <span>Xem trước</span>
                  </div>
                )}

                <div
                  ref={previewCardRef}
                  className={
                    isVideoFullInPreview
                      ? '@container h-full w-full'
                      : '@container'
                  }
                  style={{
                    fontSize: `${resolveCardBodyFontSizePx(
                      lesson.settings?.defaultFontSize,
                      selectedCard?.fontSize,
                      1,
                    )}px`,
                  }}
                >
                <MediaResolverProvider value={assetUrls}>
                  {selectedCard?.type === 'title' && (
                    <TitleCard
                      card={selectedCard}
                      lessonTitle={lesson.title}
                      onStart={() =>
                        setSelectedIndex((i) =>
                          Math.min(lesson.cards.length - 1, i + 1),
                        )
                      }
                    />
                  )}
                  {selectedCard?.type === 'text_image' && (
                    <TextImageCard card={selectedCard} />
                  )}
                  {selectedCard?.type === 'list' && (
                    <ListCard card={selectedCard} />
                  )}
                  {selectedCard?.type === 'flip' && (
                    <FlipCard card={selectedCard} />
                  )}
                  {selectedCard?.type === 'steps' && (
                    <StepsCard card={selectedCard} />
                  )}
                  {selectedCard?.type === 'video' && (
                    <VideoCard
                      card={selectedCard}
                      mustWatchDefault={Boolean(lesson.settings?.mustWatchVideo)}
                      progress={previewVideoProgress}
                      onProgressChange={setPreviewVideoProgress}
                      isLandscapeImmersive={previewFrame === 'mobile-landscape'}
                      onImmersiveChange={setIsPreviewVideoOverlay}
                      previewViewport={
                        previewFrame === 'mobile'
                          ? 'mobile-portrait'
                          : previewFrame === 'mobile-landscape'
                            ? 'mobile-landscape'
                            : 'desktop'
                      }
                      containedOverlay
                      suppressExternalBrowserHints
                      onMetadataDetected={(meta) => {
                        if (!selectedCard.src) return;
                        setDetectedVideoMetas((prev) => {
                          const existing = prev[selectedCard.src];
                          if (
                            existing &&
                            existing.width === meta.width &&
                            existing.height === meta.height
                          ) {
                            return prev;
                          }
                          return { ...prev, [selectedCard.src]: meta };
                        });
                      }}
                    />
                  )}
                  {selectedCard?.type === 'mcq' && (
                    <McqCard
                      card={selectedCard}
                      answerState={previewAnswer}
                      onSelectOption={(optIdx) => {
                        const maxPoints = selectedCard.points ?? 1;
                        const isCorrect = optIdx === selectedCard.answer;
                        setPreviewAnswer({
                          selectedIndex: optIdx,
                          isCorrect,
                          pointsEarned: isCorrect ? maxPoints : 0,
                          maxPoints,
                        });
                      }}
                    />
                  )}
                  {selectedCard?.type === 'mcq_multi' && (
                    <McqMultiCard
                      card={selectedCard}
                      answerState={previewAnswer}
                      onSubmitAnswer={(indices) => {
                        const sortedSel = [...indices].sort((a, b) => a - b);
                        const sortedAns = [...selectedCard.answers].sort(
                          (a, b) => a - b,
                        );
                        const isCorrect =
                          sortedSel.length === sortedAns.length &&
                          sortedSel.every((v, i) => v === sortedAns[i]);
                        const maxPoints = selectedCard.points ?? 1;
                        setPreviewAnswer({
                          selectedIndex: sortedSel[0] ?? 0,
                          selectedIndices: sortedSel,
                          isCorrect,
                          pointsEarned: isCorrect ? maxPoints : 0,
                          maxPoints,
                        });
                      }}
                    />
                  )}
                  {selectedCard?.type === 'open_question' && (
                    <OpenQuestionCard
                      card={selectedCard}
                      answerState={previewOpenAnswer}
                      onSubmitAnswer={(response) =>
                        setPreviewOpenAnswer({
                          response,
                          submitted: true,
                          checkedCriteria: [],
                        })
                      }
                      onToggleCriterion={(criterionIdx) =>
                        setPreviewOpenAnswer((prev) => {
                          if (!prev?.submitted) return prev;
                          const cur = prev.checkedCriteria ?? [];
                          const next = cur.includes(criterionIdx)
                            ? cur.filter((i) => i !== criterionIdx)
                            : [...cur, criterionIdx].sort((a, b) => a - b);
                          return { ...prev, checkedCriteria: next };
                        })
                      }
                    />
                  )}
                  {selectedCard?.type === 'ordering' && (
                    <OrderingCard
                      card={{
                        ...selectedCard,
                        itemOrder: previewOrderingInitialOrder,
                      }}
                      answerState={previewOrderingAnswer}
                      onChangeOrder={(nextOrder) =>
                        setPreviewOrderingAnswer(
                          evaluateOrderingAnswer(
                            selectedCard,
                            nextOrder,
                            false,
                            previewOrderingInitialOrder,
                          ),
                        )
                      }
                      onSubmitOrder={(finalOrder) =>
                        setPreviewOrderingAnswer(
                          evaluateOrderingAnswer(
                            selectedCard,
                            finalOrder,
                            true,
                            previewOrderingInitialOrder,
                          ),
                        )
                      }
                    />
                  )}
                  {selectedCard?.type === 'hotspot' && (
                    <HotspotCard
                      card={selectedCard}
                      answerState={previewHotspotAnswer}
                      onUpdateAnswer={(nextState) =>
                        setPreviewHotspotAnswer(nextState)
                      }
                    />
                  )}
                  {selectedCard?.type === 'categorize' && previewCategorizeCard && (
                    <CategorizeCard
                      card={previewCategorizeCard}
                      answerState={previewCategorizeAnswer}
                      onChangeAssignments={(nextAssignments) =>
                        setPreviewCategorizeAnswer(
                          evaluateCategorizeAnswer(
                            previewCategorizeCard,
                            nextAssignments,
                            false,
                          ),
                        )
                      }
                      onSubmitAssignments={(finalAssignments) =>
                        setPreviewCategorizeAnswer(
                          evaluateCategorizeAnswer(
                            previewCategorizeCard,
                            finalAssignments,
                            true,
                          ),
                        )
                      }
                    />
                  )}
                  {selectedCard?.type === 'numeric' && (
                    <NumericCard
                      card={selectedCard}
                      answerState={previewNumericAnswer}
                      onChangeDraft={(rawInput) =>
                        setPreviewNumericAnswer(
                          evaluateNumericAnswer(selectedCard, rawInput, false),
                        )
                      }
                      onSubmitAnswer={(rawInput) =>
                        setPreviewNumericAnswer(
                          evaluateNumericAnswer(selectedCard, rawInput, true),
                        )
                      }
                    />
                  )}
                  {selectedCard?.type === 'scenario' && (
                    <ScenarioCard
                      card={selectedCard}
                      answerState={previewScenarioAnswer}
                      onUpdateState={setPreviewScenarioAnswer}
                    />
                  )}
                  {selectedCard?.type === 'roleplay' && (
                    <RoleplayCard
                      card={selectedCard}
                      answerState={previewScenarioAnswer}
                      onUpdateState={setPreviewScenarioAnswer}
                    />
                  )}
                  {selectedCard?.type === 'summary' && (
                    <SummaryCard
                      card={selectedCard}
                      lessonTitle={lesson.title}
                      passScore={lesson.settings?.passScore ?? 80}
                      earnedPoints={1}
                      totalPoints={
                        lesson.cards.some(
                          (c) =>
                            !c.hidden &&
                            (c.type === 'mcq' ||
                              c.type === 'mcq_multi' ||
                              c.type === 'ordering' ||
                              c.type === 'hotspot' ||
                              c.type === 'categorize' ||
                              c.type === 'numeric' ||
                              c.type === 'scenario' ||
                              c.type === 'roleplay'),
                        )
                          ? 1
                          : 0
                      }
                      wrongAnswers={[]}
                      showReview={previewShowSummaryReview}
                      version={lesson.version}
                      exportedAt={lesson.exportedAt}
                    />
                  )}
                </MediaResolverProvider>
                </div>
              </div>
                );
              })()}
            </div>
          </div>
        </section>

        {/* Column 3 (Right): Card Inspector & Lesson Settings */}
        <aside className="flex w-full shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-white lg:w-[400px]">
          <div className="grid grid-cols-2 gap-1.5 border-b border-slate-200 p-3">
            <button
              type="button"
              onClick={() => setRightTab('card')}
              className={`min-h-[44px] rounded-xl px-3 py-2 text-base font-semibold cursor-pointer ${
                rightTab === 'card'
                  ? 'bg-[#C8102E] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Nội dung thẻ
            </button>
            <button
              type="button"
              onClick={() => setRightTab('settings')}
              className={`min-h-[44px] rounded-xl px-3 py-2 text-base font-semibold cursor-pointer ${
                rightTab === 'settings'
                  ? 'bg-[#C8102E] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Cài đặt bài
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            {rightTab === 'card' && selectedCard ? (
              <CardInspector
                projectId={project.projectId}
                lesson={lesson}
                card={selectedCard}
                cardIndex={selectedIndex}
                assetMetas={assetMetas}
                assets={assets}
                assetUrls={assetUrls}
                onUpdateCard={(updatedCard) =>
                  updateLesson(
                    (prev) => ({
                      ...prev,
                      cards: prev.cards.map((c, i) =>
                        i === selectedIndex ? updatedCard : c,
                      ),
                    }),
                    { coalesceKey: `card:${selectedIndex}` },
                  )
                }
                onAssetStored={handleAssetStored}
                onPreviewAssetUrl={handlePreviewAssetUrl}
                onOpenVideoGuide={() => setIsVideoGuideOpen(true)}
                detectedVideoMeta={
                  selectedCard.type === 'video' && selectedCard.src
                    ? (detectedVideoMetas[selectedCard.src] ?? null)
                    : null
                }
              />
            ) : (
              <LessonSettingsPanel
                lesson={lesson}
                assetMetas={assetMetas}
                onChange={(nextLesson) =>
                  updateLesson(() => nextLesson, { coalesceKey: 'settings' })
                }
              />
            )}
          </div>
        </aside>
      </div>

      {/* Template Picker Modal (E-03) */}
      <TemplatePickerModal
        isOpen={isTemplatePickerOpen}
        onClose={() => setIsTemplatePickerOpen(false)}
        onSelectTemplate={handleAddTemplate}
      />

      {/* Video Compression Guide Modal (E-05b / Phụ lục C) */}
      <VideoGuideModal
        isOpen={isVideoGuideOpen}
        onClose={() => setIsVideoGuideOpen(false)}
      />

      {/* Import Missing-Media Warnings Modal */}
      {importWarnings.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setImportWarnings([])}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cảnh báo thiếu tệp media khi mở dự án"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85dvh] w-full max-w-xl flex-col rounded-2xl bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-6 w-6 text-amber-600" aria-hidden="true" />
                <h2 className="text-xl font-bold text-slate-900">
                  Thiếu tệp media trong dự án ({importWarnings.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setImportWarnings([])}
                aria-label="Đóng"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-6">
              <p className="text-base text-slate-700">
                Các thẻ sau đây đang thiếu tệp ảnh hoặc video trong gói dự án. Vui lòng chọn lại tệp từ máy trước khi xuất SCORM 1.2:
              </p>
              {importWarnings.map((msg, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-base text-amber-950"
                >
                  {msg}
                </div>
              ))}
            </div>

            <div className="flex justify-end border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setImportWarnings([])}
                className="min-h-[44px] rounded-xl bg-[#C8102E] px-5 py-2 text-base font-semibold text-white cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pre-Export Validation Modal (E-09) */}
      {validationIssues && (() => {
        const blockingErrors = validationIssues.filter(
          (i) => i.severity === 'error',
        );
        const warningsOnly = validationIssues.filter(
          (i) => i.severity === 'warning',
        );
        const hasErrors = blockingErrors.length > 0;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
            onClick={() => setValidationIssues(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Kiểm tra trước khi xuất SCORM"
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85dvh] w-full max-w-xl flex-col rounded-2xl bg-white shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                <div className="flex items-center gap-2.5">
                  {hasErrors ? (
                    <AlertCircle className="h-6 w-6 text-[#C8102E]" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-6 w-6 text-amber-600" aria-hidden="true" />
                  )}
                  <h2 className="text-xl font-bold text-slate-900">
                    {hasErrors
                      ? `Cần hoàn thiện trước khi xuất (${blockingErrors.length})`
                      : `Lưu ý trước khi xuất (${warningsOnly.length})`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setValidationIssues(null)}
                  aria-label="Đóng"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-6 w-6" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-6">
                {validationIssues.map((issue, idx) => {
                  const isWarn = issue.severity === 'warning';
                  return (
                    <div
                      key={idx}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
                        isWarn
                          ? 'border-amber-300 bg-amber-50'
                          : 'border-red-200 bg-red-50/70'
                      }`}
                    >
                      <p className="text-base text-slate-900">{issue.message}</p>
                      {issue.cardIndex !== undefined && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedIndex(issue.cardIndex!);
                            setRightTab('card');
                            setValidationIssues(null);
                          }}
                          className="shrink-0 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-semibold text-[#0068B8] hover:bg-slate-50 cursor-pointer"
                        >
                          Sửa thẻ {issue.cardIndex + 1}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
                <span className="inline-flex items-center gap-1.5 text-base text-slate-600">
                  <PackageCheck className="h-5 w-5 text-slate-500" aria-hidden="true" />
                  {pendingExportType === 'html'
                    ? 'Kiểm tra tự động trước khi xuất HTML'
                    : pendingExportType === 'both'
                      ? 'Kiểm tra tự động trước khi xuất cả hai'
                      : 'Kiểm tra tự động trước khi xuất SCORM 1.2'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setValidationIssues(null)}
                    className={`min-h-[44px] rounded-xl px-5 py-2 text-base font-semibold cursor-pointer ${
                      hasErrors
                        ? 'bg-[#C8102E] text-white'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    {hasErrors ? 'Đã hiểu' : 'Quay lại sửa'}
                  </button>
                  {!hasErrors && (
                    <button
                      type="button"
                      onClick={async () => {
                        setValidationIssues(null);
                        if (pendingExportType === 'html') {
                          setHtmlExportResult(null);
                          setIsHtmlExportModalOpen(true);
                        } else if (pendingExportType === 'both') {
                          await performBothExport();
                        } else {
                          await performScormExport();
                        }
                      }}
                      className="min-h-[44px] rounded-xl bg-[#C8102E] px-5 py-2 text-base font-semibold text-white cursor-pointer"
                    >
                      {pendingExportType === 'html'
                        ? 'Vẫn xuất HTML'
                        : pendingExportType === 'both'
                          ? 'Vẫn xuất cả hai'
                          : 'Vẫn xuất SCORM 1.2'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Standalone Offline HTML Export Preview & Result Modal */}
      {isHtmlExportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => {
            if (isExportingHtml) return;
            setHtmlExportResult(null);
            setIsHtmlExportModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xuất tệp HTML ngoại tuyến"
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-lg flex-col rounded-2xl bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Globe className="h-6 w-6 text-[#0068B8]" aria-hidden="true" />
                <h2 className="text-xl font-bold text-slate-900">
                  {htmlExportResult
                    ? 'Đã xuất bài học HTML ngoại tuyến'
                    : 'Xuất bài học HTML ngoại tuyến'}
                </h2>
              </div>
              <button
                type="button"
                disabled={isExportingHtml}
                onClick={() => {
                  setHtmlExportResult(null);
                  setIsHtmlExportModalOpen(false);
                }}
                aria-label="Đóng"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>

            {htmlExportResult ? (
              <>
                <div className="flex flex-col gap-4 p-6">
                  <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-base text-[#53833A]">
                    <Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    <p className="font-medium leading-relaxed">
                      Tệp HTML đã được tải về máy. Nếu bạn tải lên web/mạng nội bộ để học viên quét mã, hãy bấm{' '}
                      <strong>Tạo mã QR</strong> để tạo ảnh in poster.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col gap-2 text-base">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-600">Tên tệp:</span>
                      <span className="font-bold text-slate-900 break-all">
                        {htmlExportResult.fileName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
                      <span className="text-slate-600">Dung lượng:</span>
                      <span className="font-bold tabular-nums text-slate-900">
                        {formatFileSize(htmlExportResult.totalBytes)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                      <span className="text-slate-600">Phiên bản:</span>
                      <span className="font-semibold text-right text-[#0068B8]">
                        {htmlExportResult.versionNote} · {APP_VERSION_LABEL}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 px-6 py-4">
                  <button
                    type="button"
                    onClick={() => {
                      setHtmlExportResult(null);
                      setIsHtmlExportModalOpen(false);
                    }}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsQrModalOpen(true)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0068B8] px-5 py-2 text-base font-semibold text-white hover:opacity-95 cursor-pointer"
                  >
                    <QrCode className="h-5 w-5" aria-hidden="true" />
                    <span>Tạo mã QR</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-4 p-6">
                  <p className="text-base leading-relaxed text-slate-700">
                    Toàn bộ nội dung, hình ảnh và video MP4 sẽ được đóng gói vào{' '}
                    <strong className="text-slate-900">một tệp duy nhất</strong> để học viên mở trực tiếp trên trình duyệt ngoài eLearning.
                  </p>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col gap-2 text-base">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-600">Tên tệp xuất ra:</span>
                      <span className="font-bold text-slate-900 break-all">
                        {upcomingExportNames.offlineHtml}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                      <span className="text-slate-600">Phiên bản:</span>
                      <span
                        className={`font-semibold text-right ${
                          exportVersionInfo.isUnchanged
                            ? 'text-slate-700'
                            : 'text-[#0068B8]'
                        }`}
                      >
                        {exportVersionInfo.label} · {APP_VERSION_LABEL}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
                      <span className="text-slate-600">Dung lượng dự kiến:</span>
                      <span
                        className={`font-bold tabular-nums ${
                          isHtmlOver20MB ? 'text-amber-700' : 'text-[#53833A]'
                        }`}
                      >
                        {formatFileSize(estimatedHtmlBytes)}
                      </span>
                    </div>
                  </div>

                  {isHtmlOver20MB && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-base text-amber-950"
                    >
                      <AlertTriangle
                        className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
                        aria-hidden="true"
                      />
                      <p className="leading-relaxed">
                        <strong>Cảnh báo dung lượng lớn (&gt; 20 MB):</strong> Tệp HTML dự kiến khoảng{' '}
                        <span className="font-bold tabular-nums">
                          {formatFileSize(estimatedHtmlBytes)}
                        </span>{' '}
                        do nhúng video/ảnh dạng base64. Gợi ý: hãy dùng{' '}
                        <strong>video 480p</strong> cho bản HTML để giảm dung lượng, tải nhanh hơn trên điện thoại và dễ gửi qua Zalo. Bạn cũng có thể nén bớt ảnh trước hoặc vẫn tiếp tục xuất.
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 px-6 py-4">
                  <button
                    type="button"
                    disabled={isExportingHtml}
                    onClick={() => setIsQrModalOpen(true)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <QrCode className="h-5 w-5 text-[#0068B8]" aria-hidden="true" />
                    <span>Tạo mã QR</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={isExportingHtml}
                      onClick={() => {
                        setHtmlExportResult(null);
                        setIsHtmlExportModalOpen(false);
                      }}
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={isExportingHtml}
                      onClick={performHtmlExport}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0068B8] px-5 py-2 text-base font-semibold text-white hover:opacity-95 cursor-pointer"
                    >
                      <Download className="h-5 w-5" aria-hidden="true" />
                      <span>
                        {isExportingHtml
                          ? 'Đang tạo tệp HTML...'
                          : `Tải ${upcomingExportNames.offlineHtml}`}
                      </span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <LessonQrModal
        isOpen={isQrModalOpen}
        lessonId={lesson.id}
        lessonTitle={lesson.title}
        onClose={() => setIsQrModalOpen(false)}
      />
      {moveTargetModal !== null && lesson.cards[moveTargetModal.fromIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="move-card-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2
                id="move-card-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                Di chuyển thẻ {moveTargetModal.fromIndex + 1}
              </h2>
              <button
                type="button"
                onClick={() => setMoveTargetModal(null)}
                aria-label="Đóng hộp thoại di chuyển thẻ"
                className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-4 px-5 py-4">
              <p className="truncate text-sm text-slate-600">
                Đang chọn:{' '}
                <strong className="text-slate-900">
                  {moveTargetModal.fromIndex + 1}.{' '}
                  {getCardTypeLabel(lesson.cards[moveTargetModal.fromIndex])} –{' '}
                  {getCardPreviewTitle(lesson.cards[moveTargetModal.fromIndex])}
                </strong>
              </p>

              <div>
                <label
                  htmlFor="move-card-target-select"
                  className="block text-sm font-semibold text-slate-900"
                >
                  Chọn vị trí mới
                </label>
                <select
                  id="move-card-target-select"
                  value={moveTargetModal.afterCardNumber}
                  onChange={(e) =>
                    setMoveTargetModal((prev) =>
                      prev
                        ? { ...prev, afterCardNumber: Number(e.target.value) }
                        : null,
                    )
                  }
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
                >
                  <option value={0}>Đầu danh sách (trước thẻ 1)</option>
                  {lesson.cards.map((c, i) => {
                    if (i === moveTargetModal.fromIndex) return null;
                    const cardNum = i + 1;
                    return (
                      <option key={i} value={cardNum}>
                        Sau thẻ {cardNum}: {getCardTypeLabel(c)} –{' '}
                        {getCardPreviewTitle(c).slice(0, 36)}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setMoveTargetModal(null)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  const { fromIndex, afterCardNumber } = moveTargetModal;
                  const targetIndex =
                    afterCardNumber === 0
                      ? 0
                      : fromIndex < afterCardNumber
                        ? afterCardNumber - 1
                        : afterCardNumber;
                  setMoveTargetModal(null);
                  handleReorderCards(fromIndex, targetIndex);
                }}
                className="min-h-[42px] rounded-xl bg-[#C8102E] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 cursor-pointer"
              >
                Di chuyển
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
