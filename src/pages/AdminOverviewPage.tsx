import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { AdminLayout } from '../components/AdminLayout';
import { PhotoUploader } from '../components/PhotoUploader';
import { SortableAlbumList } from '../components/SortableAlbumList';
import type { AdminAlbum } from '../types';

export function AdminOverviewPage() {
  const [albums, setAlbums] = useState<AdminAlbum[]>([]);
  const [savedOrder, setSavedOrder] = useState('');
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showUploader, setShowUploader] = useState(false);
  const navigate = useNavigate();
  const currentOrder = albums.map((album) => album.id).join(',');
  const dirty = currentOrder !== savedOrder;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api<{ albums: AdminAlbum[] }>('/api/admin/albums');
      setAlbums(response.albums);
      setSavedOrder(response.albums.map((album) => album.id).join(','));
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法加载照片集。');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const move = (index: number, direction: -1 | 1) => {
    setAlbums((current) => {
      const next = [...current];
      const [album] = next.splice(index, 1);
      next.splice(index + direction, 0, album);
      return next;
    });
  };

  const saveOrder = async () => {
    setSaving(true);
    try {
      await api('/api/admin/albums/order', {
        method: 'PATCH',
        body: JSON.stringify({ ids: albums.map((album) => album.id) }),
      });
      setSavedOrder(currentOrder);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '排序保存失败。');
    } finally {
      setSaving(false);
    }
  };

  const createAlbum = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const response = await api<{ album: AdminAlbum }>('/api/admin/albums', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim() }),
      });
      navigate(`/admin/albums/${response.album.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '创建照片集失败。');
      setSaving(false);
    }
  };

  return (
    <AdminLayout>
      <div className="admin-titlebar">
        <div>
          <p className="eyebrow">COLLECTIONS</p>
          <h1>照片集</h1>
          <p>调整展示顺序，或进入照片集管理照片与封面。</p>
        </div>
        <button type="button" className="button button--primary" onClick={() => setShowUploader(true)}>上传照片</button>
      </div>

      <section className="admin-create">
        <form onSubmit={createAlbum}>
          <label htmlFor="new-album-title">新建空照片集</label>
          <div>
            <input id="new-album-title" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="输入照片集标题" />
            <button type="submit" className="button button--secondary" disabled={!title.trim() || saving}>创建</button>
          </div>
        </form>
      </section>

      {error && <div className="admin-error" role="alert">{error}<button type="button" onClick={() => setError('')}>×</button></div>}

      <div className="admin-section-heading">
        <span>{albums.length} 个照片集</span>
        {dirty && <span className="unsaved-indicator">顺序尚未保存</span>}
        <button type="button" className="button button--primary button--small" disabled={!dirty || saving} onClick={saveOrder}>
          {saving ? '保存中…' : '保存顺序'}
        </button>
      </div>

      {loading ? (
        <div className="admin-empty"><span className="loading-mark" />正在加载</div>
      ) : albums.length === 0 ? (
        <div className="admin-empty"><p>还没有照片集，请先创建或直接上传照片。</p></div>
      ) : (
        <SortableAlbumList
          albums={albums}
          onMove={move}
          onRename={async (id, nextTitle) => {
            try {
              const response = await api<{ album: AdminAlbum }>(`/api/admin/albums/${id}`, {
                method: 'PATCH', body: JSON.stringify({ title: nextTitle }),
              });
              setAlbums((current) => current.map((album) => album.id === id ? response.album : album));
            } catch (reason) {
              setError(reason instanceof Error ? reason.message : '标题保存失败。');
              throw reason;
            }
          }}
          onDelete={async (album) => {
            if (!window.confirm(`确定删除“${album.title}”吗？其中的照片记录和 R2 文件也会删除，此操作无法撤销。`)) return;
            try {
              await api(`/api/admin/albums/${album.id}`, { method: 'DELETE' });
              await load();
            } catch (reason) {
              setError(reason instanceof Error ? reason.message : '删除失败。');
            }
          }}
        />
      )}

      {showUploader && (
        <PhotoUploader
          albums={albums}
          onClose={() => setShowUploader(false)}
          onComplete={(albumId) => navigate(`/admin/albums/${albumId}`)}
        />
      )}
    </AdminLayout>
  );
}
