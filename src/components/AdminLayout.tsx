import { Link } from 'react-router-dom';

export function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin-page">
      <header className="admin-header">
        <Link to="/admin" className="admin-brand">
          <span>光屿</span>
          <small>照片集管理</small>
        </Link>
        <nav aria-label="管理导航">
          <Link to="/admin">照片集</Link>
          <Link to="/" className="admin-header__public">查看公开网站 ↗</Link>
        </nav>
      </header>
      <main className="admin-main">{children}</main>
    </div>
  );
}
