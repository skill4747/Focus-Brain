import type { QuestionMediaItem } from '@/types/domain';

/** Rules for question images, mirrored by the bucket settings and the database. */
export const MEDIA_BUCKET = 'question-media';
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' } as const;
export type AcceptedImageType = keyof typeof ACCEPTED_IMAGE_TYPES;
export const ACCEPT_ATTRIBUTE = Object.keys(ACCEPTED_IMAGE_TYPES).join(',');

/**
 * Detects the real image type from the first bytes of the file, so a renamed
 * file (e.g. an SVG or HTML page called "x.png") is refused.
 */
export function sniffImageType(bytes: Uint8Array): AcceptedImageType | null {
  const at = (i: number) => bytes[i];
  if (bytes.length >= 8 && at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47 && at(4) === 0x0d && at(5) === 0x0a && at(6) === 0x1a && at(7) === 0x0a) return 'image/png';
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return 'image/jpeg';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

/** Size check before upload; the type is checked from the content with sniffImageType. */
export function checkImageSize(size: number): string | null {
  if (size <= 0) return 'The file is empty.';
  if (size > MAX_IMAGE_BYTES) return `The image is ${formatBytes(size)}; the limit is ${formatBytes(MAX_IMAGE_BYTES)}. Please export a smaller version.`;
  return null;
}

/** Storage key for a new upload: "<yyyy>/<mm>/<uuid>.<ext>" (no user-supplied text). */
export function mediaStoragePath(type: AcceptedImageType, id: string, now = new Date()): string {
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${now.getUTCFullYear()}/${mm}/${id.toLowerCase()}.${ACCEPTED_IMAGE_TYPES[type]}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
}

/** Image types the database accepts, as a readable list. */
export const ACCEPTED_LABEL = 'PNG, JPEG or WebP';

export const stemFigures = (items: QuestionMediaItem[] | undefined) => (items ?? []).filter((i) => i.placement === 'stem');
export const explanationFigures = (items: QuestionMediaItem[] | undefined) => (items ?? []).filter((i) => i.placement === 'explanation');
