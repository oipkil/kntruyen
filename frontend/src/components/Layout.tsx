import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BookMarked, Home, Search, Trophy } from 'lucide-react';
import Header from './Header';

const MOBILE_NAV_ITEMS = [
  { to: '/', label: 'Trang chủ', icon: Home, end: true },
  { to: '/search', label: 'Tìm kiếm', icon: Search, end: false },
  { to: '/library', label: 'Tủ truyện', icon: BookMarked, end: false },
  { to: '/ranking', label: 'Xếp hạng', icon: Trophy, end: false },
] as const;

export default function Layout() {
  const location = useLocation();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-zinc-900 transition-colors dark:bg-[#0F0E17] dark:text-zinc-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-emerald-500 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-zinc-950 focus:shadow-lg"
      >
        Bỏ qua điều hướng, tới nội dung chính
      </a>
      <Header />
      <main
        id="main-content"
        className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-8 sm:py-8 lg:px-12"
      >
        <div key={location.pathname} className="animate-page-enter">
          <Outlet />
        </div>
      </main>
      <footer className="border-t border-slate-200/80 bg-white/70 pt-6 pb-20 text-center text-xs text-slate-600 md:pb-5 dark:border-purple-500/15 dark:bg-[#0F0E17] dark:text-zinc-300">
        <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-8 lg:px-12">
          <span className="font-display font-bold text-zinc-800 dark:text-emerald-400">
            KNTruyen
          </span>
          <span>Nền tảng đọc Webtoon cuộn dọc tốc độ cao</span>
        </div>
      </footer>

      <nav
        aria-label="Điều hướng di động"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200/90 bg-white/95 backdrop-blur-md md:hidden dark:border-purple-500/20 dark:bg-[#0F0E17]/95"
      >
        {MOBILE_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-semibold transition ${
                isActive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`
            }
          >
            <Icon className="h-5 w-5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
