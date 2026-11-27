import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { Photo } from '../types';

interface PhotoGridProps {
  photos: Photo[];
  albumTitle: string;
  onOpen: (id: string) => void;
}

type Breakpoint = 'wide' | 'mid' | 'narrow';
const patterns: Record<Breakpoint, number[]> = {
  wide: [2, 3, 2, 1, 3, 2, 3, 2, 3],
  mid: [2, 3, 2, 2, 3],
  narrow: [2, 1, 2, 2, 1],
};

function getBreakpoint(): Breakpoint {
  if (window.innerWidth >= 1100) return 'wide';
  if (window.innerWidth >= 640) return 'mid';
  return 'narrow';
}

export function PhotoGrid({ photos, albumTitle, onOpen }: PhotoGridProps) {
  const [breakpoint, setBreakpoint] = useState<Breakpoint>(getBreakpoint);
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState<Set<string>>(new Set());

  useEffect(() => {
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setBreakpoint(getBreakpoint()), 150);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const rows = useMemo(() => {
    const result: Array<Array<{ photo: Photo; index: number }>> = [];
    let cursor = 0;
    let rowIndex = 0;
    while (cursor < photos.length) {
      const pattern = patterns[breakpoint];
      const count = pattern[rowIndex % pattern.length];
      result.push(
        photos.slice(cursor, cursor + count).map((photo, offset) => ({ photo, index: cursor + offset })),
      );
      cursor += count;
      rowIndex += 1;
    }
    return result;
  }, [photos, breakpoint]);

  return (
    <div className="photo-grid">
      {rows.map((row, rowIndex) => (
        <div className={`photo-row${row.length === 1 ? ' photo-row--solo' : ''}`} key={rowIndex}>
          {row.map(({ photo, index }) => {
            const ratio = ratios[photo.id] ?? 1.5;
            return (
              <button
                type="button"
                className={`photo-tile${loaded.has(photo.id) ? ' is-loaded' : ''}`}
                style={{ '--ratio': ratio } as CSSProperties}
                key={photo.id}
                onClick={() => onOpen(photo.id)}
                aria-label={`查看第 ${index + 1} 张照片`}
              >
                <img
                  src={photo.url}
                  alt={`${albumTitle}，第 ${index + 1} 张照片`}
                  loading={index < 3 ? 'eager' : 'lazy'}
                  decoding="async"
                  onLoad={(event) => {
                    const image = event.currentTarget;
                    const nextRatio = image.naturalWidth / image.naturalHeight;
                    setRatios((current) => ({ ...current, [photo.id]: nextRatio }));
                    setLoaded((current) => new Set(current).add(photo.id));
                  }}
                />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
