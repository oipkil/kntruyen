import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Eye, Trophy } from 'lucide-react';
import { apiClient } from '../services/apiClient';
import type { ApiResponse, RankedStoryDto } from '../types/api';
import { formatViews } from './StoryCard';

const RANK_BADGE_STYLES = [
  'bg-gradient-to-br from-amber-400 to-orange-500 text-zinc-950 shadow-xs ring-1 ring-amber-300/60',
  'bg-gradient-to-br from-purple-500 to-indigo-500 text-white shadow-xs ring-1 ring-purple-400/50',
  'bg-gradient-to-br from-emerald-500 to-teal-600 text-zinc-950 shadow-xs ring-1 ring-emerald-400/50',
  'bg-slate-200 text-zinc-800 dark:bg-[#221F33] dark:text-zinc-200',
  'bg-slate-200 text-zinc-800 dark:bg-[#221F33] dark:text-zinc-200',
];

type RankingPeriod = 'week' | 'month' | 'day';

const PERIOD_TABS: Array<{ value: RankingPeriod; label: string }> = [
  { value: 'week', label: 'Tuần' },
  { value: 'month', label: 'Tháng' },
  { value: 'day', label: 'Ngày' },
];

interface TopRankingSectionProps {
  variant?: 'row' | 'sidebar';
}

export default function TopRankingSection({ variant = 'row' }: TopRankingSectionProps) {
  const [period, setPeriod] = useState<RankingPeriod>('week');
  const [items, setItems] = useState<RankedStoryDto[]>([]);
  const [isFetching, setIsFetching] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const effectivePeriod = variant === 'sidebar' ? period : 'week';
    const effectiveLimit = variant === 'sidebar' ? 8 : 5;
    setIsFetching(true);
    apiClient
      .get<ApiResponse<RankedStoryDto[]>>(
        `/ranking?period=${effectivePeriod}&limit=${effectiveLimit}`,
        { skipAuth: true },
      )
      .then((res) => {
        if (active && Array.isArray(res?.data)) setItems(res.data);
      })
      .catch(() => {
        // Khối phụ: lỗi thì ẩn
      })
      .finally(() => {
        if (active) setIsFetching(false);
      });
    return () => {
      active = false;
    };
  }, [variant, period]);

  if (items.length === 0 && (variant !== 'sidebar' || period === 'week')) {
    return null;
  }

  if (variant === 'sidebar') {
    return (
      <section
        aria-label="Top truyện phổ biến"
        className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-purple-500/20 dark:bg-[#181624]"
      >
        <div className="mb-3 space-y-2.5 border-b border-slate-200/80 pb-3 dark:border-purple-500/20">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-900 dark:text-white">
              <span className="h-5 w-1 rounded-full bg-gradient-to-b from-emerald-400 to-purple-500" />
              <Trophy className="h-4 w-4 text-amber-500" />
              <span>Bảng xếp hạng</span>
            </h2>
            <Link
              to="/ranking"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-purple-500/60 hover:bg-purple-500/10 hover:text-purple-700 dark:border-purple-500/25 dark:bg-[#221F33] dark:text-zinc-200 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
            >
              Xem BXH →
            </Link>
          </div>

          <div
            role="tablist"
            aria-label="Khoảng thời gian xếp hạng"
            className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#221F33]"
          >
            {PERIOD_TABS.map((tab) => {
              const isSelected = period === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setPeriod(tab.value)}
                  className={`rounded-md px-2 py-1 text-xs font-semibold transition ${
                    isSelected
                      ? 'bg-white text-emerald-600 shadow-xs dark:bg-[#181624] dark:text-emerald-400'
                      : 'text-slate-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {items.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-zinc-400">
            Chưa có dữ liệu xếp hạng.
          </p>
        ) : (
          <ol
            className={`flex flex-col gap-2 transition-opacity duration-200 ${
              isFetching ? 'opacity-60' : 'opacity-100'
            }`}
          >
            {items.map((story, idx) => (
              <li key={story.id}>
                <Link
                  to={`/stories/${story.slug}`}
                  className="group flex items-center gap-2.5 rounded-xl border border-transparent p-1.5 transition hover:border-purple-500/40 hover:bg-slate-50 dark:hover:border-purple-400/40 dark:hover:bg-[#221F33]/80"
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
        )}
      </section>
    );
  }

  return (
    <section aria-label="Top truyện tuần" className="space-y-3">
      <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5 dark:border-purple-500/20">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-zinc-900 dark:text-white">
          <span className="h-5 w-1 rounded-full bg-gradient-to-b from-emerald-400 to-purple-500" />
          <Trophy className="h-5 w-5 text-amber-500" />
          <span>Top tuần này</span>
        </h2>
        <Link
          to="/ranking"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-purple-500/60 hover:bg-purple-500/10 hover:text-purple-700 dark:border-purple-500/25 dark:bg-[#221F33] dark:text-zinc-200 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
        >
          Xem bảng xếp hạng →
        </Link>
      </div>
      <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {items.map((story, idx) => (
          <li key={story.id}>
            <Link
              to={`/stories/${story.slug}`}
              className="group flex items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white p-2.5 shadow-xs transition hover:-translate-y-0.5 hover:border-purple-500/50 hover:shadow-[0_10px_28px_-8px_rgba(145,63,226,0.3)] dark:border-purple-500/15 dark:bg-[#181624] dark:hover:border-purple-400/60"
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
