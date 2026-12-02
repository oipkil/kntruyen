import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, BookOpen, Clock, Flame, RefreshCw } from 'lucide-react';
import PromoBannerSlot from '../components/PromoBannerSlot';
import StoryCard from '../components/StoryCard';
import { usePublicConfig } from '../hooks/usePublicConfig';
import { useReadingHistory } from '../hooks/useReadingHistory';
import { apiClient } from '../services/apiClient';
import type { PaginatedResponse, StorySummaryDto } from '../types/api';

export default function HomePage() {
  const { config } = usePublicConfig();
  const { history } = useReadingHistory();

  const [featuredStories, setFeaturedStories] = useState<StorySummaryDto[]>([]);
  const [latestStories, setLatestStories] = useState<StorySummaryDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadStories = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [featuredRes, latestRes] = await Promise.all([
        apiClient.get<PaginatedResponse<StorySummaryDto>>(
          '/stories?featured=true&limit=10',
          { skipAuth: true },
        ),
        apiClient.get<PaginatedResponse<StorySummaryDto>>(
          '/stories?sort=latest&limit=20',
          { skipAuth: true },
        ),
      ]);
      setFeaturedStories(featuredRes.data);
      setLatestStories(latestRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách truyện.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStories();
  }, [loadStories]);

  const continueReadingItems = history.filter((item) => item.story?.slug).slice(0, 6);

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-5 text-white shadow-sm sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">WedTruyen</h1>
          <p className="mt-1 text-sm text-indigo-100">
            Đọc truyện tranh Webtoon tốc độ cao, lưu tiến độ tự động mọi thiết bị.
          </p>
        </div>
        <Link
          to="/search"
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/25 sm:self-auto"
        >
          <span>Khám phá kho truyện</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>

      {continueReadingItems.length > 0 && (
        <section aria-label="Đọc tiếp" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <Clock className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <span>Đọc tiếp</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {continueReadingItems.map((item) => (
              <Link
                key={item.storyId}
                to={`/stories/${item.story?.slug}/chapters/${item.lastChapterNumber}`}
                className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm transition hover:border-indigo-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
              >
                <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-800">
                  {item.story?.coverUrl ? (
                    <img
                      src={item.story.coverUrl}
                      alt={item.story.title}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <BookOpen className="h-5 w-5" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                    {item.story?.title ?? 'Truyện đang đọc'}
                  </p>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Chương {item.lastChapterNumber}</span>
                    <span>{Math.round(item.scrollPercent)}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
                      style={{ width: `${Math.min(100, Math.max(0, item.scrollPercent))}%` }}
                    />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <PromoBannerSlot banners={config.banners.homeTop} position="HOME_TOP" />

      {error ? (
        <section
          role="alert"
          className="flex flex-col items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-900/50 dark:bg-rose-950/30"
        >
          <AlertCircle className="h-8 w-8 text-rose-600 dark:text-rose-400" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-rose-900 dark:text-rose-200">
              Không thể tải danh sách truyện
            </p>
            <p className="text-xs text-rose-700 dark:text-rose-300">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadStories()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Thử lại</span>
          </button>
        </section>
      ) : isLoading ? (
        <section className="space-y-4">
          <div className="h-6 w-48 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[3/4] animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800"
              />
            ))}
          </div>
        </section>
      ) : (
        <>
          {featuredStories.length > 0 && (
            <section aria-label="Truyện nổi bật" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
                  <Flame className="h-5 w-5 text-rose-500" />
                  <span>Truyện nổi bật</span>
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {featuredStories.map((story) => (
                  <StoryCard key={story.id} story={story} />
                ))}
              </div>
            </section>
          )}

          <section aria-label="Mới cập nhật" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Mới cập nhật
              </h2>
              <Link
                to="/search?sort=latest"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
              >
                <span>Xem tất cả</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {latestStories.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Chưa có truyện nào được đăng tải.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {latestStories.map((story) => (
                  <StoryCard key={story.id} story={story} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
