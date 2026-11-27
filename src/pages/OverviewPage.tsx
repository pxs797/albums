import { useEffect, useState } from 'react';
import { api } from '../api';
import { AlbumCard } from '../components/AlbumCard';
import type { Album } from '../types';

export function OverviewPage() {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api<{ albums: Album[] }>('/api/albums')
      .then((response) => {
        if (active) {
          setAlbums(response.albums);
          setError('');
        }
      })
      .catch((reason: Error) => active && setError(reason.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <div className="public-page">
      <header className="site-header page-width">
        <a className="brand" href="/" aria-label="光屿首页">
          <span>光屿</span>
          <small>ISLANDS OF LIGHT</small>
        </a>
        <span className="site-header__index">摄影档案 · INDEX</span>
      </header>

      <main className="page-width overview">
        <section className="overview__intro">
          <p className="eyebrow">A COLLECTION OF QUIET MOMENTS</p>
          <h1>把时间，<br /><em>留在光里。</em></h1>
          <div className="overview__meta">
            <span>照片集</span>
            <span>{String(albums.length).padStart(2, '0')} 组影像</span>
          </div>
        </section>

        {loading ? (
          <div className="page-status"><span className="loading-mark" />正在整理照片集</div>
        ) : error ? (
          <div className="page-status">
            <p>{error}</p>
            <button className="text-button" type="button" onClick={() => setAttempt((value) => value + 1)}>重新加载</button>
          </div>
        ) : albums.length === 0 ? (
          <div className="page-status page-status--empty">
            <span>光屿</span>
            <p>这里还没有照片集。</p>
          </div>
        ) : (
          <section className="album-grid" aria-label="全部照片集">
            {albums.map((album, index) => <AlbumCard key={album.id} album={album} index={index} />)}
          </section>
        )}
      </main>

      <footer className="site-footer page-width">
        <span>光屿 · 影像存档</span>
        <span>每一帧，都有回响。</span>
      </footer>
    </div>
  );
}
