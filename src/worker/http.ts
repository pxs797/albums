import type { Env } from './env';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body as Record<string, unknown>;
  } catch {
    throw new HttpError(400, '请求正文必须是有效的 JSON 对象。');
  }
}

export function parseTitle(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, '照片集标题不能为空。');
  }
  const title = value.trim();
  if (title.length > 120) throw new HttpError(400, '照片集标题不能超过 120 个字符。');
  return title;
}

export function photoUrl(env: Env, objectKey: string): string {
  const base = env.PHOTO_BASE_URL.replace(/\/+$/, '');
  const path = objectKey.split('/').map(encodeURIComponent).join('/');
  return `${base}/${path}`;
}

export function requiredString(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value) {
    throw new HttpError(400, `${name} 不能为空。`);
  }
  return value;
}
