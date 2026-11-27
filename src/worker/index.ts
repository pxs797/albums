import { hasAccessIdentity } from './access';
import type { Env } from './env';
import { HttpError, json, parseTitle, photoUrl, readJson, requiredString } from './http';
import { createUploadUrl, deleteObjects } from './r2';
import { isCompleteOrder, MAX_PHOTO_SIZE, slugify, validatePhotoUpload } from './validation';
import type { AdminAlbum, AdminPhoto, Album, Photo } from '../types';

interface AlbumRow {
  id: string;
  title: string;
  slug: string;
  cover_photo_id: string | null;
  sort_order: number;
  cover_object_key: string | null;
}

interface PhotoRow {
  id: string;
  album_id: string;
  object_key: string;
  sort_order: number;
}

const albumSelect = `
  SELECT a.id, a.title, a.slug, a.cover_photo_id, a.sort_order,
    COALESCE(cover.object_key, fallback.object_key) AS cover_object_key
  FROM albums a
  LEFT JOIN photos cover ON cover.id = a.cover_photo_id AND cover.album_id = a.id
  LEFT JOIN photos fallback ON fallback.id = (
    SELECT p.id FROM photos p
    WHERE p.album_id = a.id
    ORDER BY p.sort_order ASC, p.id ASC
    LIMIT 1
  )
`;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/api/admin')) {
        if (!(await hasAccessIdentity(request, env))) {
          return json({ error: '需要有效的 Cloudflare Access 身份。' }, 401);
        }
        return await routeAdmin(request, env, url.pathname);
      }
      if (url.pathname.startsWith('/api/')) {
        return await routePublic(request, env, url.pathname);
      }
      if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
        if (!(await hasAccessIdentity(request, env))) {
          return json({ error: '请通过 Cloudflare Access 进入管理后台。' }, 401);
        }
      }
      return env.ASSETS.fetch(request);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error(error);
      return json({ error: '服务器暂时无法处理请求。' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

async function routePublic(request: Request, env: Env, path: string): Promise<Response> {
  if (request.method !== 'GET') throw new HttpError(405, '公开接口仅支持读取。');
  if (path === '/api/albums') {
    const rows = await allAlbums(env);
    return json({ albums: rows.map((row) => publicAlbum(env, row)) });
  }

  const albumMatch = path.match(/^\/api\/albums\/([^/]+)$/);
  if (albumMatch) {
    const row = await albumBySlug(env, decodeSegment(albumMatch[1]));
    if (!row) throw new HttpError(404, '照片集不存在。');
    return json({ album: publicAlbum(env, row) });
  }

  const photosMatch = path.match(/^\/api\/albums\/([^/]+)\/photos$/);
  if (photosMatch) {
    const row = await albumBySlug(env, decodeSegment(photosMatch[1]));
    if (!row) throw new HttpError(404, '照片集不存在。');
    const photos = await photosForAlbum(env, row.id);
    return json({ photos: photos.map((photo) => publicPhoto(env, photo)) });
  }
  throw new HttpError(404, '接口不存在。');
}

async function routeAdmin(request: Request, env: Env, path: string): Promise<Response> {
  if (path === '/api/admin/albums') {
    if (request.method === 'GET') {
      const rows = await allAlbums(env);
      return json({ albums: rows.map((row) => adminAlbum(env, row)) });
    }
    if (request.method === 'POST') return createAlbum(request, env);
  }

  if (path === '/api/admin/albums/order' && request.method === 'PATCH') {
    return reorderAlbums(request, env);
  }

  const albumMatch = path.match(/^\/api\/admin\/albums\/([^/]+)$/);
  if (albumMatch) {
    const id = decodeSegment(albumMatch[1]);
    if (request.method === 'GET') {
      const row = await albumById(env, id);
      if (!row) throw new HttpError(404, '照片集不存在。');
      return json({ album: adminAlbum(env, row) });
    }
    if (request.method === 'PATCH') return updateAlbum(request, env, id);
    if (request.method === 'DELETE') return deleteAlbum(env, id);
  }

  const photosMatch = path.match(/^\/api\/admin\/albums\/([^/]+)\/photos$/);
  if (photosMatch && request.method === 'GET') {
    const id = decodeSegment(photosMatch[1]);
    if (!(await albumById(env, id))) throw new HttpError(404, '照片集不存在。');
    const photos = await photosForAlbum(env, id);
    return json({ photos: photos.map((photo) => adminPhoto(env, photo)) });
  }

  const uploadMatch = path.match(/^\/api\/admin\/albums\/([^/]+)\/photos\/upload$/);
  if (uploadMatch && request.method === 'POST') {
    return authorizeUpload(request, env, decodeSegment(uploadMatch[1]));
  }

  const confirmMatch = path.match(/^\/api\/admin\/albums\/([^/]+)\/photos\/confirm$/);
  if (confirmMatch && request.method === 'POST') {
    return confirmUpload(request, env, decodeSegment(confirmMatch[1]));
  }

  const orderMatch = path.match(/^\/api\/admin\/albums\/([^/]+)\/photos\/order$/);
  if (orderMatch && request.method === 'PATCH') {
    return reorderPhotos(request, env, decodeSegment(orderMatch[1]));
  }

  const photoMatch = path.match(/^\/api\/admin\/photos\/([^/]+)$/);
  if (photoMatch && request.method === 'DELETE') {
    return deletePhoto(env, decodeSegment(photoMatch[1]));
  }
  throw new HttpError(404, '管理接口不存在或不支持该方法。');
}

async function createAlbum(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const title = parseTitle(body.title);
  const id = crypto.randomUUID();
  const slug = `${slugify(title)}-${id.slice(0, 8)}`;
  const sortOrder = await nextAlbumOrder(env);
  await env.DB.prepare(
    'INSERT INTO albums (id, title, slug, cover_photo_id, sort_order) VALUES (?, ?, ?, NULL, ?)',
  )
    .bind(id, title, slug, sortOrder)
    .run();
  return json(
    {
      album: {
        id,
        title,
        slug,
        coverPhotoId: null,
        coverUrl: null,
        sortOrder,
      } satisfies AdminAlbum,
    },
    201,
  );
}

async function updateAlbum(request: Request, env: Env, id: string): Promise<Response> {
  const current = await albumById(env, id);
  if (!current) throw new HttpError(404, '照片集不存在。');
  const body = await readJson(request);
  const hasTitle = Object.prototype.hasOwnProperty.call(body, 'title');
  const hasCover = Object.prototype.hasOwnProperty.call(body, 'coverPhotoId');
  if (!hasTitle && !hasCover) throw new HttpError(400, '没有需要更新的字段。');

  const title = hasTitle ? parseTitle(body.title) : current.title;
  let coverPhotoId = current.cover_photo_id;
  if (hasCover) {
    if (body.coverPhotoId !== null && typeof body.coverPhotoId !== 'string') {
      throw new HttpError(400, '封面照片 ID 无效。');
    }
    coverPhotoId = body.coverPhotoId as string | null;
    if (coverPhotoId) {
      const photo = await env.DB.prepare('SELECT id FROM photos WHERE id = ? AND album_id = ?')
        .bind(coverPhotoId, id)
        .first();
      if (!photo) throw new HttpError(400, '封面照片不属于该照片集。');
    }
  }
  await env.DB.prepare('UPDATE albums SET title = ?, cover_photo_id = ? WHERE id = ?')
    .bind(title, coverPhotoId, id)
    .run();
  const updated = await albumById(env, id);
  return json({ album: adminAlbum(env, updated!) });
}

async function deleteAlbum(env: Env, id: string): Promise<Response> {
  if (!(await albumById(env, id))) throw new HttpError(404, '照片集不存在。');
  const result = await env.DB.prepare('SELECT object_key FROM photos WHERE album_id = ?')
    .bind(id)
    .all<{ object_key: string }>();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM photos WHERE album_id = ?').bind(id),
    env.DB.prepare('DELETE FROM albums WHERE id = ?').bind(id),
  ]);
  await deleteObjects(env, (result.results ?? []).map((row) => row.object_key));
  return json({ ok: true });
}

async function authorizeUpload(request: Request, env: Env, albumId: string): Promise<Response> {
  if (!(await albumById(env, albumId))) throw new HttpError(404, '照片集不存在。');
  const body = await readJson(request);
  const validation = validatePhotoUpload(body.contentType, body.size);
  if (!validation.ok) throw new HttpError(validation.status, validation.message);
  const photoId = crypto.randomUUID();
  const objectKey = `photos/${albumId}/${photoId}.${validation.extension}`;
  const uploadUrl = await createUploadUrl(env, objectKey, (body.contentType as string).toLowerCase());
  return json({ photoId, objectKey, uploadUrl, expiresIn: 600 });
}

async function confirmUpload(request: Request, env: Env, albumId: string): Promise<Response> {
  if (!(await albumById(env, albumId))) throw new HttpError(404, '照片集不存在。');
  const body = await readJson(request);
  const photoId = requiredString(body.photoId, '照片 ID');
  const objectKey = requiredString(body.objectKey, 'R2 Object Key');
  const validKey = ['jpg', 'png', 'webp'].some(
    (extension) => objectKey === `photos/${albumId}/${photoId}.${extension}`,
  );
  if (!validKey) throw new HttpError(400, 'R2 Object Key 与目标照片集不匹配。');

  const existing = await env.DB.prepare('SELECT id, album_id, object_key, sort_order FROM photos WHERE id = ?')
    .bind(photoId)
    .first<PhotoRow>();
  if (existing) {
    if (existing.album_id !== albumId || existing.object_key !== objectKey) {
      throw new HttpError(409, '照片 ID 已被使用。');
    }
    return json({ photo: adminPhoto(env, existing) });
  }

  const object = await env.PHOTOS.head(objectKey);
  if (!object) throw new HttpError(404, 'R2 中未找到已上传文件，请重新上传。');
  if (object.size <= 0 || object.size > MAX_PHOTO_SIZE) {
    throw new HttpError(400, 'R2 文件大小不符合上传限制。');
  }
  const order = await env.DB.prepare(
    'SELECT COALESCE(MAX(sort_order) + 1, 0) AS next_order FROM photos WHERE album_id = ?',
  )
    .bind(albumId)
    .first<{ next_order: number }>();
  const sortOrder = order?.next_order ?? 0;
  await env.DB.prepare(
    'INSERT INTO photos (id, album_id, object_key, sort_order) VALUES (?, ?, ?, ?)',
  )
    .bind(photoId, albumId, objectKey, sortOrder)
    .run();
  return json(
    { photo: adminPhoto(env, { id: photoId, album_id: albumId, object_key: objectKey, sort_order: sortOrder }) },
    201,
  );
}

async function deletePhoto(env: Env, id: string): Promise<Response> {
  const photo = await env.DB.prepare('SELECT id, album_id, object_key, sort_order FROM photos WHERE id = ?')
    .bind(id)
    .first<PhotoRow>();
  if (!photo) throw new HttpError(404, '照片不存在。');
  const album = await env.DB.prepare('SELECT cover_photo_id FROM albums WHERE id = ?')
    .bind(photo.album_id)
    .first<{ cover_photo_id: string | null }>();
  const statements = [env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(id)];
  if (album?.cover_photo_id === id) {
    const nextCover = await env.DB.prepare(
      'SELECT id FROM photos WHERE album_id = ? AND id != ? ORDER BY sort_order ASC, id ASC LIMIT 1',
    )
      .bind(photo.album_id, id)
      .first<{ id: string }>();
    statements.push(
      env.DB.prepare('UPDATE albums SET cover_photo_id = ? WHERE id = ?').bind(
        nextCover?.id ?? null,
        photo.album_id,
      ),
    );
  }
  await env.DB.batch(statements);
  await env.PHOTOS.delete(photo.object_key);
  return json({ ok: true });
}

async function reorderAlbums(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const existing = await env.DB.prepare('SELECT id FROM albums').all<{ id: string }>();
  const existingIds = (existing.results ?? []).map((row) => row.id);
  if (!isCompleteOrder(body.ids, existingIds)) {
    throw new HttpError(400, '排序必须包含全部且仅包含现有照片集 ID。');
  }
  await env.DB.batch(
    body.ids.map((id, index) =>
      env.DB.prepare('UPDATE albums SET sort_order = ? WHERE id = ?').bind(index, id),
    ),
  );
  return json({ ok: true });
}

async function reorderPhotos(request: Request, env: Env, albumId: string): Promise<Response> {
  if (!(await albumById(env, albumId))) throw new HttpError(404, '照片集不存在。');
  const body = await readJson(request);
  const existing = await env.DB.prepare('SELECT id FROM photos WHERE album_id = ?')
    .bind(albumId)
    .all<{ id: string }>();
  const existingIds = (existing.results ?? []).map((row) => row.id);
  if (!isCompleteOrder(body.ids, existingIds)) {
    throw new HttpError(400, '排序必须包含该照片集的全部照片，且不能包含其他照片。');
  }
  await env.DB.batch(
    body.ids.map((id, index) =>
      env.DB.prepare('UPDATE photos SET sort_order = ? WHERE id = ? AND album_id = ?').bind(
        index,
        id,
        albumId,
      ),
    ),
  );
  return json({ ok: true });
}

async function allAlbums(env: Env): Promise<AlbumRow[]> {
  const result = await env.DB.prepare(`${albumSelect} ORDER BY a.sort_order ASC, a.id ASC`).all<AlbumRow>();
  return result.results ?? [];
}

function albumById(env: Env, id: string): Promise<AlbumRow | null> {
  return env.DB.prepare(`${albumSelect} WHERE a.id = ?`).bind(id).first<AlbumRow>();
}

function albumBySlug(env: Env, slug: string): Promise<AlbumRow | null> {
  return env.DB.prepare(`${albumSelect} WHERE a.slug = ?`).bind(slug).first<AlbumRow>();
}

async function photosForAlbum(env: Env, albumId: string): Promise<PhotoRow[]> {
  const result = await env.DB.prepare(
    'SELECT id, album_id, object_key, sort_order FROM photos WHERE album_id = ? ORDER BY sort_order ASC, id ASC',
  )
    .bind(albumId)
    .all<PhotoRow>();
  return result.results ?? [];
}

async function nextAlbumOrder(env: Env): Promise<number> {
  const row = await env.DB.prepare(
    'SELECT COALESCE(MAX(sort_order) + 1, 0) AS next_order FROM albums',
  ).first<{ next_order: number }>();
  return row?.next_order ?? 0;
}

function publicAlbum(env: Env, row: AlbumRow): Album {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    coverUrl: row.cover_object_key ? photoUrl(env, row.cover_object_key) : null,
  };
}

function adminAlbum(env: Env, row: AlbumRow): AdminAlbum {
  return {
    ...publicAlbum(env, row),
    coverPhotoId: row.cover_photo_id,
    sortOrder: row.sort_order,
  };
}

function publicPhoto(env: Env, row: PhotoRow): Photo {
  return { id: row.id, url: photoUrl(env, row.object_key), sortOrder: row.sort_order };
}

function adminPhoto(env: Env, row: PhotoRow): AdminPhoto {
  return { id: row.id, url: photoUrl(env, row.object_key), objectKey: row.object_key, sortOrder: row.sort_order };
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    throw new HttpError(400, 'URL 参数无效。');
  }
}
