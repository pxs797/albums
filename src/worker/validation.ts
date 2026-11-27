export const MAX_PHOTO_SIZE = 25 * 1024 * 1024;

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export type UploadValidation =
  | { ok: true; extension: string }
  | { ok: false; status: number; message: string };

export function validatePhotoUpload(contentType: unknown, size: unknown): UploadValidation {
  if (typeof contentType !== 'string' || !extensions[contentType.toLowerCase()]) {
    return {
      ok: false,
      status: 415,
      message: '仅支持 JPEG、PNG、WebP；HEIC 请先转换为上述格式。',
    };
  }
  if (!Number.isInteger(size) || (size as number) <= 0) {
    return { ok: false, status: 400, message: '照片大小无效。' };
  }
  if ((size as number) > MAX_PHOTO_SIZE) {
    return { ok: false, status: 413, message: '单张照片不能超过 25 MB。' };
  }
  return { ok: true, extension: extensions[contentType.toLowerCase()] };
}

export function isCompleteOrder(ids: unknown, existingIds: string[]): ids is string[] {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) return false;
  if (ids.length !== existingIds.length || new Set(ids).size !== ids.length) return false;
  const existing = new Set(existingIds);
  return ids.every((id) => existing.has(id));
}

export function slugify(title: string): string {
  const slug = title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'album';
}
