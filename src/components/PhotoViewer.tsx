import { useEffect, useRef } from 'react';
import type { Photo } from '../types';

interface PhotoViewerProps {
  photos: Photo[];
  currentId: string;
  albumTitle: string;
  onChange: (id: string) => void;
  onClose: () => void;
}

export function PhotoViewer({ photos, currentId, albumTitle, onChange, onClose }: PhotoViewerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const currentIndex = photos.findIndex((photo) => photo.id === currentId);
  const current = photos[currentIndex];

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.documentElement.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  useEffect(() => {
    if (!current) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft' && currentIndex > 0) onChange(photos[currentIndex - 1].id);
      if (event.key === 'ArrowRight' && currentIndex < photos.length - 1) onChange(photos[currentIndex + 1].id);
      if (event.key !== 'Tab') return;
      const controls = Array.from(
        rootRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [href], [tabindex="0"]') ?? [],
      );
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [current, currentIndex, photos, onChange, onClose]);

  if (!current) return null;
  const previous = photos[currentIndex - 1];
  const next = photos[currentIndex + 1];

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={`${albumTitle}大图浏览`} ref={rootRef}>
      <div className="viewer__topbar">
        <LinkBack onClose={onClose} />
        <span className="viewer__count">
          {String(currentIndex + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')}
        </span>
        <button type="button" className="viewer__close" onClick={onClose} ref={closeRef} aria-label="关闭大图">
          ×
        </button>
      </div>

      <div
        className="viewer__stage"
        onPointerDown={(event) => {
          pointerStart.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={(event) => {
          const start = pointerStart.current;
          pointerStart.current = null;
          if (!start) return;
          const deltaX = event.clientX - start.x;
          const deltaY = event.clientY - start.y;
          if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY)) {
            if (deltaX > 0 && previous) onChange(previous.id);
            if (deltaX < 0 && next) onChange(next.id);
          }
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <img key={current.id} src={current.url} alt={`${albumTitle}，第 ${currentIndex + 1} 张照片`} draggable="false" />
      </div>

      <button type="button" className="viewer__arrow viewer__arrow--previous" disabled={!previous} onClick={() => previous && onChange(previous.id)} aria-label="上一张">
        ←
      </button>
      <button type="button" className="viewer__arrow viewer__arrow--next" disabled={!next} onClick={() => next && onChange(next.id)} aria-label="下一张">
        →
      </button>

      <div className="viewer__bottom">
        <span>{albumTitle}</span>
        <div className="viewer__mobile-nav">
          <button type="button" disabled={!previous} onClick={() => previous && onChange(previous.id)}>上一张</button>
          <button type="button" disabled={!next} onClick={() => next && onChange(next.id)}>下一张</button>
        </div>
        <small>左右滑动切换 · 点击空白处关闭</small>
      </div>
    </div>
  );
}

function LinkBack({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className="viewer__back" onClick={onClose}>
      <span aria-hidden="true">←</span> 返回照片集
    </button>
  );
}
