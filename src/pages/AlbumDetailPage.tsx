import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { PhotoGrid } from '../components/PhotoGrid';
import { PhotoViewer } from '../components/PhotoViewer';
import type { Album, Photo } from '../types';

export function AlbumDetailPage() {
  const { slug = '' } = useParams();
  const [album, setAlbum] = useState<Album | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const openedInternally = useRef(false);
  const photoId = searchParams.get('photo');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api<{ album: Album }>(`/api/albums/${encodeURIComponent(slug)}`),
      api<{ photos: Photo[] }>(`/api/albums/${encodeURIComponent(slug)}/photos`),
    ])
      .then(([albumResponse, photosResponse]) => {
        if (!active) return;
        setAlbum(albumResponse.album);
        setPhotos(photosResponse.photos);
        setError('');
      })
      .catch((reason: Error) => active && setError(reason.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!album) return;
    const previous = document.title;
    document.title = `${album.title} · 光屿`;
    return () => {
      document.title = previous;
    };
  }, [album]);

  const closeViewer = () => {
    if (openedInternally.current) {
      openedInternally.current = false;
      navigate(-1);
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  return (
    <div className="public-page">
      <header className="site-header page-width">
        <Link className="brand" to="/" aria-label="返回照片集 Overview">
          <span>光屿</span>
          <small>ISLANDS OF LIGHT</small>
        </Link>
        <Link className="back-link" to="/"><span aria-hidden="true">←</span> 全部照片集</Link>
      </header>

      <main className="page-width album-detail">
        {loading ? (
          <div className="page-status"><span className="loading-mark" />正在展开照片集</div>
        ) : error || !album ? (
          <div className="page-status">
            <p>{error || '照片集不存在。'}</p>
            <Link className="text-button" to="/">返回 Overview</Link>
          </div>
        ) : (
          <>
            <section className="album-detail__intro">
              <p className="eyebrow">PHOTOGRAPHIC COLLECTION</p>
              <h1>{album.title}</h1>
              <p>{String(photos.length).padStart(2, '0')} 张照片</p>
            </section>
            {photos.length ? (
              <PhotoGrid
                photos={photos}
                albumTitle={album.title}
                onOpen={(id) => {
                  openedInternally.current = true;
                  setSearchParams({ photo: id });
                }}
              />
            ) : (
              <div className="page-status page-status--empty"><p>这组照片集还是空的。</p></div>
            )}
            <div className="album-detail__end">
              <span>FIN</span>
              <Link to="/">返回全部照片集</Link>
            </div>
          </>
        )}
      </main>

      {album && photoId && (
        <PhotoViewer
          photos={photos}
          currentId={photoId}
          albumTitle={album.title}
          onChange={(id) => setSearchParams({ photo: id }, { replace: true })}
          onClose={closeViewer}
        />
      )}
    </div>
  );
}
