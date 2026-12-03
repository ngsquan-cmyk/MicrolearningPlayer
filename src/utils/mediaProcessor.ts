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

const MAX_IMAGE_WIDTH = 1280;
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

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Không thể đọc tệp ảnh này. Vui lòng chọn ảnh PNG, JPG hoặc WebP.'));
    };
    img.src = url;
  });
}

export async function compressImageToMax1280(
  file: File,
): Promise<ProcessedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP).');
  }

  const img = await loadImageElement(file);
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  const scale = origW > MAX_IMAGE_WIDTH ? MAX_IMAGE_WIDTH / origW : 1;
  const targetW = Math.max(1, Math.round(origW * scale));
  const targetH = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý nén ảnh.');
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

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

  // If still > 500 KB, try one more gentle quality step at 0.68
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
    width: targetW,
    height: targetH,
    mimeType,
    ext,
    warningOver500KB: blob.size > IMAGE_WARN_BYTES,
  };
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
