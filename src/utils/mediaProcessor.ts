import { ImageEditParams, VideoOrientation } from '../types/lesson';

export interface ProcessedImageResult {
  blob: Blob;
  dataUrl: string;
  sizeBytes: number;
  width: number;
  height: number;
  mimeType: string;
  ext: 'webp' | 'jpg';
  warningOver500KB: boolean;
}

export interface VideoOrientationMeta {
  width: number;
  height: number;
  orientation: VideoOrientation;
  aspectRatio: string;
}

export interface ProcessedVideoResult {
  blob: Blob;
  sizeBytes: number;
  durationSeconds: number;
  width: number;
  height: number;
  orientation?: VideoOrientation;
  aspectRatio?: string;
  warningOver30MB: boolean;
}

export const DEFAULT_IMAGE_EDIT: ImageEditParams = {
  rotation: 0,
  flipH: false,
  flipV: false,
  crop: undefined,
  aspect: 'free',
};

const MAX_IMAGE_WIDTH = 1280;
const PREVIEW_MAX_WIDTH = 860;
const IMAGE_WARN_BYTES = 500 * 1024;
const VIDEO_WARN_BYTES = 30 * 1024 * 1024;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu ảnh.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(
        new Error(
          'Không thể đọc tệp ảnh này. Vui lòng chọn ảnh PNG, JPG hoặc WebP.',
        ),
      );
    };
    img.src = url;
  });
}

function drawTransformedToCanvas(
  img: HTMLImageElement,
  edit: ImageEditParams,
  maxWidth: number,
  applyCrop: boolean,
): HTMLCanvasElement {
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  const isRotatedOdd = edit.rotation === 90 || edit.rotation === 270;
  const rotW = isRotatedOdd ? origH : origW;
  const rotH = isRotatedOdd ? origW : origH;

  const crop =
    applyCrop && edit.crop
      ? {
          x: Math.max(0, Math.min(0.95, edit.crop.x)),
          y: Math.max(0, Math.min(0.95, edit.crop.y)),
          width: Math.max(0.05, Math.min(1 - edit.crop.x, edit.crop.width)),
          height: Math.max(0.05, Math.min(1 - edit.crop.y, edit.crop.height)),
        }
      : { x: 0, y: 0, width: 1, height: 1 };

  const cropX = rotW * crop.x;
  const cropY = rotH * crop.y;
  const cropW = Math.max(1, rotW * crop.width);
  const cropH = Math.max(1, rotH * crop.height);

  const scale = cropW > maxWidth ? maxWidth / cropW : 1;
  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý nén ảnh.');
  }

  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-cropX, -cropY);
  ctx.translate(rotW / 2, rotH / 2);
  ctx.scale(edit.flipH ? -1 : 1, edit.flipV ? -1 : 1);
  ctx.rotate((edit.rotation * Math.PI) / 180);
  ctx.drawImage(img, -origW / 2, -origH / 2, origW, origH);
  ctx.restore();

  return canvas;
}

async function encodeCanvasToWebP(
  canvas: HTMLCanvasElement,
): Promise<ProcessedImageResult> {
  const encode = (mime: string, quality: number): Promise<Blob | null> =>
    new Promise((resolve) => canvas.toBlob(resolve, mime, quality));

  let blob = await encode('image/webp', 0.82);
  let mimeType = 'image/webp';
  let ext: 'webp' | 'jpg' = 'webp';

  if (!blob || blob.type !== 'image/webp') {
    blob = await encode('image/jpeg', 0.82);
    mimeType = 'image/jpeg';
    ext = 'jpg';
  }

  if (!blob) {
    throw new Error('Không thể nén ảnh. Vui lòng thử ảnh khác.');
  }

  if (blob.size > IMAGE_WARN_BYTES) {
    const smaller = await encode(mimeType, 0.68);
    if (smaller && smaller.size < blob.size) {
      blob = smaller;
    }
  }

  const dataUrl = await blobToDataUrl(blob);

  return {
    blob,
    dataUrl,
    sizeBytes: blob.size,
    width: canvas.width,
    height: canvas.height,
    mimeType,
    ext,
    warningOver500KB: blob.size > IMAGE_WARN_BYTES,
  };
}

export async function compressImageToMax1280(
  file: File,
): Promise<ProcessedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP).');
  }

  const img = await loadImageElement(file);
  const canvas = drawTransformedToCanvas(
    img,
    DEFAULT_IMAGE_EDIT,
    MAX_IMAGE_WIDTH,
    false,
  );
  return encodeCanvasToWebP(canvas);
}

export async function renderEditedImageToWebP(
  originalBlob: Blob,
  edit: ImageEditParams,
): Promise<ProcessedImageResult> {
  const img = await loadImageElement(originalBlob);
  const canvas = drawTransformedToCanvas(img, edit, MAX_IMAGE_WIDTH, true);
  return encodeCanvasToWebP(canvas);
}

export async function renderImagePreviewBlob(
  originalBlob: Blob,
  edit: ImageEditParams,
  includeCrop = true,
): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await loadImageElement(originalBlob);
  const canvas = drawTransformedToCanvas(
    img,
    edit,
    PREVIEW_MAX_WIDTH,
    includeCrop,
  );
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.88),
  );
  if (!blob) {
    throw new Error('Không thể tạo bản xem trước ảnh.');
  }
  return { blob, width: canvas.width, height: canvas.height };
}

const COMMON_VIDEO_RATIOS: Array<{ label: string; value: number }> = [
  { label: '16:9', value: 16 / 9 },
  { label: '9:16', value: 9 / 16 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:4', value: 3 / 4 },
  { label: '1:1', value: 1 },
  { label: '21:9', value: 21 / 9 },
  { label: '16:10', value: 16 / 10 },
  { label: '10:16', value: 10 / 16 },
  { label: '3:2', value: 3 / 2 },
  { label: '2:3', value: 2 / 3 },
  { label: '4:5', value: 4 / 5 },
  { label: '5:4', value: 5 / 4 },
];

function gcdInt(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function computeVideoOrientationMeta(
  width?: number,
  height?: number,
): VideoOrientationMeta | null {
  if (
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }

  const w = Math.round(width);
  const h = Math.round(height);
  const ratio = w / h;

  const orientation: VideoOrientation =
    w > h ? 'landscape' : h > w ? 'portrait' : 'square';

  let aspectRatio = '';
  let bestDiff = Infinity;
  for (const preset of COMMON_VIDEO_RATIOS) {
    const diff = Math.abs(ratio - preset.value) / preset.value;
    if (diff < 0.035 && diff < bestDiff) {
      bestDiff = diff;
      aspectRatio = preset.label;
    }
  }

  if (!aspectRatio) {
    const divisor = gcdInt(w, h);
    const rw = w / divisor;
    const rh = h / divisor;
    if (rw <= 32 && rh <= 32) {
      aspectRatio = `${rw}:${rh}`;
    } else if (ratio >= 1) {
      aspectRatio = `${Number(ratio.toFixed(2))}:1`;
    } else {
      aspectRatio = `1:${Number((1 / ratio).toFixed(2))}`;
    }
  }

  return { width: w, height: h, orientation, aspectRatio };
}

export function formatVideoOrientationLabel(input: {
  width?: number;
  height?: number;
  orientation?: VideoOrientation;
  aspectRatio?: string;
}): string | null {
  const computed = computeVideoOrientationMeta(input.width, input.height);
  const orientation = computed?.orientation ?? input.orientation;
  if (!orientation) return null;
  const ratio =
    computed?.aspectRatio ??
    input.aspectRatio ??
    (orientation === 'landscape'
      ? '16:9'
      : orientation === 'portrait'
        ? '9:16'
        : '1:1');

  if (orientation === 'landscape') {
    return `Video ngang ${ratio} – học viên có thể xoay ngang để xem`;
  }
  if (orientation === 'portrait') {
    return `Video dọc ${ratio}`;
  }
  return `Video vuông ${ratio}`;
}

export async function inspectMp4Video(file: File): Promise<ProcessedVideoResult> {
  const nameLower = file.name.toLowerCase();
  const isMp4 = file.type === 'video/mp4' || nameLower.endsWith('.mp4');
  if (!isMp4) {
    throw new Error(
      'Chỉ chấp nhận tệp video định dạng MP4 (H.264 + AAC). Vui lòng chuyển đổi sang .mp4 trước khi tải lên.',
    );
  }

  const videoInfo = await new Promise<{
    durationSeconds: number;
    width: number;
    height: number;
  }>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      const w = Number.isFinite(video.videoWidth) ? video.videoWidth : 0;
      const h = Number.isFinite(video.videoHeight) ? video.videoHeight : 0;
      URL.revokeObjectURL(url);
      resolve({ durationSeconds: dur, width: w, height: h });
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(
        new Error(
          'Không thể đọc thông tin video MP4 này. Hãy kiểm tra tệp có dùng chuẩn H.264 + AAC hay không.',
        ),
      );
    };
    video.src = url;
  });

  const orientationMeta = computeVideoOrientationMeta(
    videoInfo.width,
    videoInfo.height,
  );

  const normalizedBlob =
    file.type === 'video/mp4' ? file : new Blob([file], { type: 'video/mp4' });

  return {
    blob: normalizedBlob,
    sizeBytes: normalizedBlob.size,
    durationSeconds: videoInfo.durationSeconds,
    width: videoInfo.width,
    height: videoInfo.height,
    orientation: orientationMeta?.orientation,
    aspectRatio: orientationMeta?.aspectRatio,
    warningOver30MB: normalizedBlob.size > VIDEO_WARN_BYTES,
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDurationShort(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
