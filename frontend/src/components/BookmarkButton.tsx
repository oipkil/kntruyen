import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useBookmarks } from '../hooks/useBookmarks';
import type { BookmarkStoryRef } from '../types/api';

interface BookmarkButtonProps {
  storyId: string;
  story: BookmarkStoryRef;
}

export default function BookmarkButton({ storyId, story }: BookmarkButtonProps) {
  const { isBookmarked, toggleBookmark } = useBookmarks();
  const active = isBookmarked(storyId);

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => void toggleBookmark(storyId, story)}
      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-sm font-semibold transition active:scale-[0.98] ${
        active
          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400'
          : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
      }`}
    >
      {active ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
      <span>{active ? 'Đang theo dõi' : 'Theo dõi'}</span>
    </button>
  );
}
