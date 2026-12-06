import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BookOpen, ChevronLeft, ChevronRight, Eye, Heart, ListOrdered, Play, Search, User } from 'lucide-react';
import BookmarkButton from '../components/BookmarkButton';
import DonateModal from '../components/DonateModal';
import StarRating from '../components/StarRating';
import StoryCard, { formatViews } from '../components/StoryCard';
import { usePublicConfig } from '../hooks/usePublicConfig';
import { useReadingHistory } from '../hooks/useReadingHistory';
import { useSponsorCooldown } from '../hooks/useSponsorCooldown';
import { ApiError, apiClient, fetchRelatedStories } from '../services/apiClient';
import type { ApiResponse, StoryDetailDto, StorySummaryDto } from '../types/api';
import NotFoundPage from './NotFoundPage';

const CHAPTERS_PER_PAGE = 30;

export default function StoryDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { config } = usePublicConfig();
  const { getStoryHistory } = useReadingHistory();
  const { navigateWithSponsor } = useSponsorCooldown(config.sponsor);

  const [story, setStory] = useState<StoryDetailDto | null>(null);
  const [relatedStories, setRelatedStories] = useState<StorySummaryDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [donateOpen, setDonateOpen] = useState<boolean>(false);
  const [chapterQuery, setChapterQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    if (!slug) {
      setNotFound(true);
      setIsLoading(false);
      return;
    }

    let active = true;
    setIsLoading(true);
    setNotFound(false);
    setError(null);
    setRelatedStories([]);
    setChapterQuery('');
    setCurrentPage(1);

    apiClient
      .get<ApiResponse<StoryDetailDto>>(`/stories/${slug}`, { skipAuth: true })
      .then((res) => {
        if (active) {
          setStory(res.data);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(err instanceof Error ? err.message : 'Không thể tải thông tin truyện.');
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    fetchRelatedStories(slug)
      .then((res) => {
        if (active) {
          setRelatedStories(res.data.slice(0, 5));
        }
      })
      .catch(() => {
        if (active) {
          setRelatedStories([]);
        }
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const chapters = useMemo(() => story?.chapters ?? [], [story]);
  const showChapterPagination = chapters.length > CHAPTERS_PER_PAGE;

  const filteredChapters = useMemo(() => {
    const trimmed = chapterQuery.trim().toLowerCase();
    if (!trimmed || !showChapterPagination) {
      return chapters;
    }
    return chapters.filter(
      (ch) =>
        String(ch.chapterNumber).includes(trimmed) ||
        (ch.title ?? '').toLowerCase().includes(trimmed),
    );
  }, [chapters, chapterQuery, showChapterPagination]);

  const totalChapterPages = showChapterPagination
    ? Math.max(1, Math.ceil(filteredChapters.length / CHAPTERS_PER_PAGE))
    : 1;
  const safePage = Math.min(currentPage, totalChapterPages);

  const displayedChapters = useMemo(() => {
    if (!showChapterPagination) {
      return filteredChapters;
    }
    const start = (safePage - 1) * CHAPTERS_PER_PAGE;
    return filteredChapters.slice(start, start + CHAPTERS_PER_PAGE);
  }, [filteredChapters, safePage, showChapterPagination]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-[#221F33]" />
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200 dark:bg-[#221F33]" />
      </div>
    );
  }

  if (notFound || !story) {
    return <NotFoundPage />;
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
      >
        {error}
      </div>
    );
  }

  const storyHistory = getStoryHistory(story.id);
  const readChapterIds = new Set(storyHistory?.readChapterIds ?? []);
  const latestChapter = chapters[0];
  const firstChapter = chapters.length > 0 ? chapters[chapters.length - 1] : undefined;

  const hasResumeChapter =
    storyHistory !== undefined &&
    chapters.some((ch) => ch.chapterNumber === storyHistory.lastChapterNumber);

  const openChapterWithSponsor = (chapterNumber: number) => {
    navigateWithSponsor(() => {
      navigate(`/stories/${story.slug}/chapters/${chapterNumber}`);
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-purple-500/15 dark:bg-[#181624]">
        <div className="flex flex-col gap-6 sm:flex-row">
          <div className="mx-auto w-44 shrink-0 sm:mx-0 sm:w-48">
            <div className="aspect-[3/4] overflow-hidden rounded-xl bg-slate-200 shadow-md dark:bg-[#221F33]">
              {story.coverUrl ? (
                <img
                  src={story.coverUrl}
                  alt={story.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400">
                  <BookOpen className="h-10 w-10" />
                  <span className="text-xs">Chưa có bìa</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2.5 py-0.5 text-xs font-bold uppercase ${
                    story.status === 'COMPLETED'
                      ? 'bg-emerald-500 text-zinc-950'
                      : 'bg-zinc-900 text-white dark:bg-[#221F33]'
                  }`}
                >
                  {story.status === 'COMPLETED' ? 'Hoàn thành' : 'Đang tiến hành'}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                  <Eye className="h-3.5 w-3.5" />
                  {formatViews(story.totalViews)} lượt xem
                </span>
              </div>

              <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">
                {story.title}
              </h1>

              {story.altTitle && (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Tên khác: {story.altTitle}
                </p>
              )}

              {story.author && (
                <p className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                  <User className="h-4 w-4 text-slate-400" />
                  <span>Tác giả: {story.author}</span>
                </p>
              )}
            </div>

            {story.genres.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {story.genres.map((g) => (
                  <Link
                    key={g.id}
                    to={`/search?genre=${encodeURIComponent(g.slug)}`}
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700 dark:bg-[#221F33] dark:text-slate-300 dark:hover:bg-indigo-950/60"
                  >
                    {g.name}
                  </Link>
                ))}
              </div>
            )}

            {story.description && (
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {story.description}
              </p>
            )}

            <StarRating
              storyId={story.id}
              initialAvg={story.ratingAvg ?? 0}
              initialCount={story.ratingCount ?? 0}
            />

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {chapters.length === 0 ? (
                <button
                  type="button"
                  disabled
                  className="cursor-not-allowed rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500 dark:bg-[#221F33] dark:text-slate-400"
                >
                  Truyện đang cập nhật chương mới
                </button>
              ) : hasResumeChapter && storyHistory ? (
                <>
                  <button
                    type="button"
                    onClick={() => openChapterWithSponsor(storyHistory.lastChapterNumber)}
                    className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 shadow-sm transition hover:bg-emerald-400 active:scale-[0.98]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Đọc tiếp Chương {storyHistory.lastChapterNumber}</span>
                  </button>
                  {firstChapter && (
                    <button
                      type="button"
                      onClick={() => openChapterWithSponsor(firstChapter.chapterNumber)}
                      className="rounded-full border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-purple-500/20 dark:text-zinc-200 dark:hover:bg-[#221F33]"
                    >
                      Đọc từ đầu
                    </button>
                  )}
                </>
              ) : (
                <>
                  {firstChapter && (
                    <button
                      type="button"
                      onClick={() => openChapterWithSponsor(firstChapter.chapterNumber)}
                      className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 shadow-sm transition hover:bg-emerald-400 active:scale-[0.98]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Đọc từ đầu</span>
                    </button>
                  )}
                  {latestChapter && (
                    <button
                      type="button"
                      onClick={() => openChapterWithSponsor(latestChapter.chapterNumber)}
                      className="rounded-full border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-purple-500/20 dark:text-zinc-200 dark:hover:bg-[#221F33]"
                    >
                      Đọc chương mới nhất
                    </button>
                  )}
                </>
              )}

              <BookmarkButton
                storyId={story.id}
                story={{ title: story.title, slug: story.slug, coverUrl: story.coverUrl }}
              />

              {config.vietqr.enabled && (
                <button
                  type="button"
                  onClick={() => setDonateOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-400 dark:hover:bg-rose-950/70"
                >
                  <Heart className="h-4 w-4" />
                  <span>Ủng hộ nhóm dịch</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs sm:p-6 dark:border-purple-500/15 dark:bg-[#181624]">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-zinc-900 dark:text-white">
            <ListOrdered className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <span>Danh sách chương ({chapters.length})</span>
          </h2>

          {showChapterPagination && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={chapterQuery}
                onChange={(e) => {
                  setChapterQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm số chương..."
                aria-label="Tìm số chương"
                className="w-full rounded-full border border-zinc-200 bg-zinc-50 py-1.5 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-purple-500/20 dark:bg-[#221F33] dark:text-zinc-100 dark:focus:bg-[#181624]"
              />
            </div>
          )}
        </div>

        {chapters.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Truyện đang cập nhật chương mới.
          </p>
        ) : displayedChapters.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Không tìm thấy chương phù hợp với &ldquo;{chapterQuery.trim()}&rdquo;.
          </p>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {displayedChapters.map((ch) => {
                const isRead = readChapterIds.has(ch.id);
                return (
                  <li key={ch.id}>
                    <Link
                      to={`/stories/${story.slug}/chapters/${ch.chapterNumber}`}
                      data-read={isRead ? 'true' : 'false'}
                      className={`flex items-center justify-between gap-4 rounded-xl border px-3.5 py-2.5 text-sm transition hover:border-emerald-500/50 hover:bg-emerald-50/50 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-950/20 ${
                        isRead
                          ? 'border-zinc-100 bg-zinc-50/60 text-zinc-500 opacity-75 dark:border-purple-500/10 dark:bg-[#181624]/50 dark:text-zinc-400'
                          : 'border-zinc-200/80 bg-white font-semibold text-zinc-800 dark:border-purple-500/15 dark:bg-[#181624] dark:text-zinc-100'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0">Chương {ch.chapterNumber}</span>
                        {ch.title && (
                          <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                            — {ch.title}
                          </span>
                        )}
                        {isRead && (
                          <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:bg-[#221F33] dark:text-zinc-300">
                            Đã đọc
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                        {formatViews(ch.viewCount)} lượt xem
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            {showChapterPagination && totalChapterPages > 1 && (
              <nav
                aria-label="Phân trang danh sách chương"
                className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4 dark:border-purple-500/15"
              >
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-full border border-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-purple-500/20 dark:text-zinc-200 dark:hover:bg-[#221F33]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Trang trước</span>
                </button>

                <div className="flex flex-wrap items-center gap-1">
                  {Array.from({ length: totalChapterPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setCurrentPage(pageNum)}
                      aria-label={`Trang ${pageNum}`}
                      aria-current={pageNum === safePage ? 'page' : undefined}
                      className={`h-8 min-w-8 rounded-full px-2.5 text-xs font-bold transition ${
                        pageNum === safePage
                          ? 'bg-emerald-500 text-zinc-950 shadow-xs'
                          : 'border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-purple-500/20 dark:text-zinc-300 dark:hover:bg-[#221F33]'
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={safePage >= totalChapterPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalChapterPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-full border border-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-purple-500/20 dark:text-zinc-200 dark:hover:bg-[#221F33]"
                >
                  <span>Trang sau</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </nav>
            )}
          </>
        )}
      </section>

      {relatedStories.length > 0 && (
        <section
          aria-label="Truyện tương tự"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-purple-500/15 dark:bg-[#181624]"
        >
          <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
            <BookOpen className="h-5 w-5 text-emerald-500" />
            <span>Truyện tương tự</span>
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {relatedStories.map((related) => (
              <StoryCard key={related.id} story={related} />
            ))}
          </div>
        </section>
      )}

      <DonateModal
        isOpen={donateOpen}
        onClose={() => setDonateOpen(false)}
        vietqr={config.vietqr}
        storyTitle={story.title}
      />
    </div>
  );
}
