import { useRef, useState } from 'react';
import {
  BookOpen,
  FolderOpen,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { EditorProject } from '../../utils/editorStorage';
import { formatFileSize } from '../../utils/mediaProcessor';
import { calculateTotalPackageBytes } from '../../utils/scormExporter';

interface EditorHomeProps {
  projects: EditorProject[];
  isStoragePersisted: boolean | null;
  onCreateNew: () => void;
  onOpenProject: (projectId: string) => void;
  onImportProjectFile: (file: File) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onOpenSamplePlayer: () => void;
}

export function EditorHome({
  projects,
  isStoragePersisted,
  onCreateNew,
  onOpenProject,
  onImportProjectFile,
  onDeleteProject,
  onOpenSamplePlayer,
}: EditorHomeProps) {
  const [confirmDeleteTarget, setConfirmDeleteTarget] =
    useState<EditorProject | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      await onImportProjectFile(file);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể mở tệp dự án (.zip / .json).',
      );
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F6F8] text-slate-900">
      {/* Top Bar Contract: Brand | Primary Actions */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C8102E] text-white">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 whitespace-nowrap">
              Trình soạn bài Microlearning
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,.json,application/zip,application/json"
              className="hidden"
              onChange={handleFileChange}
            />

            <button
              type="button"
              onClick={onOpenSamplePlayer}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Xem Player mẫu</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <FolderOpen className="h-5 w-5" aria-hidden="true" />
              <span>Mở dự án (.zip / .json)</span>
            </button>

            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#C8102E] px-5 py-2 text-base font-semibold text-white hover:opacity-95 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
              <span>Tạo bài mới</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
        {errorMsg && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-base font-medium text-[#C8102E]"
          >
            {errorMsg}
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-[#0068B8]">
              Bài học đã soạn trên trình duyệt
            </h2>
            <p className="mt-1 text-base text-slate-600">
              Mọi thay đổi tự động lưu vào bộ nhớ trình duyệt (IndexedDB). Hãy lưu dự án (.zip) để sao lưu đủ ảnh/video hoặc xuất SCORM 1.2 khi hoàn tất.
            </p>
          </div>

          <div className="max-w-sm rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-base font-medium text-slate-700 shadow-xs">
            <p>
              Bộ nhớ:{' '}
              <span
                className={
                  isStoragePersisted === true
                    ? 'font-semibold text-[#53833A]'
                    : 'font-semibold text-amber-700'
                }
              >
                {isStoragePersisted === null
                  ? 'đang kiểm tra...'
                  : isStoragePersisted
                    ? 'đã bảo vệ'
                    : 'chưa bảo vệ'}
              </span>
            </p>
            {isStoragePersisted === false && (
              <p className="mt-1 text-xs font-normal leading-relaxed text-slate-500">
                Mẹo: bấm Ctrl+D để thêm trang vào dấu trang hoặc cài app để trình duyệt giữ dữ liệu lâu dài.
              </p>
            )}
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <p className="text-lg font-semibold text-slate-800">
              Chưa có bài học nào trong trình duyệt.
            </p>
            <p className="mt-2 text-base text-slate-600">
              Bấm Tạo bài mới hoặc Mở dự án (.zip / .json) để bắt đầu soạn bài.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((proj) => {
              const totalBytes = calculateTotalPackageBytes(
                proj.lesson.cards,
                proj.assetMetas,
              );
              const dateStr = new Date(proj.updatedAt).toLocaleString('vi-VN');
              const ONE_DAY_MS = 24 * 60 * 60 * 1000;
              const nowMs = Date.now();
              const hasChangesSinceFileSave =
                !proj.lastSavedFileAt ||
                proj.updatedAt - proj.lastSavedFileAt > 5000;
              const backupRefTime = proj.lastSavedFileAt ?? proj.updatedAt;
              const needsBackupReminder =
                hasChangesSinceFileSave && nowMs - backupRefTime > ONE_DAY_MS;

              return (
                <div
                  key={proj.projectId}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div>
                    <p className="text-base font-medium text-slate-500">
                      {proj.lesson.id} · {proj.lesson.cards.length} thẻ
                    </p>
                    <h3 className="mt-1 text-xl font-bold text-[#0068B8] leading-snug">
                      {proj.lesson.title}
                    </h3>
                    {proj.lesson.description && (
                      <p className="mt-2 line-clamp-2 text-base text-slate-600">
                        {proj.lesson.description}
                      </p>
                    )}
                    <p className="mt-3 text-base text-slate-500 tabular-nums">
                      Ước tính gói: {formatFileSize(totalBytes)} · Lưu lúc {dateStr}
                    </p>
                    <p className="mt-1 text-base text-slate-600 tabular-nums">
                      Đã lưu file dự án lần cuối:{' '}
                      <span className="font-medium text-slate-800">
                        {proj.lastSavedFileAt
                          ? new Date(proj.lastSavedFileAt).toLocaleString('vi-VN')
                          : 'Chưa lưu'}
                      </span>
                    </p>
                    {needsBackupReminder && (
                      <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800">
                        Nên bấm Lưu dự án để sao lưu
                      </p>
                    )}
                  </div>

                  <div className="mt-6 flex items-center gap-3 border-t border-slate-200 pt-4">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj.projectId)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#C8102E] px-4 py-2 text-base font-semibold text-white cursor-pointer"
                    >
                      Mở soạn bài
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTarget(proj)}
                      aria-label={`Xóa bài ${proj.lesson.title}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-slate-700 hover:border-red-300 hover:text-[#C8102E] cursor-pointer"
                    >
                      <Trash2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Delete Confirmation Modal */}
      {confirmDeleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setConfirmDeleteTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xác nhận xóa bài học"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-xl font-bold text-slate-900">
              Xác nhận xóa bài học?
            </h2>
            <p className="mt-2 text-base leading-relaxed text-slate-700">
              Bạn có chắc muốn xóa bài{' '}
              <strong>{confirmDeleteTarget.lesson.title}</strong> khỏi bộ nhớ trình duyệt không? Thao tác này không thể hoàn tác.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteTarget(null)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 py-2 text-base font-semibold text-slate-800 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = confirmDeleteTarget.projectId;
                  setConfirmDeleteTarget(null);
                  await onDeleteProject(id);
                }}
                className="min-h-[44px] rounded-xl bg-[#C8102E] px-5 py-2 text-base font-semibold text-white cursor-pointer"
              >
                Xóa bài
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
