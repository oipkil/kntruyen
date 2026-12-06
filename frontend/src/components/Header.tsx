import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LogIn,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Search,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTheme, type ThemeMode } from '../hooks/useTheme';
import NotificationBell from './NotificationBell';

const THEME_LABELS: Record<ThemeMode, string> = {
  system: 'Giao diện: Theo thiết bị',
  light: 'Giao diện: Sáng',
  dark: 'Giao diện: Tối',
};

export default function Header() {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();
  const { theme, cycleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = query.trim();
    setMobileOpen(false);
    if (trimmed) {
      navigate(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/search');
    }
  };

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-purple-500/20 dark:bg-[#0F0E17]/90">
      <div className="h-[3px] w-full bg-gradient-to-r from-emerald-500 via-teal-400 to-purple-600" />
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-4 py-3 sm:px-8 md:gap-4 lg:gap-6 lg:px-12">
        <Link
          to="/"
          className="group flex shrink-0 items-center gap-2.5 text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white"
        >
          <img
            src="/logo.webp"
            alt="KNTruyen logo"
            width={36}
            height={36}
            className="h-9 w-9 rounded-lg object-cover ring-2 ring-emerald-500/80 shadow-xs transition-transform group-hover:-rotate-3"
          />
          <span className="font-display">KNTruyen</span>
        </Link>

        <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 md:flex">
          <Link to="/library" className="rounded-full px-3 py-1.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800">Tủ truyện</Link>
          <Link to="/ranking" className="rounded-full px-3 py-1.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800">Xếp hạng</Link>
        </nav>

        <form onSubmit={handleSearch} className="hidden max-w-lg flex-1 md:flex">
          <div className="relative w-full">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm truyện, tác giả (hỗ trợ không dấu)..."
              aria-label="Tìm truyện"
              className="w-full rounded-full border border-zinc-200 bg-zinc-100/80 py-1.5 pr-10 pl-4 text-sm text-zinc-900 placeholder:text-slate-500 transition focus:border-emerald-500 focus:bg-white focus-visible:ring-2 focus-visible:ring-emerald-500/70 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:border-emerald-500 dark:focus:bg-zinc-900"
            />
            <button
              type="submit"
              aria-label="Tìm kiếm"
              className="absolute inset-y-0 right-0 flex items-center pr-3.5 pl-2 text-slate-600 hover:text-emerald-600 dark:text-zinc-300 dark:hover:text-emerald-400"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>
        </form>

        <div className="flex items-center gap-2">
          <NotificationBell />
          <button
            type="button"
            onClick={cycleTheme}
            aria-label={THEME_LABELS[theme]}
            title={THEME_LABELS[theme]}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ThemeIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {theme === 'system' ? 'Hệ thống' : theme === 'light' ? 'Sáng' : 'Tối'}
            </span>
          </button>

          <div className="hidden items-center gap-2 md:flex">
            {isAuthenticated && user ? (
              <>
                {(user.role === 'ADMIN' || user.role === 'TRANSLATOR') && (
                  <Link
                    to={user.role === 'ADMIN' ? '/admin' : '/admin/stories'}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/25 dark:text-amber-300"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    {user.role === 'ADMIN' ? 'Quản trị' : 'Quản lý truyện'}
                  </Link>
                )}
                <span className="max-w-32 truncate text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                  {user.displayName}
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1 rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-bold text-zinc-950 shadow-sm transition hover:bg-emerald-400 active:scale-[0.98]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Đăng nhập</span>
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-zinc-200 p-1.5 text-zinc-700 hover:bg-zinc-100 md:hidden dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="space-y-3 border-t border-zinc-200 px-4 py-3 md:hidden dark:border-zinc-800">
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm truyện, tác giả..."
              aria-label="Tìm truyện trên di động"
              className="min-h-[44px] w-full rounded-full border border-zinc-200 bg-zinc-100 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-slate-500 focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/70 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-400"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-emerald-500 px-5 py-2 text-xs font-bold text-zinc-950"
            >
              Tìm
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <Link to="/library" onClick={() => setMobileOpen(false)} className="inline-flex min-h-[44px] items-center rounded-full border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 dark:border-zinc-800 dark:text-zinc-200">Tủ truyện</Link>
            <Link to="/ranking" onClick={() => setMobileOpen(false)} className="inline-flex min-h-[44px] items-center rounded-full border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 dark:border-zinc-800 dark:text-zinc-200">Xếp hạng</Link>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {isAuthenticated && user ? (
              <>
                <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                  {user.displayName}
                </span>
                <div className="flex items-center gap-2">
                  {(user.role === 'ADMIN' || user.role === 'TRANSLATOR') && (
                    <Link
                      to={user.role === 'ADMIN' ? '/admin' : '/admin/stories'}
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300"
                    >
                      <Shield className="h-3.5 w-3.5" />
                      {user.role === 'ADMIN' ? 'Quản trị' : 'Quản lý truyện'}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      setMobileOpen(false);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:text-zinc-200"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Đăng xuất
                  </button>
                </div>
              </>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-emerald-500 px-5 py-2 text-xs font-bold text-zinc-950"
              >
                <LogIn className="h-3.5 w-3.5" />
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
