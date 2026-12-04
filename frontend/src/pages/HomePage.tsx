import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Tag,
} from 'lucide-react';
import PromoBannerSlot from '../components/PromoBannerSlot';
import TopRankingSection from '../components/TopRankingSection';
import StoryCard from '../components/StoryCard';
import { usePublicConfig } from '../hooks/usePublicConfig';
import { useReadingHistory } from '../hooks/useReadingHistory';
import { apiClient } from '../services/apiClient';
import type { GenreDto, PaginatedResponse, StorySummaryDto } from '../types/api';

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

  const continueReadingItems = history.filter((item) => item.story?.slug).slice(0, 2);
  const spotlightStory = featuredStories[0] ?? latestStories[0] ?? null;
  const editorPickStory = featuredStories[1] ?? featuredStories[0] ?? null;

  const quickGenres = useMemo(() => {
    const map = new Map<string, GenreDto>();
    for (const story of [...featuredStories, ...latestStories]) {
      for (const genre of story.genres) {
        if (!map.has(genre.slug)) {
          map.set(genre.slug, genre);
          if (map.size >= 10) return Array.from(map.values());
        }
      }
    }
    return Array.from(map.values());
  }, [featuredStories, latestStories]);

  return (
    <div className="space-y-10">
      <section className="relative flex min-h-[220px] items-center overflow-hidden rounded-2xl border border-slate-200/80 bg-[#0F0E17] text-white shadow-lg sm:min-h-[290px] dark:border-purple-500/20">
        {spotlightStory?.coverUrl && (
          <img
            src={spotlightStory.coverUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-sm"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0F0E17] via-[#0F0E17]/85 to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F0E17] via-transparent to-transparent" />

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

      <PromoBannerSlot banners={config.banners.homeTop} position="HOME_TOP" />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-8 lg:col-span-8 xl:col-span-9">
          {continueReadingItems.length > 0 && (
            <section aria-label="Đọc tiếp" className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5 dark:border-purple-500/20">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-zinc-900 dark:text-white">
                  <span className="h-5 w-1 rounded-full bg-gradient-to-b from-emerald-400 to-purple-500" />
                  <Clock className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  <span>Đọc tiếp</span>
                </h2>
                <Link
                  to="/library?tab=history"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-purple-500/60 hover:bg-purple-500/10 hover:text-purple-700 dark:border-purple-500/25 dark:bg-[#221F33] dark:text-zinc-200 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
                >
                  Xem tất cả →
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {continueReadingItems.map((item) => (
                  <Link
                    key={item.storyId}
                    to={`/stories/${item.story?.slug}/chapters/${item.lastChapterNumber}`}
                    className="group flex items-center gap-3 rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs transition hover:-translate-y-0.5 hover:border-purple-500/50 hover:shadow-[0_10px_28px_-8px_rgba(145,63,226,0.3)] dark:border-purple-500/15 dark:bg-[#181624] dark:hover:border-purple-400/60"
                  >
                    <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800">
                      {item.story?.coverUrl ? (
                        <img
                          src={item.story.coverUrl}
                          alt={item.story.title}
                          width={48}
                          height={64}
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-32 animate-pulse rounded-xl bg-slate-200 dark:bg-[#181624]"
                  />
                ))}
              </div>
            </section>
          ) : (
            <>
              {featuredStories.length > 0 && (
                <section aria-label="Truyện nổi bật" className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5 dark:border-purple-500/20">
                    <h2 className="flex items-center gap-2 font-display text-lg font-bold text-zinc-900 dark:text-white">
                      <span className="h-5 w-1 rounded-full bg-gradient-to-b from-emerald-400 to-purple-500" />
                      <Flame className="h-5 w-5 text-purple-500" />
                      <span>Truyện nổi bật</span>
                    </h2>
                    <Link
                      to="/search?sort=views"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-purple-500/60 hover:bg-purple-500/10 hover:text-purple-700 dark:border-purple-500/25 dark:bg-[#221F33] dark:text-zinc-200 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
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
                          className="w-[155px] shrink-0 snap-start sm:w-[180px] lg:w-[195px]"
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
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5 dark:border-purple-500/20">
                  <h2 className="flex items-center gap-2 font-display text-lg font-bold text-zinc-900 dark:text-white">
                    <span className="h-5 w-1 rounded-full bg-gradient-to-b from-emerald-400 to-purple-500" />
                    <span>Mới cập nhật</span>
                  </h2>
                  <Link
                    to="/search?sort=latest"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-purple-500/60 hover:bg-purple-500/10 hover:text-purple-700 dark:border-purple-500/25 dark:bg-[#221F33] dark:text-zinc-200 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
                  >
                    Xem tất cả →
                  </Link>
                </div>
                {latestStories.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-zinc-500 dark:border-purple-500/25 dark:text-zinc-400">
                    Chưa có truyện nào được đăng tải.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {latestStories.map((story) => {
                      const recentChapters = story.latestChapters.slice(0, 2);
                      return (
                        <article
                          key={story.id}
                          className="group flex gap-3 rounded-xl border border-slate-200/90 bg-white p-2.5 shadow-xs transition hover:border-purple-500/50 hover:shadow-[0_10px_28px_-8px_rgba(145,63,226,0.3)] dark:border-purple-500/15 dark:bg-[#181624] dark:hover:border-purple-400/60"
                        >
                          <Link
                            to={`/stories/${story.slug}`}
                            className="relative h-28 w-20 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800"
                          >
                            {story.coverUrl ? (
                              <img
                                src={story.coverUrl}
                                alt={story.title}
                                width={80}
                                height={112}
                                loading="lazy"
                                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-zinc-400">
                                <BookOpen className="h-6 w-6" />
                              </div>
                            )}
                          </Link>

                          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                            <div className="min-w-0">
                              <Link
                                to={`/stories/${story.slug}`}
                                className="line-clamp-2 font-display text-sm leading-snug font-bold text-zinc-900 transition group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400"
                              >
                                {story.title}
                              </Link>
                              {story.genres.length > 0 && (
                                <p className="mt-0.5 line-clamp-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                  {story.genres
                                    .slice(0, 2)
                                    .map((g) => g.name)
                                    .join(' · ')}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-col gap-1.5">
                              {recentChapters.length > 0 ? (
                                recentChapters.map((chapter, idx) => (
                                  <Link
                                    key={chapter.id}
                                    to={`/stories/${story.slug}/chapters/${chapter.chapterNumber}`}
                                    className="inline-flex min-h-[34px] items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-zinc-800 transition hover:border-emerald-500/60 hover:bg-emerald-500/10 hover:text-emerald-700 dark:border-purple-500/20 dark:bg-[#221F33] dark:text-zinc-200 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
                                  >
                                    <span className="truncate">Chương {chapter.chapterNumber}</span>
                                    {idx === 0 && (
                                      <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 uppercase dark:text-emerald-400">
                                        Mới
                                      </span>
                                    )}
                                  </Link>
                                ))
                              ) : (
                                <span className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-200/60 bg-slate-50 px-2.5 py-1 text-xs text-zinc-400 dark:border-purple-500/15 dark:bg-[#221F33]/60 dark:text-zinc-500">
                                  Đang cập nhật
                                </span>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-20 lg:col-span-4 xl:col-span-3">
          <TopRankingSection variant="sidebar" />

          {editorPickStory && (
            <section
              aria-label="Đề xuất biên tập"
              className="rounded-2xl border border-purple-200 bg-gradient-to-br from-purple-50 via-white to-emerald-50 p-4 shadow-xs dark:border-purple-500/30 dark:bg-gradient-to-br dark:from-purple-950/50 dark:via-[#181624] dark:to-emerald-950/30"
            >
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-purple-200/70 pb-2.5 dark:border-purple-500/25">
                <div className="flex items-center gap-2">
                  <span className="h-5 w-1 rounded-full bg-gradient-to-b from-emerald-400 to-purple-500" />
                  <Sparkles className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                  <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                    Đề xuất biên tập
                  </h2>
                </div>
                <span className="shrink-0 rounded-md bg-purple-600 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase shadow-xs">
                  Editor&apos;s Pick
                </span>
              </div>

              <div className="flex gap-3">
                <Link
                  to={`/stories/${editorPickStory.slug}`}
                  className="h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800"
                >
                  {editorPickStory.coverUrl ? (
                    <img
                      src={editorPickStory.coverUrl}
                      alt={editorPickStory.title}
                      width={64}
                      height={96}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-zinc-400">
                      <BookOpen className="h-5 w-5" />
                    </div>
                  )}
                </Link>

                <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                  <div>
                    <Link
                      to={`/stories/${editorPickStory.slug}`}
                      className="line-clamp-2 font-display text-sm leading-snug font-bold text-zinc-900 hover:text-emerald-600 dark:text-zinc-100 dark:hover:text-emerald-400"
                    >
                      {editorPickStory.title}
                    </Link>
                    <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
                      {editorPickStory.author
                        ? `Tác giả: ${editorPickStory.author}`
                        : editorPickStory.altTitle || 'Truyện chọn lọc đáng đọc'}
                    </p>
                  </div>

                  <Link
                    to={`/stories/${editorPickStory.slug}`}
                    className="inline-flex min-h-[34px] w-fit items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    <span>Đọc ngay</span>
                  </Link>
                </div>
              </div>
            </section>
          )}

          {quickGenres.length > 0 && (
            <section
              aria-label="Thể loại nổi bật"
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-purple-500/15 dark:bg-[#181624]"
            >
              <div className="mb-3 flex items-center gap-2 border-b border-slate-200/80 pb-2.5 dark:border-purple-500/20">
                <span className="h-5 w-1 rounded-full bg-gradient-to-b from-emerald-400 to-purple-500" />
                <Tag className="h-4 w-4 text-purple-500 dark:text-purple-400" />
                <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                  Thể loại nổi bật
                </h2>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {quickGenres.map((genre) => (
                  <Link
                    key={genre.id}
                    to={`/search?genre=${genre.slug}`}
                    className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-purple-500 hover:bg-purple-500/10 hover:text-purple-600 dark:border-purple-500/20 dark:bg-[#221F33] dark:text-zinc-300 dark:hover:border-purple-400 dark:hover:bg-purple-500/15 dark:hover:text-purple-300"
                  >
                    {genre.name}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
