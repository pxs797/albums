import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AlbumDetailPage } from './pages/AlbumDetailPage';
import { AdminAlbumPage } from './pages/AdminAlbumPage';
import { AdminOverviewPage } from './pages/AdminOverviewPage';
import { OverviewPage } from './pages/OverviewPage';

export default function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <Routes>
      <Route path="/" element={<OverviewPage />} />
      <Route path="/albums/:slug" element={<AlbumDetailPage />} />
      <Route path="/admin" element={<AdminOverviewPage />} />
      <Route path="/admin/albums/:id" element={<AdminAlbumPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
