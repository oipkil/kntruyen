import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Trophy } from 'lucide-react';
import { apiClient } from '../services/apiClient';
import type { ApiResponse, RankedStoryDto } from '../types/api';
import { formatViews } from './StoryCard';

export default function TopRankingSection() {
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

  return (
    <section aria-label="Top truyện tuần" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-zinc-900 dark:text-white">
          <Trophy className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <span>Top tuần này</span>
        </h2>
        <Link
          to="/ranking"
          className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
        >
          Xem bảng xếp hạng →
        </Link>
      </div>
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {items.map((story, idx) => (
          <li key={story.id}>
            <Link
              to={`/stories/${story.slug}`}
              className="group flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-xs transition hover:border-emerald-500/50 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <span className="font-display text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-zinc-900 group-hover:text-emerald-600 dark:text-zinc-100">
                  {story.title}
                </p>
                <p className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <Eye className="h-3 w-3" />
                  {formatViews(story.rankViews)}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
