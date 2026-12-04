import { Outlet } from 'react-router-dom';
import Header from './Header';

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-zinc-900 transition-colors dark:bg-[#141414] dark:text-zinc-100">
      <Header />
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
        <Outlet />
      </main>
      <footer className="border-t border-zinc-200/80 bg-white/60 py-6 text-center text-xs text-zinc-500 dark:border-white/10 dark:bg-[#141414] dark:text-zinc-400">
        <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-8 lg:px-12">
          <span className="font-display font-bold text-zinc-800 dark:text-emerald-400">
            KNTruyen
          </span>
          <span>Nền tảng đọc Webtoon cuộn dọc tốc độ cao</span>
        </div>
      </footer>
    </div>
  );
}
