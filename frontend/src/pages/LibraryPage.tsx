import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Bookmark, Clock, Play } from 'lucide-react';
import { useBookmarks } from '../hooks/useBookmarks';
import { useReadingHistory } from '../hooks/useReadingHistory';
import type { BookmarkDto } from '../types/api';

export default function LibraryPage() {
  const [searchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'history' ? 'history' : 'bookmarks';

  const { bookmarks, isLoading } = useBookmarks();
  const { history, getStoryHistory } = useReadingHistory();
  const historyItems = history.filter((item) => item.story?.slug);

  const hasNew = (item: BookmarkDto): boolean => {
    if (typeof item.hasNewChapter === 'boolean' && item.hasNewChapter) {
      return true;
    }
    const lastChapterAt = item.story.lastChapterAt;
    const storyHistory = getStoryHistory(item.storyId);
    if (!lastChapterAt || !storyHistory) {
      return false;
    }
    return new Date(lastChapterAt).getTime() > new Date(storyHistory.updatedAt).getTime();
  };

  return (
    <div className="space-y-5">
      <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
        <Bookmark className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
        <span>Tủ truyện</span>
      </h1>

      <nav
        aria-label="Phân loại tủ truyện"
        className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 pb-3 dark:border-purple-500/20"
      >
        <Link
          to="/library"
          aria-current={activeTab === 'bookmarks' ? 'page' : undefined}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'bookmarks'
              ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-500/15 dark:text-emerald-300'
              : 'border-slate-200 bg-white text-slate-700 hover:border-purple-500/50 hover:bg-purple-500/10 dark:border-purple-500/20 dark:bg-[#181624] dark:text-zinc-300 dark:hover:border-purple-400/50'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>Đang theo dõi</span>
        </Link>

        <Link
          to="/library?tab=history"
          aria-current={activeTab === 'history' ? 'page' : undefined}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'history'
              ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-500/15 dark:text-emerald-300'
              : 'border-slate-200 bg-white text-slate-700 hover:border-purple-500/50 hover:bg-purple-500/10 dark:border-purple-500/20 dark:bg-[#181624] dark:text-zinc-300 dark:hover:border-purple-400/50'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          <span>Lịch sử đọc</span>
          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-[#221F33] dark:text-zinc-300">
            {historyItems.length}
          </span>
        </Link>
      </nav>

      {activeTab === 'history' ? (
        historyItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500 dark:border-purple-500/20 dark:text-zinc-400">
            <p>Bạn chưa có lịch sử đọc nào.</p>
            <Link
              to="/search"
              className="mt-2 inline-block font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              Khám phá kho truyện
            </Link>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {historyItems.map((item) => {
              const chapterHref = `/stories/${item.story?.slug}/chapters/${item.lastChapterNumber}`;
              const progress = Math.min(100, Math.max(0, item.scrollPercent));
              return (
                <li
                  key={item.storyId}
                  className="group flex items-center gap-3 rounded-xl border border-slate-200/90 bg-white p-2.5 shadow-xs transition hover:border-purple-500/50 dark:border-purple-500/15 dark:bg-[#181624] dark:hover:border-purple-400/60"
                >
                  <Link
                    to={`/stories/${item.story?.slug}`}
                    className="h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-[#221F33]"
                  >
                    {item.story?.coverUrl ? (
                      <img
                        src={item.story.coverUrl}
                        alt={item.story.title}
                        width={56}
                        height={80}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-zinc-400">
                        <BookOpen className="h-5 w-5" />
                      </div>
                    )}
                  </Link>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Link
                      to={`/stories/${item.story?.slug}`}
                      className="block truncate font-display text-sm font-bold text-zinc-900 group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400"
                    >
                      {item.story?.title ?? 'Truyện đang đọc'}
                    </Link>

                    <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                      <span>Chương {item.lastChapterNumber}</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {Math.round(item.scrollPercent)}%
                      </span>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-[#221F33]">
                      <div
                        className="h-full rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    <Link
                      to={chapterHref}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500 hover:text-zinc-950 dark:text-emerald-300 dark:hover:bg-emerald-500 dark:hover:text-zinc-950"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Đọc tiếp</span>
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      ) : isLoading && bookmarks.length === 0 ? (
        <div className="h-24 animate-pulse rounded-xl bg-zinc-200 dark:bg-[#221F33]" />
      ) : bookmarks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500 dark:border-purple-500/20 dark:text-zinc-400">
          <p>Tủ truyện của bạn đang trống.</p>
          <Link
            to="/search"
            className="mt-2 inline-block font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
          >
            Khám phá kho truyện
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {bookmarks.map((item) => {
            const latest = item.story.latestChapters?.[0];
            return (
              <li key={item.storyId}>
                <Link
                  to={`/stories/${item.story.slug}`}
                  className="group flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-xs transition hover:border-emerald-500/50 dark:border-purple-500/15 dark:bg-[#181624]"
                >
                  <div className="h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-[#221F33]">
                    {item.story.coverUrl ? (
                      <img
                        src={item.story.coverUrl}
                        alt={item.story.title}
                        width={56}
                        height={80}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-zinc-400">
                        <BookOpen className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-display text-sm font-bold text-zinc-900 group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                      {item.story.title}
                    </p>
                    {latest && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Chương mới nhất: {latest.chapterNumber}
                      </p>
                    )}
                    {hasNew(item) && (
                      <span className="inline-block rounded-md bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-zinc-950 uppercase">
                        Có chương mới
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
