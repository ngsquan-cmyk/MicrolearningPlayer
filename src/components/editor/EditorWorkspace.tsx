import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Sortable from 'sortablejs';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Globe,
  GripVertical,
  Maximize2,
  Monitor,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  LessonCard,
  LessonContent,
  McqAnswerState,
  MediaAssetMeta,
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
import {
  ExportValidationIssue,
  calculateTotalPackageBytes,
  exportLessonScormZip,
  validateLessonForExport,
} from '../../utils/scormExporter';
import {
  estimateOfflineHtmlBytes,
  exportLessonOfflineHtml,
} from '../../utils/htmlExporter';
import { MediaResolverProvider } from '../../context/MediaContext';
import { TitleCard } from '../cards/TitleCard';
import { TextImageCard } from '../cards/TextImageCard';
import { ListCard } from '../cards/ListCard';
import { FlipCard } from '../cards/FlipCard';
import { StepsCard } from '../cards/StepsCard';
import { VideoCard } from '../cards/VideoCard';
import { McqCard } from '../cards/McqCard';
import { McqMultiCard } from '../cards/McqMultiCard';
import { SummaryCard } from '../cards/SummaryCard';
import { Player } from '../Player';
import { CardInspector } from './CardInspector';
import { LessonSettingsPanel } from './LessonSettingsPanel';
import { TemplatePickerModal } from './TemplatePickerModal';
import { VideoGuideModal } from './VideoGuideModal';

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
      return card.title?.trim() || '(Chưa có tiêu đề)';
    case 'mcq':
    case 'mcq_multi':
      return card.question?.trim() || '(Chưa có câu hỏi)';
    case 'summary':
      return 'Tổng kết bài học';
  }
}

const MAX_HISTORY_STEPS = 50;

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
  const [lesson, setLesson] = useState<LessonContent>(project.lesson);
  const [assetMetas, setAssetMetas] = useState<Record<string, MediaAssetMeta>>(
    project.assetMetas,
  );
  const [lastSavedFileAt, setLastSavedFileAt] = useState<number | undefined>(
    project.lastSavedFileAt,
  );
  const [assets, setAssets] = useState<Record<string, StoredAssetRecord>>({});
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [rightTab, setRightTab] = useState<'card' | 'settings'>('card');
  const [previewFrame, setPreviewFrame] = useState<'mobile' | 'desktop'>('mobile');
  const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);

  const [isTemplatePickerOpen, setIsTemplatePickerOpen] = useState(false);
  const [isVideoGuideOpen, setIsVideoGuideOpen] = useState(false);
  const [validationIssues, setValidationIssues] = useState<
    ExportValidationIssue[] | null
  >(null);
  const [importWarnings, setImportWarnings] = useState<string[]>(initialWarnings);
  const [pendingExportType, setPendingExportType] = useState<'scorm' | 'html'>('scorm');
  const [isHtmlExportModalOpen, setIsHtmlExportModalOpen] = useState(false);
  const [isExportingScorm, setIsExportingScorm] = useState(false);
  const [isExportingHtml, setIsExportingHtml] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');

  // Local interactive preview state for the selected card inside the phone frame
  const [previewAnswer, setPreviewAnswer] = useState<McqAnswerState | undefined>(
    undefined,
  );
  const [previewVideoProgress, setPreviewVideoProgress] = useState<
    VideoProgressState | undefined
  >(undefined);
  const [previewShowSummaryReview, setPreviewShowSummaryReview] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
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

  // Sync state when switching project
  useEffect(() => {
    setLesson(project.lesson);
    lessonRef.current = project.lesson;
    setAssetMetas(project.assetMetas);
    setLastSavedFileAt(project.lastSavedFileAt);
    setSelectedIndex(0);
    selectedIndexRef.current = 0;
    setSaveStatus('saved');
    setImportWarnings(initialWarnings);
    isDirtyRef.current = false;
    historyPastRef.current = [];
    historyFutureRef.current = [];
    lastCoalesceRef.current = { key: null, timestamp: 0 };
    setHistoryCounts({ past: 0, future: 0 });
  }, [initialWarnings, project.projectId]);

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
    setPreviewVideoProgress(undefined);
    setPreviewShowSummaryReview(false);
  }, [selectedIndex, selectedCard?.type]);

  // Auto-dismiss status banner
  useEffect(() => {
    if (!statusBanner) return;
    const t = window.setTimeout(() => setStatusBanner(null), 4000);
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
  }, [assetMetas, lastSavedFileAt, lesson, onProjectSaved, project.projectId]);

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

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        isFullscreenPreview ||
        isTemplatePickerOpen ||
        isVideoGuideOpen ||
        validationIssues !== null ||
        isHtmlExportModalOpen ||
        importWarnings.length > 0
      ) {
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
    handleUndo,
    importWarnings.length,
    isFullscreenPreview,
    isHtmlExportModalOpen,
    isTemplatePickerOpen,
    isVideoGuideOpen,
    validationIssues,
  ]);

  // SortableJS drag-and-drop card reordering (E-02)
  const handleReorderCards = useCallback(
    (oldIndex: number, newIndex: number) => {
      if (oldIndex === newIndex) return;
      const cur = selectedIndexRef.current;
      let nextSelected = cur;
      if (cur === oldIndex) nextSelected = newIndex;
      else if (oldIndex < cur && newIndex >= cur) nextSelected = cur - 1;
      else if (oldIndex > cur && newIndex <= cur) nextSelected = cur + 1;

      updateLesson(
        (prev) => {
          const nextCards = [...prev.cards];
          const [moved] = nextCards.splice(oldIndex, 1);
          if (!moved) return prev;
          nextCards.splice(newIndex, 0, moved);
          return { ...prev, cards: nextCards };
        },
        { nextSelectedIndex: nextSelected },
      );
    },
    [updateLesson],
  );

  const reorderRef = useRef(handleReorderCards);
  reorderRef.current = handleReorderCards;

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;

    const sortable = Sortable.create(el, {
      animation: 150,
      handle: '.drag-handle',
      ghostClass: 'opacity-40',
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
    const now = Date.now();
    const currentProject: EditorProject = {
      projectId: project.projectId,
      lesson,
      assetMetas,
      updatedAt: now,
      lastSavedFileAt: now,
    };
    const zipName = await exportProjectZipFile(currentProject, assets);
    await saveProject(currentProject);
    setLastSavedFileAt(now);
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

  const performScormExport = async () => {
    setIsExportingScorm(true);
    try {
      const fileName = await exportLessonScormZip(lesson, assets);
      setStatusBanner({
        type: 'success',
        text: `Đã xuất gói SCORM 1.2: ${fileName}`,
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
      const { fileName, totalBytes: finalBytes } = await exportLessonOfflineHtml(
        lesson,
        assets,
      );
      setIsHtmlExportModalOpen(false);
      setStatusBanner({
        type: 'success',
        text: `Đã xuất tệp HTML ngoại tuyến: ${fileName} (${formatFileSize(finalBytes)})`,
      });
    } catch (err) {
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

    setIsHtmlExportModalOpen(true);
  };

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
      <Player
        lesson={lesson}
        cards={fullscreenPrepared.cards}
        initialMcqOrders={fullscreenPrepared.mcqOrders}
        assetUrls={assetUrls}
        onBackToEditor={() => setIsFullscreenPreview(false)}
      />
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
      <header className="shrink-0 border-b border-slate-200 bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
                  {lesson.title || 'Bài học chưa đặt tên'}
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

            <button
              type="button"
              disabled={isExportingHtml}
              onClick={handleExportHtml}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Globe className="h-5 w-5 text-[#0068B8]" aria-hidden="true" />
              <span>
                {isExportingHtml ? 'Đang xuất HTML...' : 'Xuất HTML'}
              </span>
            </button>

            <button
              type="button"
              disabled={isExportingScorm}
              onClick={handleExportScorm}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#C8102E] px-4 py-2 text-base font-semibold text-white hover:opacity-95 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-5 w-5" aria-hidden="true" />
              <span>
                {isExportingScorm ? 'Đang đóng gói...' : 'Xuất SCORM 1.2'}
              </span>
            </button>
          </div>
        </div>

        {statusBanner && (
          <div
            role="status"
            className={`mt-2.5 flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-base font-medium ${
              statusBanner.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-[#53833A]'
                : 'border-red-200 bg-red-50 text-[#C8102E]'
            }`}
          >
            <span>{statusBanner.text}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              aria-label="Đóng thông báo"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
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

          <div
            ref={listRef}
            className="flex flex-col gap-2 overflow-y-auto p-3 max-h-72 lg:max-h-none lg:flex-1"
          >
            {lesson.cards.map((card, idx) => {
              const isSelected = idx === selectedIndex;
              const isHidden = Boolean(card.hidden);

              if (isSidebarCollapsed) {
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    title={`${idx + 1}. ${getCardPreviewTitle(card)}`}
                    className={`flex min-h-[44px] w-full items-center justify-center rounded-xl border text-base font-bold tabular-nums cursor-pointer ${
                      isSelected
                        ? 'border-[#C8102E] bg-red-50 text-[#C8102E]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    } ${isHidden ? 'opacity-45' : ''}`}
                  >
                    {idx + 1}
                  </button>
                );
              }

              return (
                <div
                  key={idx}
                  className={`rounded-xl border p-2.5 transition-colors ${
                    isSelected
                      ? 'border-[#C8102E] bg-red-50/50'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  } ${isHidden ? 'opacity-55' : ''}`}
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

                  {/* Per-card controls (E-04): Nhân bản, Ẩn/Hiện, Xóa */}
                  <div className="mt-1.5 flex items-center justify-end gap-1 border-t border-slate-100 pt-1.5">
                    <button
                      type="button"
                      onClick={() => handleDuplicateCard(idx)}
                      aria-label={`Nhân bản thẻ ${idx + 1}`}
                      title="Nhân bản thẻ"
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg px-2 text-base font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span className="text-base">Nhân bản</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleHideCard(idx)}
                      aria-label={isHidden ? `Hiện thẻ ${idx + 1}` : `Ẩn thẻ ${idx + 1}`}
                      title={isHidden ? 'Hiện thẻ' : 'Ẩn thẻ'}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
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
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-600 hover:bg-red-50 hover:text-[#C8102E] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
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
            <div className="flex items-center gap-2">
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

            {previewAnswer && (
              <button
                type="button"
                onClick={() => setPreviewAnswer(undefined)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Thử chọn lại đáp án</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="mx-auto flex min-h-full flex-col items-center justify-center">
              {selectedCard?.hidden && (
                <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-base font-medium text-amber-900">
                  Thẻ này đang bị ẩn — học viên sẽ không thấy khi học hoặc xuất SCORM.
                </div>
              )}

              <div
                className={
                  previewFrame === 'mobile'
                    ? 'w-full max-w-[375px] rounded-[28px] border-[6px] border-slate-800 bg-[#F5F6F8] p-3 shadow-lg'
                    : 'w-full max-w-2xl rounded-2xl border border-slate-300 bg-[#F5F6F8] p-4 shadow-sm'
                }
              >
                {previewFrame === 'mobile' && (
                  <div className="mb-2 flex items-center justify-between px-2 text-base font-medium text-slate-500">
                    <span>Thẻ {selectedIndex + 1}/{lesson.cards.length}</span>
                    <span>Xem trước</span>
                  </div>
                )}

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
                            (c.type === 'mcq' || c.type === 'mcq_multi'),
                        )
                          ? 1
                          : 0
                      }
                      wrongAnswers={[]}
                      showReview={previewShowSummaryReview}
                    />
                  )}
                </MediaResolverProvider>
              </div>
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
                          setIsHtmlExportModalOpen(true);
                        } else {
                          await performScormExport();
                        }
                      }}
                      className="min-h-[44px] rounded-xl bg-[#C8102E] px-5 py-2 text-base font-semibold text-white cursor-pointer"
                    >
                      {pendingExportType === 'html' ? 'Vẫn xuất HTML' : 'Vẫn xuất SCORM 1.2'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Standalone Offline HTML Export Preview Modal */}
      {isHtmlExportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => !isExportingHtml && setIsHtmlExportModalOpen(false)}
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
                  Xuất bài học HTML ngoại tuyến
                </h2>
              </div>
              <button
                type="button"
                disabled={isExportingHtml}
                onClick={() => setIsHtmlExportModalOpen(false)}
                aria-label="Đóng"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-4 p-6">
              <p className="text-base leading-relaxed text-slate-700">
                Toàn bộ nội dung, hình ảnh và video MP4 sẽ được đóng gói vào{' '}
                <strong className="text-slate-900">một tệp duy nhất</strong> để học viên mở trực tiếp trên trình duyệt ngoài eLearning.
              </p>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col gap-2 text-base">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Tên tệp xuất ra:</span>
                  <span className="font-bold text-slate-900 break-all">
                    {lesson.id || 'course'}_offline.html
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
                    do nhúng video/ảnh dạng base64. Tệp nặng có thể tải chậm trên điện thoại hoặc khó gửi qua Zalo. Bạn có thể nén bớt video/ảnh trước hoặc vẫn tiếp tục xuất.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                disabled={isExportingHtml}
                onClick={() => setIsHtmlExportModalOpen(false)}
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
                    : `Tải ${lesson.id || 'course'}_offline.html`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
