import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Eye, Flame, Star } from 'lucide-react';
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
    <article className="group flex flex-col overflow-hidden rounded-lg border border-slate-200/90 bg-white shadow-xs transform-gpu transition-[transform,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-purple-500/50 hover:shadow-[0_10px_28px_-8px_rgba(145,63,226,0.3)] dark:border-purple-500/15 dark:bg-[#181624] dark:hover:border-purple-400/60">
      <Link
        to={`/stories/${story.slug}`}
        className="relative block aspect-[3/4] w-full overflow-hidden bg-zinc-200 dark:bg-zinc-800"
      >
        {story.coverUrl && !imgError ? (
          <img
            src={story.coverUrl}
            alt={story.title}
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transform-gpu transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-600 dark:text-zinc-300">
            <BookOpen className="h-8 w-8" />
            <span className="text-xs">Chưa có bìa</span>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />

        {(story.status === 'COMPLETED' || story.isFeatured) && (
          <div className="absolute top-2 left-2">
            {story.status === 'COMPLETED' ? (
              <span className="inline-flex items-center rounded-md bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-zinc-950 uppercase shadow-xs">
                Hoàn thành
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-purple-600 to-violet-500 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase shadow-sm">
                <Flame className="h-3 w-3" />
                Hot
              </span>
            )}
          </div>
        )}

        <div className="absolute inset-x-2.5 bottom-2 flex items-center justify-between gap-2 text-[11px] leading-4 font-semibold tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
          <span className="inline-flex items-center gap-1 leading-4 text-white">
            <Eye className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>{formatViews(story.totalViews)}</span>
          </span>
          {(story.ratingCount ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1 leading-4 text-amber-300">
              <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />
              <span>
                {Number(story.ratingAvg ?? 0).toFixed(1)} ({story.ratingCount})
              </span>
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
        <div className="space-y-1">
          <Link
            to={`/stories/${story.slug}`}
            className="line-clamp-2 font-display text-sm leading-snug font-bold text-zinc-900 transition group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400"
          >
            {story.title}
          </Link>
          {story.genres.length > 0 && (
            <p className="line-clamp-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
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
            className="inline-flex min-h-[40px] items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs font-semibold text-zinc-800 transition hover:border-emerald-500/60 hover:bg-emerald-500/10 hover:text-emerald-700 dark:border-purple-500/20 dark:bg-[#221F33] dark:text-zinc-200 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
          >
            <span className="tabular-nums">Chương {latestChapter.chapterNumber}</span>
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 uppercase dark:text-emerald-400">
              Mới
            </span>
          </Link>
        ) : (
          <span className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-200/60 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-purple-500/15 dark:bg-[#221F33]/60 dark:text-zinc-300">
            Đang cập nhật
          </span>
        )}
      </div>
    </article>
  );
}
