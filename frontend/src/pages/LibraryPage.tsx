import { Link } from 'react-router-dom';
import { BookOpen, Bookmark } from 'lucide-react';
import { useBookmarks } from '../hooks/useBookmarks';
import { useReadingHistory } from '../hooks/useReadingHistory';
import type { BookmarkDto } from '../types/api';

export default function LibraryPage() {
  const { bookmarks, isLoading } = useBookmarks();
  const { getStoryHistory } = useReadingHistory();

  const hasNew = (item: BookmarkDto): boolean => {
    if (typeof item.hasNewChapter === 'boolean' && item.hasNewChapter) {
      return true;
    }
    const lastChapterAt = item.story.lastChapterAt;
    const history = getStoryHistory(item.storyId);
    if (!lastChapterAt || !history) {
      return false;
    }
    return new Date(lastChapterAt).getTime() > new Date(history.updatedAt).getTime();
  };

  return (
    <div className="space-y-5">
      <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
        <Bookmark className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
        <span>Tủ truyện</span>
      </h1>

      {isLoading && bookmarks.length === 0 ? (
        <div className="h-24 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
      ) : bookmarks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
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
                  className="group flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-xs transition hover:border-emerald-500/50 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800">
                    {item.story.coverUrl ? (
                      <img
                        src={item.story.coverUrl}
                        alt={item.story.title}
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
