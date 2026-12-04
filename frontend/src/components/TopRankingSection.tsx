import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Eye, Trophy } from 'lucide-react';
import { apiClient } from '../services/apiClient';
import type { ApiResponse, RankedStoryDto } from '../types/api';
import { formatViews } from './StoryCard';

const RANK_BADGE_STYLES = [
  'bg-amber-400 text-zinc-950 ring-2 ring-amber-300/60',
  'bg-zinc-300 text-zinc-950 ring-2 ring-zinc-200/60',
  'bg-orange-400 text-zinc-950 ring-2 ring-orange-300/60',
  'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
  'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
];

interface TopRankingSectionProps {
  variant?: 'row' | 'sidebar';
}

export default function TopRankingSection({ variant = 'row' }: TopRankingSectionProps) {
  const [items, setItems] = useState<RankedStoryDto[]>([]);

  useEffect(() => {
    let active = true;
    apiClient
      .get<ApiResponse<RankedStoryDto[]>>('/ranking?period=week&limit=5', { skipAuth: true })
      .then((res) => {
        if (active && Array.isArray(res?.data)) setItems(res.data);
      })
      .catch(() => {
        // Khối phụ: lỗi thì ẩn
      });
    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) {
    return null;
  }

  if (variant === 'sidebar') {
    return (
      <section
        aria-label="Top truyện tuần"
        className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#181818]"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-900 dark:text-white">
            <Trophy className="h-4 w-4 text-amber-500" />
            <span>Top tuần này</span>
          </h2>
          <Link
            to="/ranking"
            className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
          >
            Xem BXH →
          </Link>
        </div>
        <ol className="flex flex-col gap-2">
          {items.map((story, idx) => (
            <li key={story.id}>
              <Link
                to={`/stories/${story.slug}`}
                className="group flex items-center gap-2.5 rounded-xl border border-transparent p-1.5 transition hover:border-emerald-500/40 hover:bg-zinc-50 dark:hover:bg-white/5"
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-display text-xs font-extrabold ${
                    RANK_BADGE_STYLES[idx] ?? RANK_BADGE_STYLES[4]
                  }`}
                >
                  {idx + 1}
                </span>
                <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-zinc-200 dark:bg-zinc-800">
                  {story.coverUrl ? (
                    <img
                      src={story.coverUrl}
                      alt={story.title}
                      width={40}
                      height={56}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-zinc-400">
                      <BookOpen className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-xs leading-snug font-bold text-zinc-900 group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                    {story.title}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    <Eye className="h-3 w-3 text-emerald-500" />
                    <span>{formatViews(story.rankViews)}</span>
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    );
  }

  return (
    <section aria-label="Top truyện tuần" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-zinc-900 dark:text-white">
          <Trophy className="h-5 w-5 text-amber-500" />
          <span>Top tuần này</span>
        </h2>
        <Link
          to="/ranking"
          className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
        >
          Xem bảng xếp hạng →
        </Link>
      </div>
      <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {items.map((story, idx) => (
          <li key={story.id}>
            <Link
              to={`/stories/${story.slug}`}
              className="group flex items-center gap-2.5 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-500/50 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-emerald-500/40"
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-display text-xs font-extrabold ${
                  RANK_BADGE_STYLES[idx] ?? RANK_BADGE_STYLES[4]
                }`}
              >
                {idx + 1}
              </span>
              <div className="h-12 w-9 shrink-0 overflow-hidden rounded-md bg-zinc-200 dark:bg-zinc-800">
                {story.coverUrl ? (
                  <img
                    src={story.coverUrl}
                    alt={story.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-zinc-400">
                    <BookOpen className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-zinc-900 group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                  {story.title}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  <Eye className="h-3 w-3 text-emerald-500" />
                  <span>{formatViews(story.rankViews)}</span>
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
