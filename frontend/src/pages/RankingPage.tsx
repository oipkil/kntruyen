import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Eye, Trophy } from 'lucide-react';
import DonationLeaderboard from '../components/DonationLeaderboard';
import { formatViews } from '../components/StoryCard';
import { apiClient } from '../services/apiClient';
import type { ApiResponse, RankedStoryDto, RankingPeriod } from '../types/api';

type RankingTab = RankingPeriod | 'donations';

const TABS: Array<{ key: RankingTab; label: string }> = [
  { key: 'day', label: 'Ngày' },
  { key: 'week', label: 'Tuần' },
  { key: 'month', label: 'Tháng' },
  { key: 'donations', label: 'Top Ủng Hộ' },
];

export default function RankingPage() {
  const [activeTab, setActiveTab] = useState<RankingTab>('week');
  const [items, setItems] = useState<RankedStoryDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab === 'donations') {
      return;
    }
    let active = true;
    setIsLoading(true);
    setError(null);
    apiClient
      .get<ApiResponse<RankedStoryDto[]>>(`/ranking?period=${activeTab}&limit=20`, {
        skipAuth: true,
      })
      .then((res) => {
        if (active) setItems(res.data ?? []);
      })
      .catch((err) => {
        if (active) {
          setItems([]);
          setError(err instanceof Error ? err.message : 'Không thể tải bảng xếp hạng.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab]);

  return (
    <div className="space-y-5">
      <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
        <Trophy className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
        <span>Bảng xếp hạng</span>
      </h1>

      <div role="tablist" aria-label="Khoảng thời gian" className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
              activeTab === tab.key
                ? 'bg-emerald-500 text-zinc-950'
                : 'border border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-purple-500/20 dark:text-zinc-200 dark:hover:bg-[#221F33]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'donations' ? (
        <DonationLeaderboard />
      ) : error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
        >
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </div>
      ) : isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-16 animate-pulse rounded-xl bg-zinc-200 dark:bg-[#221F33]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500 dark:border-purple-500/20 dark:text-zinc-400">
          Chưa có dữ liệu xếp hạng cho khoảng thời gian này.
        </div>
      ) : (
        <ol className="space-y-2">
          {items.map((story, idx) => (
            <li key={story.id}>
              <Link
                to={`/stories/${story.slug}`}
                className="group flex items-center gap-4 rounded-xl border border-zinc-200 bg-white p-3 shadow-xs transition hover:border-emerald-500/50 dark:border-purple-500/15 dark:bg-[#181624]"
              >
                <span className="w-8 text-center font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {idx + 1}
                </span>
                <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-[#221F33]">
                  {story.coverUrl && (
                    <img
                      src={story.coverUrl}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-bold text-zinc-900 group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                    {story.title}
                  </p>
                  <p className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                    <Eye className="h-3.5 w-3.5" />
                    {formatViews(story.rankViews)} lượt xem
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
