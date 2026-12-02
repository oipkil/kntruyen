import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Eye, Flame } from 'lucide-react';
import type { StorySummaryDto } from '../types/api';

interface StoryCardProps {
  story: StorySummaryDto;
}

export function formatViews(views: number): string {
  if (views >= 1_000_000) {
    return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (views >= 1_000) {
    return `${(views / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(views);
}

export default function StoryCard({ story }: StoryCardProps) {
  const [imgError, setImgError] = useState(false);
  const latestChapter = story.latestChapters[0];

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
      <Link
        to={`/stories/${story.slug}`}
        className="relative block aspect-[3/4] w-full overflow-hidden bg-slate-200 dark:bg-slate-800"
      >
        {story.coverUrl && !imgError ? (
          <img
            src={story.coverUrl}
            alt={story.title}
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400 dark:text-slate-600">
            <BookOpen className="h-8 w-8" />
            <span className="text-xs">Chưa có bìa</span>
          </div>
        )}

        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          {story.isFeatured && (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-600/90 px-1.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
              <Flame className="h-3 w-3" />
              Hot
            </span>
          )}
          <span
            className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm ${
              story.status === 'COMPLETED' ? 'bg-emerald-600/90' : 'bg-indigo-600/90'
            }`}
          >
            {story.status === 'COMPLETED' ? 'Hoàn thành' : 'Đang ra'}
          </span>
        </div>

        <div className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-slate-950/75 px-1.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
          <Eye className="h-3 w-3" />
          <span>{formatViews(story.totalViews)}</span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between gap-2 p-3">
        <div className="space-y-1">
          <Link
            to={`/stories/${story.slug}`}
            className="line-clamp-2 text-sm font-semibold text-slate-900 transition group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400"
          >
            {story.title}
          </Link>
          {story.genres.length > 0 && (
            <p className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
              {story.genres
                .slice(0, 2)
                .map((g) => g.name)
                .join(' · ')}
            </p>
          )}
        </div>

        {latestChapter ? (
          <Link
            to={`/stories/${story.slug}/chapters/${latestChapter.chapterNumber}`}
            className="inline-flex items-center justify-between rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
          >
            <span>Chương {latestChapter.chapterNumber}</span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">Mới nhất</span>
          </Link>
        ) : (
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-400 dark:bg-slate-800 dark:text-slate-500">
            Đang cập nhật
          </span>
        )}
      </div>
    </article>
  );
}
