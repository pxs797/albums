import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AdminAlbum } from '../types';

interface SortableAlbumListProps {
  albums: AdminAlbum[];
  onMove: (index: number, direction: -1 | 1) => void;
  onRename: (id: string, title: string) => Promise<void>;
  onDelete: (album: AdminAlbum) => void;
}

export function SortableAlbumList({ albums, onMove, onRename, onDelete }: SortableAlbumListProps) {
  return (
    <div className="admin-album-list">
      {albums.map((album, index) => (
        <AlbumRow
          key={album.id}
          album={album}
          index={index}
          count={albums.length}
          onMove={onMove}
          onRename={onRename}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}

function AlbumRow({ album, index, count, onMove, onRename, onDelete }: {
  album: AdminAlbum;
  index: number;
  count: number;
  onMove: SortableAlbumListProps['onMove'];
  onRename: SortableAlbumListProps['onRename'];
  onDelete: SortableAlbumListProps['onDelete'];
}) {
  const [title, setTitle] = useState(album.title);
  const [saving, setSaving] = useState(false);

  useEffect(() => setTitle(album.title), [album.title]);

  const saveTitle = async () => {
    if (!title.trim() || title.trim() === album.title) return;
    setSaving(true);
    try {
      await onRename(album.id, title.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="admin-album-row">
      <span className="admin-order-number">{String(index + 1).padStart(2, '0')}</span>
      <Link to={`/admin/albums/${album.id}`} className="admin-album-row__cover">
        {album.coverUrl ? <img src={album.coverUrl} alt="" /> : <span>暂无<br />照片</span>}
      </Link>
      <div className="admin-album-row__content">
        <div className="admin-album-row__title">
          <input value={title} onChange={(event) => setTitle(event.target.value)} aria-label={`照片集 ${index + 1} 标题`} maxLength={120} />
          {title.trim() !== album.title && (
            <button type="button" className="button button--small" disabled={!title.trim() || saving} onClick={saveTitle}>
              {saving ? '保存中' : '保存标题'}
            </button>
          )}
        </div>
        <Link to={`/admin/albums/${album.id}`}>管理照片与封面 →</Link>
      </div>
      <div className="order-controls" aria-label={`调整 ${album.title} 顺序`}>
        <button type="button" disabled={index === 0} onClick={() => onMove(index, -1)} aria-label="上移">↑</button>
        <button type="button" disabled={index === count - 1} onClick={() => onMove(index, 1)} aria-label="下移">↓</button>
      </div>
      <button type="button" className="danger-link" onClick={() => onDelete(album)}>删除</button>
    </article>
  );
}
