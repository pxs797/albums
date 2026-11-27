import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { AdminLayout } from '../components/AdminLayout';
import { PhotoUploader } from '../components/PhotoUploader';
import { SortablePhotoList } from '../components/SortablePhotoList';
import type { AdminAlbum, AdminPhoto } from '../types';

export function AdminAlbumPage() {
  const { id = '' } = useParams();
  const [album, setAlbum] = useState<AdminAlbum | null>(null);
  const [photos, setPhotos] = useState<AdminPhoto[]>([]);
  const [savedOrder, setSavedOrder] = useState('');
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showUploader, setShowUploader] = useState(false);
  const currentOrder = photos.map((photo) => photo.id).join(',');
  const dirty = currentOrder !== savedOrder;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [albumResponse, photosResponse] = await Promise.all([
        api<{ album: AdminAlbum }>(`/api/admin/albums/${id}`),
        api<{ photos: AdminPhoto[] }>(`/api/admin/albums/${id}/photos`),
      ]);
      setAlbum(albumResponse.album);
      setTitle(albumResponse.album.title);
      setPhotos(photosResponse.photos);
      setSavedOrder(photosResponse.photos.map((photo) => photo.id).join(','));
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法加载照片集。');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const move = (index: number, direction: -1 | 1) => {
    setPhotos((current) => {
      const next = [...current];
      const [photo] = next.splice(index, 1);
      next.splice(index + direction, 0, photo);
      return next;
    });
  };

  const saveTitle = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!album || !title.trim() || title.trim() === album.title) return;
    setSaving(true);
    try {
      const response = await api<{ album: AdminAlbum }>(`/api/admin/albums/${album.id}`, {
        method: 'PATCH', body: JSON.stringify({ title: title.trim() }),
      });
      setAlbum(response.album);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '标题保存失败。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout>
      <Link to="/admin" className="admin-back">← 返回照片集列表</Link>
      {loading ? (
        <div className="admin-empty"><span className="loading-mark" />正在加载</div>
      ) : !album ? (
        <div className="admin-empty"><p>{error || '照片集不存在。'}</p></div>
      ) : (
        <>
          <div className="admin-titlebar admin-titlebar--album">
            <div>
              <p className="eyebrow">ALBUM EDITOR</p>
              <form className="admin-title-form" onSubmit={saveTitle}>
                <input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} aria-label="照片集标题" />
                {title.trim() !== album.title && <button type="submit" className="button button--small" disabled={!title.trim() || saving}>保存标题</button>}
              </form>
              <p>{photos.length} 张照片 · <Link to={`/albums/${album.slug}`}>查看公开页面 ↗</Link></p>
            </div>
            <button type="button" className="button button--primary" onClick={() => setShowUploader(true)}>上传到此照片集</button>
          </div>

          {error && <div className="admin-error" role="alert">{error}<button type="button" onClick={() => setError('')}>×</button></div>}

          <div className="admin-section-heading">
            <span>照片顺序</span>
            {dirty && <span className="unsaved-indicator">顺序尚未保存</span>}
            <button
              type="button"
              className="button button--primary button--small"
              disabled={!dirty || saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await api(`/api/admin/albums/${album.id}/photos/order`, {
                    method: 'PATCH', body: JSON.stringify({ ids: photos.map((photo) => photo.id) }),
                  });
                  setSavedOrder(currentOrder);
                  setError('');
                } catch (reason) {
                  setError(reason instanceof Error ? reason.message : '排序保存失败。');
                } finally {
                  setSaving(false);
                }
              }}
            >{saving ? '保存中…' : '保存顺序'}</button>
          </div>

          {photos.length === 0 ? (
            <div className="admin-empty"><p>还没有照片，点击“上传到此照片集”开始。</p></div>
          ) : (
            <SortablePhotoList
              photos={photos}
              coverPhotoId={album.coverPhotoId}
              onMove={move}
              onCover={async (photoId) => {
                try {
                  const response = await api<{ album: AdminAlbum }>(`/api/admin/albums/${album.id}`, {
                    method: 'PATCH', body: JSON.stringify({ coverPhotoId: photoId }),
                  });
                  setAlbum(response.album);
                  setError('');
                } catch (reason) {
                  setError(reason instanceof Error ? reason.message : '封面保存失败。');
                }
              }}
              onDelete={async (photo) => {
                if (!window.confirm('确定删除这张照片吗？R2 文件也会删除。')) return;
                try {
                  await api(`/api/admin/photos/${photo.id}`, { method: 'DELETE' });
                  await load();
                } catch (reason) {
                  setError(reason instanceof Error ? reason.message : '删除失败。');
                }
              }}
            />
          )}

          {showUploader && (
            <PhotoUploader
              albums={[album]}
              fixedAlbumId={album.id}
              onClose={() => setShowUploader(false)}
              onComplete={() => {
                setShowUploader(false);
                void load();
              }}
            />
          )}
        </>
      )}
    </AdminLayout>
  );
}
