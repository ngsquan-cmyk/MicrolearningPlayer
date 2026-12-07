import JSZip from 'jszip';
import {
  ImageEditParams,
  LessonCard,
  LessonContent,
  MediaAssetMeta,
} from '../types/lesson';
import { loadLessonContent } from './lessonLoader';
import { normalizeLessonBloomLevels } from './bloom';
import { normalizeLessonScenarioLevels } from './scenarioUtils';

export interface EditorProject {
  projectId: string;
  lesson: LessonContent;
  assetMetas: Record<string, MediaAssetMeta>;
  updatedAt: number;
  lastSavedFileAt?: number;
  lastExportHash?: string;
}

export interface StoredAssetRecord {
  key: string; // `${projectId}::${relPath}`
  projectId: string;
  relPath: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  durationSeconds?: number;
  width?: number;
  height?: number;
  blob: Blob;
  dataUrl?: string;
  originalBlob?: Blob;
  originalMimeType?: string;
  originalName?: string;
  editParams?: ImageEditParams;
}

export interface ImportProjectResult {
  project: EditorProject;
  warnings: string[];
}

const DB_NAME = 'microlearning_editor_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_ASSETS = 'assets';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'projectId' });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        const assetStore = db.createObjectStore(STORE_ASSETS, { keyPath: 'key' });
        assetStore.createIndex('by_project', 'projectId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error('Không thể mở bộ nhớ trình duyệt (IndexedDB).'));
  });
}

export async function listProjects(): Promise<EditorProject[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.getAll();
    req.onsuccess = () => {
      const rows = (req.result as EditorProject[]) || [];
      rows.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(rows);
    };
    req.onerror = () => reject(new Error('Không thể đọc danh sách bài đã soạn.'));
  });
}

export async function getProject(projectId: string): Promise<EditorProject | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.get(projectId);
    req.onsuccess = () => resolve((req.result as EditorProject) || null);
    req.onerror = () => reject(new Error('Không thể mở bài học từ bộ nhớ trình duyệt.'));
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage) {
      return false;
    }
    if (typeof navigator.storage.persist === 'function') {
      const granted = await navigator.storage.persist();
      if (granted) return true;
    }
    if (typeof navigator.storage.persisted === 'function') {
      return await navigator.storage.persisted();
    }
    return false;
  } catch {
    return false;
  }
}

export async function saveProject(project: EditorProject): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).put({
      ...project,
      updatedAt: Date.now(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(new Error('Không thể lưu bài học vào bộ nhớ trình duyệt.'));
  });
}

export async function deleteProject(projectId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_ASSETS], 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(projectId);

    const assetStore = tx.objectStore(STORE_ASSETS);
    const index = assetStore.index('by_project');
    const cursorReq = index.openCursor(IDBKeyRange.only(projectId));
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(new Error('Không thể xóa bài học.'));
  });
}

export async function saveProjectAsset(
  projectId: string,
  record: Omit<StoredAssetRecord, 'key' | 'projectId'>,
): Promise<StoredAssetRecord> {
  const db = await openDb();
  const fullRecord: StoredAssetRecord = {
    ...record,
    key: `${projectId}::${record.relPath}`,
    projectId,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).put(fullRecord);
    tx.oncomplete = () => resolve(fullRecord);
    tx.onerror = () => reject(new Error('Không thể lưu tệp media vào bộ nhớ trình duyệt.'));
  });
}

export async function getProjectAssets(
  projectId: string,
): Promise<Record<string, StoredAssetRecord>> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readonly');
    const index = tx.objectStore(STORE_ASSETS).index('by_project');
    const req = index.getAll(IDBKeyRange.only(projectId));
    req.onsuccess = () => {
      const map: Record<string, StoredAssetRecord> = {};
      for (const row of (req.result as StoredAssetRecord[]) || []) {
        map[row.relPath] = row;
      }
      resolve(map);
    };
    req.onerror = () => reject(new Error('Không thể tải tài nguyên media của bài học.'));
  });
}

export function createStarterLesson(indexSuffix = 1): LessonContent {
  const code = `MM-NEW-${String(indexSuffix).padStart(3, '0')}`;
  return {
    id: code,
    title: 'Bài học mới',
    description: 'Mô tả ngắn về mục tiêu bài học',
    estimatedMinutes: 3,
    settings: {
      passScore: 80,
      shuffle: true,
      freeNav: false,
      mustWatchVideo: true,
      maxPackageMB: 50,
    },
    theme: {
      primary: '#C8102E',
      accent: '#0068B8',
    },
    cards: [
      {
        type: 'title',
        title: 'Bài học mới',
        subtitle: 'Dành cho nhân viên Trung tâm MM',
        image: '',
      },
      {
        type: 'text_image',
        title: 'Nội dung trọng tâm',
        body: 'Nhập nội dung ngắn gọn, súc tích (tối đa khoảng 60 từ) để học viên dễ ghi nhớ ngay trên điện thoại.',
        image: '',
        imagePosition: 'top',
      },
      {
        type: 'mcq',
        question: 'Nhập câu hỏi kiểm tra kiến thức tại đây?',
        options: ['Lựa chọn A', 'Lựa chọn B', 'Lựa chọn C'],
        answer: 0,
        explain: 'Giải thích ngắn gọn lý do đáp án đúng.',
        bloom: 'HIỂU',
        points: 1,
      },
      {
        type: 'summary',
        passText: 'Chúc mừng!\nBạn đã hoàn thành bài học.',
        failText: 'Bạn chưa đạt mức điểm yêu cầu. Hãy xem lại các câu sai nhé.',
      },
    ],
  };
}

export async function seedDefaultProjectIfEmpty(): Promise<void> {
  const existing = await listProjects();
  if (existing.length > 0) return;

  try {
    const sample = await loadLessonContent('./content.json');
    const projectId = `proj_${sample.id || 'sample'}_${Date.now()}`;
    const assetMetas: Record<string, MediaAssetMeta> = {};

    const relPaths = new Set<string>();
    for (const card of sample.cards) {
      if (card.type === 'title' && card.image) relPaths.add(card.image);
      if (card.type === 'text_image' && card.image) relPaths.add(card.image);
      if (card.type === 'hotspot' && card.image) relPaths.add(card.image);
      if (card.type === 'categorize') {
        for (const item of card.items ?? []) {
          if (item.image) relPaths.add(item.image);
        }
      }
      if (card.type === 'video') {
        if (card.src) relPaths.add(card.src);
        if (card.poster) relPaths.add(card.poster);
      }
      if (card.type === 'scenario') {
        for (const step of card.steps) {
          if (step.image) relPaths.add(step.image);
        }
      }
      if (card.type === 'roleplay' && card.character?.avatar) {
        relPaths.add(card.character.avatar);
      }
    }

    for (const relPath of relPaths) {
      try {
        const res = await fetch(`./${relPath}`);
        if (res.ok) {
          const rawBlob = await res.blob();
          const name = relPath.split('/').pop() || relPath;
          const isMp4 = relPath.toLowerCase().endsWith('.mp4');
          const mimeType = isMp4
            ? 'video/mp4'
            : rawBlob.type || 'image/webp';
          const blob =
            rawBlob.type === mimeType
              ? rawBlob
              : new Blob([rawBlob], { type: mimeType });
          const durationSeconds = isMp4 ? 11.7 : undefined;

          assetMetas[relPath] = {
            relPath,
            name,
            mimeType,
            sizeBytes: blob.size,
            durationSeconds,
          };
          await saveProjectAsset(projectId, {
            relPath,
            name,
            mimeType,
            sizeBytes: blob.size,
            durationSeconds,
            blob,
          });
        }
      } catch {
        // Ignore if sample media unavailable
      }
    }

    await saveProject({
      projectId,
      lesson: {
        ...sample,
        description:
          sample.description ||
          'Hướng dẫn quy chuẩn trưng bày hàng khuyến mãi và bảng giá tại Trung tâm MM.',
        estimatedMinutes: sample.estimatedMinutes || 4,
      },
      assetMetas,
      updatedAt: Date.now(),
    });
  } catch {
    const starter = createStarterLesson(1);
    await saveProject({
      projectId: `proj_${Date.now()}`,
      lesson: starter,
      assetMetas: {},
      updatedAt: Date.now(),
    });
  }
}

export interface ProjectJsonBackup extends LessonContent {
  _assetMetas?: Record<string, MediaAssetMeta>;
  _lastExportHash?: string;
  _editorAssets?: Record<
    string,
    {
      name: string;
      mimeType: string;
      sizeBytes: number;
      dataUrl: string;
    }
  >;
}

function collectAllCardMediaPaths(cards: LessonCard[]): string[] {
  const paths = new Set<string>();
  for (const card of cards) {
    if (card.type === 'title' && card.image) paths.add(card.image);
    if (card.type === 'text_image' && card.image) paths.add(card.image);
    if (card.type === 'hotspot' && card.image) paths.add(card.image);
    if (card.type === 'categorize') {
      for (const item of card.items ?? []) {
        if (item.image) paths.add(item.image);
      }
    }
    if (card.type === 'video') {
      if (card.src) paths.add(card.src);
      if (card.poster) paths.add(card.poster);
    }
    if (card.type === 'scenario') {
      for (const step of card.steps) {
        if (step.image) paths.add(step.image);
      }
    }
    if (card.type === 'roleplay' && card.character?.avatar) {
      paths.add(card.character.avatar);
    }
  }
  return Array.from(paths);
}

function inferMimeTypeFromPath(relPath: string): string {
  const lower = relPath.toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'application/octet-stream';
}

function findMissingMediaWarnings(
  cards: LessonCard[],
  availablePaths: Set<string>,
): string[] {
  const warnings: string[] = [];
  cards.forEach((card, idx) => {
    const cardLabel = `Thẻ ${idx + 1}`;
    if (card.type === 'title' && card.image && !availablePaths.has(card.image)) {
      warnings.push(
        `${cardLabel} (Tiêu đề): thiếu tệp ảnh (${card.image}), vui lòng tải lại.`,
      );
    }
    if (card.type === 'text_image' && card.image && !availablePaths.has(card.image)) {
      warnings.push(
        `${cardLabel} (Chữ + ảnh): thiếu tệp ảnh (${card.image}), vui lòng tải lại.`,
      );
    }
    if (card.type === 'hotspot' && card.image && !availablePaths.has(card.image)) {
      warnings.push(
        `${cardLabel} (Tìm lỗi trên ảnh): thiếu tệp ảnh (${card.image}), vui lòng tải lại.`,
      );
    }
    if (card.type === 'categorize') {
      (card.items ?? []).forEach((item, iIdx) => {
        if (item.image && !availablePaths.has(item.image)) {
          warnings.push(
            `${cardLabel} (Phân loại – mục #${iIdx + 1}): thiếu tệp ảnh (${item.image}), vui lòng tải lại.`,
          );
        }
      });
    }
    if (card.type === 'video') {
      if (card.src && !availablePaths.has(card.src)) {
        warnings.push(
          `${cardLabel} (Video): thiếu tệp video (${card.src}), vui lòng tải lại.`,
        );
      }
      if (card.poster && !availablePaths.has(card.poster)) {
        warnings.push(
          `${cardLabel} (Video): thiếu ảnh bìa (${card.poster}), vui lòng tải lại.`,
        );
      }
    }
    if (card.type === 'scenario') {
      card.steps.forEach((step, sIdx) => {
        if (step.image && !availablePaths.has(step.image)) {
          warnings.push(
            `${cardLabel} (Tình huống · Bước ${sIdx + 1}): thiếu tệp ảnh (${step.image}), vui lòng tải lại.`,
          );
        }
      });
    }
    if (
      card.type === 'roleplay' &&
      card.character?.avatar &&
      !availablePaths.has(card.character.avatar)
    ) {
      warnings.push(
        `${cardLabel} (Đóng vai): thiếu ảnh đại diện nhân vật (${card.character.avatar}), vui lòng tải lại.`,
      );
    }
  });
  return warnings;
}

export async function exportProjectZipFile(
  project: EditorProject,
  assets: Record<string, StoredAssetRecord>,
): Promise<string> {
  const zip = new JSZip();

  const payload: ProjectJsonBackup = {
    ...project.lesson,
    _assetMetas: project.assetMetas,
    ...(project.lastExportHash ? { _lastExportHash: project.lastExportHash } : {}),
  };

  zip.file('project.json', JSON.stringify(payload, null, 2), {
    createFolders: false,
    compression: 'DEFLATE',
  });

  const mediaPaths = new Set<string>(
    collectAllCardMediaPaths(project.lesson.cards),
  );
  for (const relPath of Object.keys(assets)) {
    if (relPath.startsWith('media/')) {
      mediaPaths.add(relPath);
    }
  }

  for (const relPath of mediaPaths) {
    const stored = assets[relPath];
    if (!stored?.blob) continue;
    const isCompressedMedia = /\.(mp4|webp|jpg|jpeg|png)$/i.test(relPath);
    zip.file(relPath, stored.blob, {
      createFolders: false,
      compression: isCompressedMedia ? 'STORE' : 'DEFLATE',
    });

    if (stored.originalBlob) {
      zip.file(`originals/${relPath}`, stored.originalBlob, {
        createFolders: false,
        compression: 'STORE',
      });
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const fileName = `${project.lesson.id || 'bai-hoc'}_du_an.zip`;
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);

  return fileName;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);/);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function normalizeImportedLesson(lessonFields: Partial<ProjectJsonBackup>): {
  lesson: LessonContent;
  acceptableConvertedCount: number;
} {
  const baseLesson: LessonContent = {
    id: String(lessonFields.id || 'MM-NEW-001'),
    title: String(lessonFields.title || 'Bài học mới'),
    description: lessonFields.description,
    estimatedMinutes: lessonFields.estimatedMinutes,
    settings: {
      passScore: lessonFields.settings?.passScore ?? 80,
      shuffle: lessonFields.settings?.shuffle ?? true,
      freeNav: lessonFields.settings?.freeNav ?? false,
      mustWatchVideo: lessonFields.settings?.mustWatchVideo ?? true,
      maxPackageMB: lessonFields.settings?.maxPackageMB ?? 50,
      googleFormUrl: lessonFields.settings?.googleFormUrl,
      defaultFontSize: lessonFields.settings?.defaultFontSize,
      showOfflineNotice: lessonFields.settings?.showOfflineNotice,
    },
    theme: {
      primary: lessonFields.theme?.primary || '#C8102E',
      accent: lessonFields.theme?.accent || '#0068B8',
    },
    cards: lessonFields.cards ?? [],
    ...(typeof lessonFields.version === 'number' && lessonFields.version >= 1
      ? { version: Math.floor(lessonFields.version) }
      : {}),
    ...(lessonFields.exportedAt ? { exportedAt: lessonFields.exportedAt } : {}),
  };
  const bloomNormalized = normalizeLessonBloomLevels(baseLesson).lesson;
  const scenarioNormalized = normalizeLessonScenarioLevels(bloomNormalized);
  return {
    lesson: scenarioNormalized.lesson,
    acceptableConvertedCount: scenarioNormalized.acceptableConvertedCount,
  };
}

export async function importProjectFile(file: File): Promise<ImportProjectResult> {
  const isZip =
    file.name.toLowerCase().endsWith('.zip') ||
    file.type === 'application/zip' ||
    file.type === 'application/x-zip-compressed';

  if (isZip) {
    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(file);
    } catch {
      throw new Error('Không thể đọc tệp dự án .zip. Vui lòng kiểm tra lại.');
    }

    const projectEntry = zip.file('project.json') ?? zip.file('content.json');
    if (!projectEntry) {
      throw new Error('Tệp dự án .zip không chứa project.json.');
    }

    let parsed: ProjectJsonBackup;
    try {
      const jsonText = await projectEntry.async('string');
      parsed = JSON.parse(jsonText) as ProjectJsonBackup;
    } catch {
      throw new Error('Tệp project.json bên trong gói .zip không đúng định dạng.');
    }

    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.cards)) {
      throw new Error('Tệp project.json không chứa danh sách thẻ hợp lệ.');
    }

    const { _editorAssets, _assetMetas, _lastExportHash, ...lessonFields } = parsed;
    const { lesson, acceptableConvertedCount } = normalizeImportedLesson(lessonFields);
    const projectId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const assetMetas: Record<string, MediaAssetMeta> = {};
    const savedPaths = new Set<string>();

    const rawEntries = Object.values(zip.files).filter(
      (entry) =>
        !entry.dir &&
        entry.name !== 'project.json' &&
        entry.name !== 'content.json',
    );

    const originalBlobsByRelPath: Record<string, Blob> = {};
    const mediaEntries: JSZip.JSZipObject[] = [];

    for (const entry of rawEntries) {
      const normalizedName = entry.name.replace(/^\/+/, '');
      if (normalizedName.startsWith('assets/aistudio/')) continue;
      if (normalizedName.startsWith('originals/')) {
        const targetRelPath = normalizedName.slice('originals/'.length);
        if (targetRelPath) {
          originalBlobsByRelPath[targetRelPath] = await entry.async('blob');
        }
      } else {
        mediaEntries.push(entry);
      }
    }

    for (const entry of mediaEntries) {
      const relPath = entry.name.replace(/^\/+/, '');

      const rawBlob = await entry.async('blob');
      const inferredMime = inferMimeTypeFromPath(relPath);
      const mimeType =
        inferredMime !== 'application/octet-stream'
          ? inferredMime
          : rawBlob.type || inferredMime;
      const typedBlob =
        rawBlob.type === mimeType
          ? rawBlob
          : new Blob([rawBlob], { type: mimeType });

      const prevMeta = _assetMetas?.[relPath];
      const name = prevMeta?.name || relPath.split('/').pop() || relPath;

      const rawOriginalBlob = originalBlobsByRelPath[relPath];
      const originalMimeType =
        prevMeta?.originalMimeType ||
        (rawOriginalBlob?.type ? rawOriginalBlob.type : undefined);
      const originalBlob =
        rawOriginalBlob && originalMimeType && rawOriginalBlob.type !== originalMimeType
          ? new Blob([rawOriginalBlob], { type: originalMimeType })
          : rawOriginalBlob;

      assetMetas[relPath] = {
        relPath,
        name,
        mimeType,
        sizeBytes: typedBlob.size,
        durationSeconds: prevMeta?.durationSeconds,
        width: prevMeta?.width,
        height: prevMeta?.height,
        originalMimeType,
        originalName: prevMeta?.originalName,
        editParams: prevMeta?.editParams,
      };

      await saveProjectAsset(projectId, {
        relPath,
        name,
        mimeType,
        sizeBytes: typedBlob.size,
        durationSeconds: prevMeta?.durationSeconds,
        width: prevMeta?.width,
        height: prevMeta?.height,
        blob: typedBlob,
        originalBlob,
        originalMimeType,
        originalName: prevMeta?.originalName,
        editParams: prevMeta?.editParams,
      });
      savedPaths.add(relPath);
    }

    if (_editorAssets && typeof _editorAssets === 'object') {
      for (const [relPath, entry] of Object.entries(_editorAssets)) {
        if (savedPaths.has(relPath) || !entry?.dataUrl) continue;
        const blob = dataUrlToBlob(entry.dataUrl);
        assetMetas[relPath] = {
          relPath,
          name: entry.name || relPath.split('/').pop() || relPath,
          mimeType: entry.mimeType || blob.type,
          sizeBytes: blob.size,
        };
        await saveProjectAsset(projectId, {
          relPath,
          name: assetMetas[relPath].name,
          mimeType: assetMetas[relPath].mimeType,
          sizeBytes: blob.size,
          dataUrl: entry.dataUrl,
          blob,
        });
        savedPaths.add(relPath);
      }
    }

    const warnings = findMissingMediaWarnings(lesson.cards, savedPaths);
    if (acceptableConvertedCount > 0) {
      warnings.unshift(
        `Có ${acceptableConvertedCount} lựa chọn 'Chấp nhận được' đã chuyển thành Sai, vui lòng kiểm tra lại.`,
      );
    }
    const project: EditorProject = {
      projectId,
      lesson,
      assetMetas,
      updatedAt: Date.now(),
      ...(typeof _lastExportHash === 'string' && _lastExportHash
        ? { lastExportHash: _lastExportHash }
        : {}),
    };
    await saveProject(project);
    return { project, warnings };
  }

  // Legacy .json import
  let parsed: ProjectJsonBackup;
  try {
    const text = await file.text();
    parsed = JSON.parse(text) as ProjectJsonBackup;
  } catch {
    throw new Error('Tệp dự án không đúng định dạng .zip hoặc .json.');
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.cards)) {
    throw new Error('Tệp .json không chứa cấu trúc bài học hợp lệ (thiếu danh sách thẻ).');
  }

  const { _editorAssets, _assetMetas, _lastExportHash, ...lessonFields } = parsed;
  const { lesson, acceptableConvertedCount } = normalizeImportedLesson(lessonFields);
  const projectId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const assetMetas: Record<string, MediaAssetMeta> = {};
  const savedPaths = new Set<string>();

  if (_editorAssets && typeof _editorAssets === 'object') {
    for (const [relPath, entry] of Object.entries(_editorAssets)) {
      if (!entry?.dataUrl) continue;
      const blob = dataUrlToBlob(entry.dataUrl);
      const prevMeta = _assetMetas?.[relPath];
      assetMetas[relPath] = {
        relPath,
        name: entry.name || relPath.split('/').pop() || relPath,
        mimeType: entry.mimeType || blob.type,
        sizeBytes: blob.size,
        width: prevMeta?.width,
        height: prevMeta?.height,
      };
      await saveProjectAsset(projectId, {
        relPath,
        name: assetMetas[relPath].name,
        mimeType: assetMetas[relPath].mimeType,
        sizeBytes: blob.size,
        width: prevMeta?.width,
        height: prevMeta?.height,
        dataUrl: entry.dataUrl,
        blob,
      });
      savedPaths.add(relPath);
    }
  }

  const warnings = findMissingMediaWarnings(lesson.cards, savedPaths);
  if (acceptableConvertedCount > 0) {
    warnings.unshift(
      `Có ${acceptableConvertedCount} lựa chọn 'Chấp nhận được' đã chuyển thành Sai, vui lòng kiểm tra lại.`,
    );
  }
  const project: EditorProject = {
    projectId,
    lesson,
    assetMetas,
    updatedAt: Date.now(),
    ...(typeof _lastExportHash === 'string' && _lastExportHash
      ? { lastExportHash: _lastExportHash }
      : {}),
  };
  await saveProject(project);
  return { project, warnings };
}
