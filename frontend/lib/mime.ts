/**
 * Browsers often report "" or application/octet-stream for images (especially on Windows).
 * Align with backend EXT_TO_MIME so presigned PUT/GET Content-Types match real files.
 */
const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  pjpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  pdf: 'application/pdf',
  csv: 'text/csv',
  txt: 'text/plain',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
};

function extensionFromName(name: string): string {
  const i = name.lastIndexOf('.');
  if (i < 0) return '';
  return name.slice(i + 1).toLowerCase().slice(0, 32);
}

export function inferMimeType(fileName: string, browserType: string): string {
  const raw = browserType?.trim() ?? '';
  const lower = raw.toLowerCase();
  if (!raw || lower === 'application/octet-stream') {
    const ext = extensionFromName(fileName);
    return EXT_TO_MIME[ext] ?? 'application/octet-stream';
  }
  return raw;
}

const IMAGE_EXT = new Set([
  'png',
  'jpg',
  'jpeg',
  'jfif',
  'gif',
  'webp',
  'bmp',
  'svg',
  'ico',
  'heic',
  'heif',
  'avif',
  'tif',
  'tiff',
]);

/** Grid/preview: trust mime or fall back to extension for legacy rows stored as octet-stream. */
export function isLikelyImage(file: { mimeType: string; originalName: string; extension?: string }): boolean {
  if (file.mimeType.startsWith('image/')) return true;
  const ext = (file.extension ?? extensionFromName(file.originalName)).toLowerCase();
  return IMAGE_EXT.has(ext);
}
