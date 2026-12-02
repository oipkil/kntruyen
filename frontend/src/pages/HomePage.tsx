import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Clock,
  Flame,
  Play,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import PromoBannerSlot from '../components/PromoBannerSlot';
import TopRankingSection from '../components/TopRankingSection';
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
  const spotlightStory = featuredStories[0] ?? latestStories[0] ?? null;

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-950 text-white shadow-sm dark:border-zinc-800">
        {spotlightStory?.coverUrl && (
          <img
            src={spotlightStory.coverUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-xl"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/90 to-zinc-950/60" />

        <div className="relative flex flex-col justify-between gap-6 px-6 py-6 sm:flex-row sm:items-center sm:px-8 sm:py-7">
          <div className="max-w-xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold tracking-wide text-emerald-400 uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{spotlightStory ? 'Tiêu điểm Webtoon' : 'Webtoon Cuộn Dọc'}</span>
            </div>

            <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              WedTruyen
            </h1>

            {spotlightStory ? (
              <div className="space-y-2">
                <p className="text-base font-bold text-zinc-100 sm:text-lg">
                  {spotlightStory.title}
                </p>
                {spotlightStory.genres.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {spotlightStory.genres.slice(0, 3).map((g) => (
                      <span
                        key={g.id}
                        className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-medium text-zinc-200"
                      >
                        {g.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-zinc-300">
                Đọc truyện tranh Webtoon tốc độ cao, tự động lưu tiến độ trên mọi thiết bị.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {spotlightStory && (
                <Link
                  to={`/stories/${spotlightStory.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-5 py-2 text-xs font-bold text-zinc-950 shadow-sm transition hover:bg-emerald-400 active:scale-[0.98]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Đọc ngay</span>
                </Link>
              )}
              <Link
                to="/search"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/20"
              >
                <span>Khám phá kho truyện</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {spotlightStory?.coverUrl && (
            <Link
              to={`/stories/${spotlightStory.slug}`}
              className="hidden shrink-0 overflow-hidden rounded-xl border border-white/15 shadow-2xl transition duration-200 hover:-translate-y-0.5 sm:block"
            >
              <img
                src={spotlightStory.coverUrl}
                alt={spotlightStory.title}
                className="h-44 w-32 object-cover"
              />
            </Link>
          )}
        </div>
      </section>

      {continueReadingItems.length > 0 && (
        <section aria-label="Đọc tiếp" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-zinc-900 dark:text-white">
              <Clock className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <span>Đọc tiếp</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {continueReadingItems.map((item) => (
              <Link
                key={item.storyId}
                to={`/stories/${item.story?.slug}/chapters/${item.lastChapterNumber}`}
                className="group flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-500/50 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-emerald-500/40"
              >
                <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800">
                  {item.story?.coverUrl ? (
                    <img
                      src={item.story.coverUrl}
                      alt={item.story.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-zinc-400">
                      <BookOpen className="h-5 w-5" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="truncate font-display text-sm font-bold text-zinc-900 group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                    {item.story?.title ?? 'Truyện đang đọc'}
                  </p>
                  <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                    <span>Chương {item.lastChapterNumber}</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {Math.round(item.scrollPercent)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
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

      <TopRankingSection />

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
            className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Thử lại</span>
          </button>
        </section>
      ) : isLoading ? (
        <section className="space-y-4">
          <div className="h-6 w-48 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[3/4] animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800"
              />
            ))}
          </div>
        </section>
      ) : (
        <>
          {featuredStories.length > 0 && (
            <section aria-label="Truyện nổi bật" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-zinc-900 dark:text-white">
                  <Flame className="h-5 w-5 text-rose-500" />
                  <span>Truyện nổi bật</span>
                </h2>
                <Link
                  to="/search?sort=views"
                  className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Xem nhiều nhất →
                </Link>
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
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                Mới cập nhật
              </h2>
              <Link
                to="/search?sort=latest"
                className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
              >
                Xem tất cả →
              </Link>
            </div>
            {latestStories.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                Chưa có truyện nào được đăng tải.
              </div>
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
