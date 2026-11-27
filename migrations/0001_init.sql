CREATE TABLE albums (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  cover_photo_id TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  album_id TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE CASCADE
);

CREATE INDEX idx_albums_sort_order ON albums(sort_order);
CREATE INDEX idx_photos_album_sort_order ON photos(album_id, sort_order);
