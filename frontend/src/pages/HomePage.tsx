import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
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

  const featuredRowRef = useRef<HTMLDivElement>(null);

  const scrollFeaturedRow = (direction: 'left' | 'right') => {
    featuredRowRef.current?.scrollBy({
      left: direction === 'left' ? -600 : 600,
      behavior: 'smooth',
    });
  };

  const continueReadingItems = history.filter((item) => item.story?.slug).slice(0, 6);
  const spotlightStory = featuredStories[0] ?? latestStories[0] ?? null;

  return (
    <div className="space-y-10">
      <section className="relative flex min-h-[220px] items-center overflow-hidden rounded-2xl border border-zinc-200/80 bg-[#141414] text-white shadow-lg sm:min-h-[290px] dark:border-white/10">
        {spotlightStory?.coverUrl && (
          <img
            src={spotlightStory.coverUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-sm"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#141414] via-[#141414]/85 to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141414] via-transparent to-transparent" />

        <div className="relative flex w-full items-center justify-between gap-4 px-4 py-5 sm:gap-8 sm:px-8 sm:py-7">
          <div className="min-w-0 max-w-2xl flex-1 space-y-3 sm:space-y-4">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-emerald-400 uppercase sm:gap-2 sm:px-3 sm:py-1 sm:text-[11px]">
                <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                <span>{spotlightStory ? 'Tiêu điểm Webtoon' : 'Webtoon Cuộn Dọc'}</span>
              </div>
              <h1 className="font-display text-xs font-extrabold tracking-widest text-emerald-400 uppercase sm:text-sm">
                KNTruyen
              </h1>
            </div>

            {spotlightStory ? (
              <div className="space-y-2 sm:space-y-3">
                <p className="font-display line-clamp-2 text-lg leading-tight font-extrabold tracking-tight text-white sm:text-3xl lg:text-4xl">
                  {spotlightStory.title}
                </p>

                <p className="line-clamp-2 max-w-xl text-xs text-zinc-300 sm:text-sm">
                  {[
                    spotlightStory.altTitle,
                    spotlightStory.author ? `Tác giả: ${spotlightStory.author}` : null,
                    spotlightStory.latestChapters[0]
                      ? `Mới nhất: Chương ${spotlightStory.latestChapters[0].chapterNumber}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' • ') ||
                    'Đọc truyện tranh Webtoon tốc độ cao, tự động lưu tiến độ trên mọi thiết bị.'}
                </p>

                {spotlightStory.genres.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {spotlightStory.genres.slice(0, 4).map((g, idx) => (
                      <span
                        key={g.id}
                        className={`rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-medium text-zinc-200 backdrop-blur-sm sm:px-2.5 sm:text-xs ${
                          idx >= 2 ? 'hidden sm:inline-block' : ''
                        }`}
                      >
                        {g.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="font-display text-xl leading-tight font-extrabold tracking-tight text-white sm:text-3xl lg:text-4xl">
                  Kho Webtoon Cuộn Dọc Tốc Độ Cao
                </p>
                <p className="line-clamp-2 max-w-xl text-xs text-zinc-300 sm:text-sm">
                  Đọc truyện tranh Webtoon tốc độ cao, tự động lưu tiến độ trên mọi thiết bị.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1 sm:gap-3">
              {spotlightStory && (
                <Link
                  to={`/stories/${spotlightStory.slug}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-2 text-xs font-bold whitespace-nowrap text-zinc-950 shadow-[0_8px_24px_-4px_rgba(16,185,129,0.5)] transition hover:bg-emerald-400 active:scale-[0.98] sm:min-h-[44px] sm:gap-2 sm:px-6 sm:py-2.5 sm:text-sm"
                >
                  <Play className="h-3.5 w-3.5 fill-current sm:h-4 sm:w-4" />
                  <span>Đọc ngay</span>
                </Link>
              )}
              <Link
                to="/search"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white backdrop-blur-md transition hover:bg-white/20 sm:min-h-[44px] sm:gap-2 sm:px-5 sm:py-2.5 sm:text-sm"
              >
                <span className="sm:hidden">Kho truyện</span>
                <span className="hidden sm:inline">Khám phá kho truyện</span>
                <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </Link>
            </div>
          </div>

          {spotlightStory && (
            <Link
              to={`/stories/${spotlightStory.slug}`}
              className="h-36 w-26 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-zinc-800/80 shadow-2xl transition duration-300 hover:-translate-y-1 hover:border-emerald-500/60 sm:h-52 sm:w-38"
            >
              {spotlightStory.coverUrl ? (
                <img
                  src={spotlightStory.coverUrl}
                  alt={spotlightStory.title}
                  width={152}
                  height={208}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-zinc-400">
                  <BookOpen className="h-8 w-8 sm:h-10 sm:w-10" />
                </div>
              )}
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
                className="group flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-500/50 hover:shadow-md dark:border-white/10 dark:bg-[#181818] dark:hover:border-emerald-500/40"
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
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] transition-all"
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
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[3/4] animate-pulse rounded-lg bg-zinc-200 dark:bg-[#181818]"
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
                  <Flame className="h-5 w-5 text-emerald-500" />
                  <span>Truyện nổi bật</span>
                </h2>
                <Link
                  to="/search?sort=views"
                  className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Xem nhiều nhất →
                </Link>
              </div>

              <div className="group/row relative">
                <button
                  type="button"
                  onClick={() => scrollFeaturedRow('left')}
                  aria-label="Cuộn sang trái"
                  className="absolute inset-y-0 left-0 z-10 hidden w-11 items-center justify-center rounded-r-xl bg-black/60 text-white opacity-0 backdrop-blur-sm transition group-hover/row:opacity-100 hover:bg-emerald-500 hover:text-zinc-950 md:flex"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>

                <div
                  ref={featuredRowRef}
                  className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:gap-4"
                >
                  {featuredStories.map((story) => (
                    <div
                      key={story.id}
                      className="w-[155px] shrink-0 snap-start sm:w-[185px] lg:w-[205px]"
                    >
                      <StoryCard story={story} />
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => scrollFeaturedRow('right')}
                  aria-label="Cuộn sang phải"
                  className="absolute inset-y-0 right-0 z-10 hidden w-11 items-center justify-center rounded-l-xl bg-black/60 text-white opacity-0 backdrop-blur-sm transition group-hover/row:opacity-100 hover:bg-emerald-500 hover:text-zinc-950 md:flex"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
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
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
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
