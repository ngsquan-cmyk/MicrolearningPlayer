import { ImageEditParams } from '../types/lesson';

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

export interface ProcessedVideoResult {
  blob: Blob;
  sizeBytes: number;
  durationSeconds: number;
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

export async function inspectMp4Video(file: File): Promise<ProcessedVideoResult> {
  const nameLower = file.name.toLowerCase();
  const isMp4 = file.type === 'video/mp4' || nameLower.endsWith('.mp4');
  if (!isMp4) {
    throw new Error(
      'Chỉ chấp nhận tệp video định dạng MP4 (H.264 + AAC). Vui lòng chuyển đổi sang .mp4 trước khi tải lên.',
    );
  }

  const durationSeconds = await new Promise<number>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      URL.revokeObjectURL(url);
      resolve(dur);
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

  const normalizedBlob =
    file.type === 'video/mp4' ? file : new Blob([file], { type: 'video/mp4' });

  return {
    blob: normalizedBlob,
    sizeBytes: normalizedBlob.size,
    durationSeconds,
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
