import type { AdminPhoto } from '../types';

interface SortablePhotoListProps {
  photos: AdminPhoto[];
  coverPhotoId: string | null;
  onMove: (index: number, direction: -1 | 1) => void;
  onCover: (id: string) => void;
  onDelete: (photo: AdminPhoto) => void;
}

export function SortablePhotoList({ photos, coverPhotoId, onMove, onCover, onDelete }: SortablePhotoListProps) {
  return (
    <div className="admin-photo-grid">
      {photos.map((photo, index) => (
        <article className="admin-photo-card" key={photo.id}>
          <div className="admin-photo-card__image">
            <img src={photo.url} alt={`第 ${index + 1} 张照片`} loading="lazy" />
            {coverPhotoId === photo.id && <span className="cover-badge">当前封面</span>}
          </div>
          <div className="admin-photo-card__meta">
            <span>{String(index + 1).padStart(2, '0')}</span>
            <div className="order-controls">
              <button type="button" disabled={index === 0} onClick={() => onMove(index, -1)} aria-label={`上移第 ${index + 1} 张照片`}>↑</button>
              <button type="button" disabled={index === photos.length - 1} onClick={() => onMove(index, 1)} aria-label={`下移第 ${index + 1} 张照片`}>↓</button>
            </div>
          </div>
          <div className="admin-photo-card__actions">
            <button type="button" disabled={coverPhotoId === photo.id} onClick={() => onCover(photo.id)}>
              {coverPhotoId === photo.id ? '已设为封面' : '设为封面'}
            </button>
            <button type="button" className="danger-link" onClick={() => onDelete(photo)}>删除</button>
          </div>
        </article>
      ))}
    </div>
  );
}
