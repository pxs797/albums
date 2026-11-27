import { Link } from 'react-router-dom';
import type { Album } from '../types';

export function AlbumCard({ album, index }: { album: Album; index: number }) {
  return (
    <article className="album-card" style={{ '--delay': `${Math.min(index, 8) * 70}ms` } as React.CSSProperties}>
      <Link to={`/albums/${encodeURIComponent(album.slug)}`} aria-label={`打开照片集：${album.title}`}>
        <div className="album-card__image">
          {album.coverUrl ? (
            <img src={album.coverUrl} alt={`${album.title}封面`} loading={index < 3 ? 'eager' : 'lazy'} decoding="async" />
          ) : (
            <div className="album-card__placeholder">
              <span>光屿</span>
              <small>等待第一张照片</small>
            </div>
          )}
          <span className="album-card__number">{String(index + 1).padStart(2, '0')}</span>
        </div>
        <div className="album-card__caption">
          <h2>{album.title}</h2>
          <span aria-hidden="true">↗</span>
        </div>
      </Link>
    </article>
  );
}
