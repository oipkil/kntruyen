import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Flame,
  Play,
  RefreshCw,
  Sparkles,
  Tag,
} from 'lucide-react';
import PromoBannerSlot from '../components/PromoBannerSlot';
import SpotlightCarousel from '../components/SpotlightCarousel';
import TopRankingSection from '../components/TopRankingSection';
import StoryCard, { formatViews } from '../components/StoryCard';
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
  const editorPickStory = featuredStories[1] ?? featuredStories[0] ?? null;

  const spotlightStories = useMemo(() => {
    const result: StorySummaryDto[] = [];
    const seen = new Set<string>();
    for (const story of featuredStories) {
      if (!seen.has(story.id)) {
        seen.add(story.id);
        result.push(story);
        if (result.length >= 8) return result;
      }
    }
    if (result.length < 3) {
      for (const story of latestStories) {
        if (!seen.has(story.id)) {
          seen.add(story.id);
          result.push(story);
          if (result.length >= 8) return result;
        }
      }
    }
    return result;
  }, [featuredStories, latestStories]);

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
      <SpotlightCarousel stories={spotlightStories} />

      <PromoBannerSlot banners={config.banners.homeTop} position="HOME_TOP" />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-8 lg:col-span-8">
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
                    className="group flex items-center gap-3 rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs transform-gpu transition-[transform,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-purple-500/50 hover:shadow-[0_10px_28px_-8px_rgba(145,63,226,0.3)] dark:border-purple-500/15 dark:bg-[#181624] dark:hover:border-purple-400/60"
                  >
                    <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800">
                      {item.story?.coverUrl ? (
                        <img
                          src={item.story.coverUrl}
                          alt={item.story.title}
                          width={48}
                          height={64}
                          loading="lazy"
                          className="h-full w-full object-cover transform-gpu transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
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
                      <div className="flex items-center justify-between text-xs tabular-nums text-slate-600 dark:text-zinc-300">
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
                  <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-600 dark:border-purple-500/25 dark:text-zinc-300">
                    Chưa có truyện nào được đăng tải.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {latestStories.map((story) => {
                      const recentChapters = story.latestChapters.slice(0, 2);
                      return (
                        <article
                          key={story.id}
                          className="group flex gap-3 rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs transform-gpu transition-[transform,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-purple-500/50 hover:shadow-[0_10px_28px_-8px_rgba(145,63,226,0.3)] dark:border-purple-500/15 dark:bg-[#181624] dark:hover:border-purple-400/60"
                        >
                          <Link
                            to={`/stories/${story.slug}`}
                            className="relative h-32 w-24 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800"
                          >
                            {story.coverUrl ? (
                              <img
                                src={story.coverUrl}
                                alt={story.title}
                                width={96}
                                height={128}
                                loading="lazy"
                                className="h-full w-full object-cover transform-gpu transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-zinc-400">
                                <BookOpen className="h-6 w-6" />
                              </div>
                            )}
                          </Link>

                          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                            <div className="min-w-0 space-y-1">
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
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-4 font-medium text-slate-500 dark:text-zinc-400">
                                <span className="inline-flex items-center gap-1 leading-4 tabular-nums">
                                  <Eye className="h-3 w-3 shrink-0 text-emerald-500" />
                                  <span>{formatViews(story.totalViews)}</span>
                                </span>
                                <span aria-hidden="true" className="inline-flex items-center leading-4">
                                  ·
                                </span>
                                <span
                                  className={
                                    story.status === 'COMPLETED'
                                      ? 'inline-flex items-center leading-4 font-semibold text-emerald-600 dark:text-emerald-400'
                                      : 'inline-flex items-center leading-4 text-slate-600 dark:text-zinc-300'
                                  }
                                >
                                  {story.status === 'COMPLETED' ? 'Hoàn thành' : 'Đang ra'}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-col gap-1.5">
                              {recentChapters.length > 0 ? (
                                recentChapters.map((chapter, idx) => (
                                  <Link
                                    key={chapter.id}
                                    to={`/stories/${story.slug}/chapters/${chapter.chapterNumber}`}
                                    className="inline-flex min-h-[34px] items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-zinc-800 transition hover:border-emerald-500/60 hover:bg-emerald-500/10 hover:text-emerald-700 dark:border-purple-500/20 dark:bg-[#221F33] dark:text-zinc-200 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
                                  >
                                    <span className="truncate tabular-nums">Chương {chapter.chapterNumber}</span>
                                    {idx === 0 && (
                                      <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 uppercase dark:text-emerald-400">
                                        Mới
                                      </span>
                                    )}
                                  </Link>
                                ))
                              ) : (
                                <span className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-200/60 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 dark:border-purple-500/15 dark:bg-[#221F33]/60 dark:text-zinc-300">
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

        <aside className="space-y-6 lg:col-span-4">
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
                    <p className="mt-0.5 line-clamp-1 text-xs text-slate-600 dark:text-zinc-300">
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
