import { useState } from 'react';
import { api } from '../api';
import type { AdminAlbum, UploadAuthorization } from '../types';

const MAX_SIZE = 25 * 1024 * 1024;
const mimeByExtension: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
};

type UploadStatus = 'pending' | 'uploading' | 'done' | 'error';
interface UploadItem {
  id: string;
  file: File;
  progress: number;
  status: UploadStatus;
  error?: string;
}

interface PhotoUploaderProps {
  albums: AdminAlbum[];
  fixedAlbumId?: string;
  onClose: () => void;
  onComplete: (albumId: string) => void;
}

export function PhotoUploader({ albums, fixedAlbumId, onClose, onComplete }: PhotoUploaderProps) {
  const [mode, setMode] = useState<'new' | 'existing'>(fixedAlbumId || albums.length ? 'existing' : 'new');
  const [selectedAlbumId, setSelectedAlbumId] = useState(fixedAlbumId ?? albums[0]?.id ?? '');
  const [targetAlbumId, setTargetAlbumId] = useState(fixedAlbumId ?? '');
  const [title, setTitle] = useState('');
  const [items, setItems] = useState<UploadItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const locked = uploading || items.some((item) => item.status !== 'pending');

  const updateItem = (id: string, update: Partial<UploadItem>) => {
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...update } : item));
  };

  const chooseFiles = (files: File[]) => {
    const accepted: UploadItem[] = [];
    const rejected: string[] = [];
    for (const file of files) {
      const type = getContentType(file);
      if (!type) {
        rejected.push(`${file.name}：仅支持 JPEG、PNG、WebP，HEIC 请先转换格式`);
      } else if (file.size <= 0 || file.size > MAX_SIZE) {
        rejected.push(`${file.name}：文件为空或超过 25 MB`);
      } else {
        accepted.push({ id: crypto.randomUUID(), file, progress: 0, status: 'pending' });
      }
    }
    setItems((current) => [...current, ...accepted]);
    setError(rejected.join('\n'));
  };

  const resolveAlbum = async (): Promise<string> => {
    if (targetAlbumId) return targetAlbumId;
    if (mode === 'new') {
      if (!title.trim()) throw new Error('请输入新照片集标题。');
      const response = await api<{ album: AdminAlbum }>('/api/admin/albums', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim() }),
      });
      setTargetAlbumId(response.album.id);
      return response.album.id;
    }
    if (!selectedAlbumId) throw new Error('请选择要上传到的照片集。');
    setTargetAlbumId(selectedAlbumId);
    return selectedAlbumId;
  };

  const uploadOne = async (item: UploadItem, albumId: string): Promise<boolean> => {
    try {
      updateItem(item.id, { status: 'uploading', progress: 0, error: undefined });
      const contentType = getContentType(item.file)!;
      const authorization = await api<UploadAuthorization>(`/api/admin/albums/${albumId}/photos/upload`, {
        method: 'POST',
        body: JSON.stringify({ contentType, size: item.file.size }),
      });
      await putFile(item, authorization, contentType, updateItem);
      await api(`/api/admin/albums/${albumId}/photos/confirm`, {
        method: 'POST',
        body: JSON.stringify({ photoId: authorization.photoId, objectKey: authorization.objectKey }),
      });
      updateItem(item.id, { status: 'done', progress: 100 });
      return true;
    } catch (reason) {
      updateItem(item.id, {
        status: 'error',
        error: reason instanceof Error ? reason.message : '上传失败，请重试。',
      });
      return false;
    }
  };

  const uploadAll = async () => {
    setError('');
    setUploading(true);
    try {
      const albumId = await resolveAlbum();
      const pending = items.filter((item) => item.status === 'pending' || item.status === 'error');
      const results = await Promise.all(pending.map((item) => uploadOne(item, albumId)));
      if (results.length && results.every(Boolean)) onComplete(albumId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '上传失败，请重试。');
    } finally {
      setUploading(false);
    }
  };

  const retry = async (item: UploadItem) => {
    if (!targetAlbumId) return;
    setUploading(true);
    const succeeded = await uploadOne(item, targetAlbumId);
    setUploading(false);
    if (succeeded && items.every((other) => other.id === item.id || other.status === 'done')) {
      onComplete(targetAlbumId);
    }
  };

  const close = () => {
    if (targetAlbumId && items.some((item) => item.status === 'done')) onComplete(targetAlbumId);
    else onClose();
  };

  return (
    <div className="modal-backdrop">
      <section className="upload-modal" role="dialog" aria-modal="true" aria-labelledby="upload-title">
        <div className="modal-heading">
          <div>
            <p className="eyebrow">DIRECT TO R2</p>
            <h2 id="upload-title">上传照片</h2>
          </div>
          <button type="button" className="modal-close" disabled={uploading} onClick={close} aria-label="关闭上传">×</button>
        </div>

        {!fixedAlbumId && (
          <div className="upload-destination">
            <div className="segmented-control" aria-label="上传目标类型">
              <button type="button" className={mode === 'existing' ? 'is-active' : ''} disabled={locked || !albums.length} onClick={() => setMode('existing')}>选择已有照片集</button>
              <button type="button" className={mode === 'new' ? 'is-active' : ''} disabled={locked} onClick={() => setMode('new')}>新建照片集</button>
            </div>
            {mode === 'existing' ? (
              <label className="field">
                <span>上传到</span>
                <select value={selectedAlbumId} disabled={locked} onChange={(event) => setSelectedAlbumId(event.target.value)}>
                  {albums.map((album) => <option value={album.id} key={album.id}>{album.title}</option>)}
                </select>
              </label>
            ) : (
              <label className="field">
                <span>新照片集标题</span>
                <input value={title} disabled={locked} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="例如：山间夏日" />
              </label>
            )}
          </div>
        )}

        <label className={`file-drop${uploading ? ' is-disabled' : ''}`}>
          <input
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            disabled={uploading}
            onChange={(event) => {
              chooseFiles(Array.from(event.target.files ?? []));
              event.target.value = '';
            }}
          />
          <span className="file-drop__plus">＋</span>
          <strong>选择一张照片或多张照片</strong>
          <small>JPEG、PNG、WebP · 单张不超过 25 MB · 暂不支持 HEIC</small>
        </label>

        {error && <p className="form-error upload-error">{error}</p>}

        {items.length > 0 && (
          <div className="upload-list">
            {items.map((item) => (
              <div className="upload-item" key={item.id}>
                <div className="upload-item__heading">
                  <span title={item.file.name}>{item.file.name}</span>
                  <small>{statusText(item)}</small>
                </div>
                <progress max="100" value={item.progress} aria-label={`${item.file.name} 上传进度`} />
                {item.error && <p className="form-error">{item.error}</p>}
                <div className="upload-item__footer">
                  <small>{formatSize(item.file.size)}</small>
                  {item.status === 'error' && targetAlbumId && (
                    <button type="button" className="text-button" disabled={uploading} onClick={() => retry(item)}>单独重试</button>
                  )}
                  {item.status === 'pending' && !uploading && (
                    <button type="button" className="text-button" onClick={() => setItems((current) => current.filter((other) => other.id !== item.id))}>移除</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="button button--quiet" disabled={uploading} onClick={close}>取消</button>
          <button
            type="button"
            className="button button--primary"
            disabled={uploading || !items.some((item) => item.status === 'pending' || item.status === 'error')}
            onClick={uploadAll}
          >
            {uploading ? '正在上传…' : '开始上传'}
          </button>
        </div>
      </section>
    </div>
  );
}

function getContentType(file: File): string | null {
  const type = file.type.toLowerCase();
  if (['image/jpeg', 'image/png', 'image/webp'].includes(type)) return type;
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return mimeByExtension[extension] ?? null;
}

async function putFile(
  item: UploadItem,
  authorization: UploadAuthorization,
  contentType: string,
  updateItem: (id: string, update: Partial<UploadItem>) => void,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', authorization.uploadUrl);
    request.setRequestHeader('Content-Type', contentType);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) updateItem(item.id, { progress: Math.round((event.loaded / event.total) * 95) });
    };
    request.onload = () => request.status >= 200 && request.status < 300
      ? resolve()
      : reject(new Error(`R2 上传失败（${request.status}），请检查 CORS 配置。`));
    request.onerror = () => reject(new Error('无法连接 R2，请检查网络与 Bucket CORS 配置。'));
    request.onabort = () => reject(new Error('上传已取消。'));
    request.send(item.file);
  });
}

function statusText(item: UploadItem): string {
  if (item.status === 'done') return '已完成';
  if (item.status === 'uploading') return item.progress >= 95 ? '正在确认' : `${item.progress}%`;
  if (item.status === 'error') return '失败';
  return '等待上传';
}

function formatSize(size: number): string {
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}
