export interface Album {
  id: string;
  title: string;
  slug: string;
  coverUrl: string | null;
}

export interface AdminAlbum extends Album {
  coverPhotoId: string | null;
  sortOrder: number;
}

export interface Photo {
  id: string;
  url: string;
  sortOrder: number;
}

export interface AdminPhoto extends Photo {
  objectKey: string;
}

export interface UploadAuthorization {
  photoId: string;
  objectKey: string;
  uploadUrl: string;
  expiresIn: number;
}
