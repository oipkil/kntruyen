import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BookOpen, Eye, Heart, ListOrdered, Play, User } from 'lucide-react';
import BookmarkButton from '../components/BookmarkButton';
import DonateModal from '../components/DonateModal';
import { formatViews } from '../components/StoryCard';
import { usePublicConfig } from '../hooks/usePublicConfig';
import { useReadingHistory } from '../hooks/useReadingHistory';
import { useSponsorCooldown } from '../hooks/useSponsorCooldown';
import { ApiError, apiClient } from '../services/apiClient';
import type { ApiResponse, StoryDetailDto } from '../types/api';
import NotFoundPage from './NotFoundPage';

export default function StoryDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { config } = usePublicConfig();
  const { getStoryHistory } = useReadingHistory();
  const { navigateWithSponsor } = useSponsorCooldown(config.sponsor);

  const [story, setStory] = useState<StoryDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [donateOpen, setDonateOpen] = useState<boolean>(false);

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

    return () => {
      active = false;
    };
  }, [slug]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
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
  const chapters = story.chapters;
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
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-6 sm:flex-row">
          <div className="mx-auto w-44 shrink-0 sm:mx-0 sm:w-48">
            <div className="aspect-[3/4] overflow-hidden rounded-xl bg-slate-200 shadow-md dark:bg-slate-800">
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
                      : 'bg-zinc-900 text-white dark:bg-zinc-800'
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
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-indigo-950/60"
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

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {chapters.length === 0 ? (
                <button
                  type="button"
                  disabled
                  className="cursor-not-allowed rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400"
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
                      className="rounded-full border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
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
                      className="rounded-full border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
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

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-zinc-900 dark:text-white">
            <ListOrdered className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <span>Danh sách chương ({chapters.length})</span>
          </h2>
        </div>

        {chapters.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Truyện đang cập nhật chương mới.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {chapters.map((ch) => {
              const isRead = readChapterIds.has(ch.id);
              return (
                <li key={ch.id}>
                  <Link
                    to={`/stories/${story.slug}/chapters/${ch.chapterNumber}`}
                    data-read={isRead ? 'true' : 'false'}
                    className={`flex items-center justify-between gap-4 rounded-xl border px-3.5 py-2.5 text-sm transition hover:border-emerald-500/50 hover:bg-emerald-50/50 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-950/20 ${
                      isRead
                        ? 'border-zinc-100 bg-zinc-50/50 text-zinc-400 opacity-60 dark:border-zinc-800/60 dark:bg-zinc-900/40 dark:text-zinc-500'
                        : 'border-zinc-200/80 bg-white font-semibold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0">Chương {ch.chapterNumber}</span>
                      {ch.title && (
                        <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                          — {ch.title}
                        </span>
                      )}
                      {isRead && (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          Đã đọc
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">
                      {formatViews(ch.viewCount)} lượt xem
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <DonateModal
        isOpen={donateOpen}
        onClose={() => setDonateOpen(false)}
        vietqr={config.vietqr}
        storyTitle={story.title}
      />
    </div>
  );
}
