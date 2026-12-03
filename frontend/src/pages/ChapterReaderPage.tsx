import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  Home,
  Monitor,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import CommentSection from '../components/CommentSection';
import DonateModal from '../components/DonateModal';
import PromoBannerSlot from '../components/PromoBannerSlot';
import ReportChapterModal from '../components/ReportChapterModal';
import { usePublicConfig } from '../hooks/usePublicConfig';
import { useReadingHistory } from '../hooks/useReadingHistory';
import { useSponsorCooldown } from '../hooks/useSponsorCooldown';
import { useTheme } from '../hooks/useTheme';
import { ApiError, apiClient } from '../services/apiClient';
import type { ApiResponse, ChapterDetailDto, StoryDetailDto } from '../types/api';
import NotFoundPage from './NotFoundPage';

function appendRetryParam(url: string, retryCount: number): string {
  if (retryCount <= 0) {
    return url;
  }
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}retry=${retryCount}`;
}

export default function ChapterReaderPage() {
  const { slug, chapterNumber } = useParams<{ slug: string; chapterNumber: string }>();
  const navigate = useNavigate();
  const { config } = usePublicConfig();
  const { theme, cycleTheme } = useTheme();
  const { getStoryHistory, recordChapterOpen, updateScrollProgress, flushProgress } =
    useReadingHistory();
  const { navigateWithSponsor } = useSponsorCooldown(config.sponsor);

  const [chapter, setChapter] = useState<ChapterDetailDto | null>(null);
  const [storyChapters, setStoryChapters] = useState<StoryDetailDto['chapters']>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [toolbarVisible, setToolbarVisible] = useState<boolean>(true);
  const [donateOpen, setDonateOpen] = useState<boolean>(false);
  const [reportOpen, setReportOpen] = useState<boolean>(false);
  const [erroredPages, setErroredPages] = useState<Record<string, boolean>>({});
  const [retryCounts, setRetryCounts] = useState<Record<string, number>>({});

  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const preloadedChapterIdRef = useRef<string | null>(null);
  const lastScrollYRef = useRef<number>(0);
  const restoredChapterIdRef = useRef<string | null>(null);

  const getStoryHistoryRef = useRef(getStoryHistory);
  getStoryHistoryRef.current = getStoryHistory;
  const recordChapterOpenRef = useRef(recordChapterOpen);
  recordChapterOpenRef.current = recordChapterOpen;
  const updateScrollProgressRef = useRef(updateScrollProgress);
  updateScrollProgressRef.current = updateScrollProgress;
  const flushProgressRef = useRef(flushProgress);
  flushProgressRef.current = flushProgress;

  useEffect(() => {
    if (!slug || !chapterNumber) {
      setNotFound(true);
      setIsLoading(false);
      return;
    }

    let active = true;
    setIsLoading(true);
    setNotFound(false);
    setError(null);
    setErroredPages({});
    setRetryCounts({});
    pageRefs.current = [];

    apiClient
      .get<ApiResponse<ChapterDetailDto>>(`/stories/${slug}/chapters/${chapterNumber}`, {
        skipAuth: true,
      })
      .then((res) => {
        if (!active) return;
        setChapter(res.data);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(err instanceof Error ? err.message : 'Không thể tải chương truyện.');
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    apiClient
      .get<ApiResponse<StoryDetailDto>>(`/stories/${slug}`, { skipAuth: true })
      .then((res) => {
        if (active) {
          setStoryChapters(res.data.chapters);
        }
      })
      .catch(() => {
        // Optional chapter list for selector
      });

    return () => {
      active = false;
      flushProgressRef.current();
    };
  }, [slug, chapterNumber]);

  useEffect(() => {
    if (!chapter) {
      return;
    }

    const existing = getStoryHistoryRef.current(chapter.story.id);
    const shouldRestore =
      existing !== undefined &&
      existing.lastChapterId === chapter.id &&
      restoredChapterIdRef.current !== chapter.id;

    const savedPageIndex = shouldRestore ? existing.pageIndex : 0;
    const savedScrollPercent = shouldRestore ? existing.scrollPercent : 0;

    recordChapterOpenRef.current({
      storyId: chapter.story.id,
      story: {
        title: chapter.story.title,
        slug: chapter.story.slug,
        coverUrl: chapter.story.coverUrl,
      },
      chapterId: chapter.id,
      chapterNumber: chapter.chapterNumber,
    });

    if (shouldRestore) {
      restoredChapterIdRef.current = chapter.id;
      if (savedPageIndex > 0 && savedPageIndex < chapter.pages.length) {
        const targetEl = pageRefs.current[savedPageIndex];
        if (targetEl && typeof targetEl.scrollIntoView === 'function') {
          targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
      } else if (savedScrollPercent > 0 && typeof window !== 'undefined') {
        const maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        if (maxScroll > 0 && typeof window.scrollTo === 'function') {
          window.scrollTo({ top: (savedScrollPercent / 100) * maxScroll });
        }
      }
    }
  }, [chapter]);

  const triggerNextChapterPreload = useCallback(
    async (currentChapter: ChapterDetailDto) => {
      if (
        currentChapter.nextChapterNumber === null ||
        preloadedChapterIdRef.current === currentChapter.id
      ) {
        return;
      }
      preloadedChapterIdRef.current = currentChapter.id;

      try {
        const res = await apiClient.get<ApiResponse<ChapterDetailDto>>(
          `/stories/${currentChapter.story.slug}/chapters/${currentChapter.nextChapterNumber}?preload=1`,
          { skipAuth: true },
        );
        const pagesToPreload = res.data.pages.slice(0, 3);
        for (const page of pagesToPreload) {
          const img = new Image();
          img.src = page.imageUrl;
        }
      } catch {
        // Ignore preload errors silently
      }
    },
    [],
  );

  useEffect(() => {
    if (!chapter || typeof window === 'undefined') {
      return;
    }

    const handleScroll = () => {
      const currentY = window.scrollY;
      const lastY = lastScrollYRef.current;

      if (currentY <= 80) {
        setToolbarVisible(true);
      } else if (currentY > lastY + 10) {
        setToolbarVisible(false);
      } else if (currentY < lastY - 10) {
        setToolbarVisible(true);
      }
      lastScrollYRef.current = currentY;

      const docHeight = document.documentElement.scrollHeight;
      const winHeight = window.innerHeight;
      const maxScroll = Math.max(1, docHeight - winHeight);
      const scrollPercent = Math.min(100, Math.max(0, (currentY / maxScroll) * 100));

      const anchorY = winHeight / 3;
      let currentPageIndex = 0;
      for (let i = 0; i < pageRefs.current.length; i += 1) {
        const el = pageRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= anchorY) {
          currentPageIndex = i;
        } else {
          break;
        }
      }

      updateScrollProgressRef.current({
        storyId: chapter.story.id,
        story: {
          title: chapter.story.title,
          slug: chapter.story.slug,
          coverUrl: chapter.story.coverUrl,
        },
        chapterId: chapter.id,
        chapterNumber: chapter.chapterNumber,
        pageIndex: currentPageIndex,
        scrollPercent,
      });

      const nearEndByPage =
        chapter.pages.length > 0 && currentPageIndex >= Math.max(0, chapter.pages.length - 5);
      if (scrollPercent >= 70 || nearEndByPage) {
        void triggerNextChapterPreload(chapter);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [chapter, triggerNextChapterPreload]);

  const goToPrevChapter = useCallback(() => {
    if (!chapter || chapter.prevChapterNumber === null) return;
    navigate(`/stories/${chapter.story.slug}/chapters/${chapter.prevChapterNumber}`);
  }, [chapter, navigate]);

  const goToNextChapter = useCallback(() => {
    if (!chapter || chapter.nextChapterNumber === null) return;
    const targetNum = chapter.nextChapterNumber;
    navigateWithSponsor(() => {
      navigate(`/stories/${chapter.story.slug}/chapters/${targetNum}`);
    });
  }, [chapter, navigate, navigateWithSponsor]);

  useEffect(() => {
    if (!chapter || typeof window === 'undefined') {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'ArrowLeft') {
        goToPrevChapter();
      } else if (event.key === 'ArrowRight') {
        goToNextChapter();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [chapter, goToPrevChapter, goToNextChapter]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[800px] space-y-2 py-8">
        <div className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-[60vh] animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (notFound || !chapter) {
    return <NotFoundPage />;
  }

  if (error) {
    return (
      <div className="mx-auto max-w-md py-12 text-center">
        <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
        <Link
          to={`/stories/${slug}`}
          className="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
        >
          Quay lại trang truyện
        </Link>
      </div>
    );
  }

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  const handleRetryImage = (pageId: string) => {
    setErroredPages((prev) => ({ ...prev, [pageId]: false }));
    setRetryCounts((prev) => ({ ...prev, [pageId]: (prev[pageId] ?? 0) + 1 }));
  };

  return (
    <div className="min-h-screen bg-slate-100 pb-16 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header
        data-toolbar-visible={toolbarVisible ? 'true' : 'false'}
        className={`fixed top-0 right-0 left-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900/95 ${
          toolbarVisible ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              to="/"
              aria-label="Trang chủ"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Home className="h-4 w-4" />
            </Link>
            <Link
              to={`/stories/${chapter.story.slug}`}
              className="inline-flex min-w-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-slate-900 hover:bg-slate-100 dark:text-white dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="truncate">{chapter.story.title}</span>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {storyChapters.length > 0 ? (
              <select
                aria-label="Chọn chương nhanh"
                value={chapter.chapterNumber}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  if (Number.isFinite(num)) {
                    navigate(`/stories/${chapter.story.slug}/chapters/${num}`);
                  }
                }}
                className="max-w-44 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 focus:border-indigo-500 focus:outline-none dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
              >
                {storyChapters.map((ch) => (
                  <option key={ch.id} value={ch.chapterNumber}>
                    Chương {ch.chapterNumber}
                    {ch.title ? `: ${ch.title}` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                Chương {chapter.chapterNumber}
              </span>
            )}
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              aria-label="Báo lỗi chương"
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
            >
              <Flag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Báo lỗi</span>
            </button>
            <button
              type="button"
              onClick={cycleTheme}
              aria-label="Đổi giao diện sáng/tối"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ThemeIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="pt-14">
        <div
          data-testid="reader-image-strip"
          onClick={(e) => {
            const target = e.target as HTMLElement;
            if (!target.closest('button, a, select')) {
              setToolbarVisible((prev) => !prev);
            }
          }}
          className="mx-auto flex w-full max-w-[800px] flex-col gap-0 bg-black"
        >
          {chapter.pages.map((page, index) => {
            const isErrored = Boolean(erroredPages[page.id]);
            const retryCount = retryCounts[page.id] ?? 0;
            const imgSrc = appendRetryParam(page.imageUrl, retryCount);
            const hasDimensions = page.width !== null && page.height !== null;

            return (
              <div
                key={page.id}
                ref={(el) => {
                  pageRefs.current[index] = el;
                }}
                data-page-index={index}
                className="m-0 w-full p-0"
              >
                {isErrored ? (
                  <div className="flex min-h-48 flex-col items-center justify-center gap-3 border-y border-slate-800 bg-slate-900 px-4 py-8 text-center text-slate-200">
                    <AlertTriangle className="h-7 w-7 text-amber-400" />
                    <p className="text-sm font-medium">
                      Không tải được ảnh trang #{page.pageNumber}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleRetryImage(page.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Tải lại ảnh</span>
                    </button>
                  </div>
                ) : (
                  <img
                    src={imgSrc}
                    alt={`${chapter.story.title} - Chương ${chapter.chapterNumber} - Trang ${page.pageNumber}`}
                    width={hasDimensions ? (page.width ?? undefined) : undefined}
                    height={hasDimensions ? (page.height ?? undefined) : undefined}
                    style={
                      hasDimensions
                        ? { aspectRatio: `${page.width} / ${page.height}` }
                        : undefined
                    }
                    loading={index < 3 ? 'eager' : 'lazy'}
                    decoding="async"
                    onError={() =>
                      setErroredPages((prev) => ({ ...prev, [page.id]: true }))
                    }
                    className="m-0 block h-auto w-full select-none"
                  />
                )}
              </div>
            );
          })}
        </div>

        <section
          aria-label="Trạm dừng cuối chương"
          className="mx-auto mt-6 max-w-[800px] space-y-6 px-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              disabled={chapter.prevChapterNumber === null}
              onClick={goToPrevChapter}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Chương trước</span>
            </button>

            {storyChapters.length > 0 && (
              <select
                aria-label="Chọn chương"
                value={chapter.chapterNumber}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  if (Number.isFinite(num)) {
                    navigate(`/stories/${chapter.story.slug}/chapters/${num}`);
                  }
                }}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {storyChapters.map((ch) => (
                  <option key={ch.id} value={ch.chapterNumber}>
                    Chương {ch.chapterNumber}
                    {ch.title ? `: ${ch.title}` : ''}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              disabled={chapter.nextChapterNumber === null}
              onClick={goToNextChapter}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>Chương tiếp</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {config.vietqr.enabled && (
            <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 sm:flex-row dark:border-rose-900/50 dark:bg-rose-950/30">
              <div className="text-center sm:text-left">
                <p className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                  Yêu thích bộ truyện này?
                </p>
                <p className="text-xs text-rose-700 dark:text-rose-300">
                  Mời nhóm dịch một ly cà phê qua VietQR nhé!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDonateOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-rose-700"
              >
                <Heart className="h-4 w-4" />
                <span>Ủng hộ (VietQR)</span>
              </button>
            </div>
          )}

          <PromoBannerSlot banners={config.banners.chapterEnd} position="CHAPTER_END" />

          <CommentSection chapterId={chapter.id} />
        </section>
      </div>

      <nav
        aria-label="Thanh điều hướng nhanh"
        className={`fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200/80 bg-white/95 backdrop-blur transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900/95 ${
          toolbarVisible ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-2">
          <button
            type="button"
            disabled={chapter.prevChapterNumber === null}
            onClick={goToPrevChapter}
            className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Trước</span>
          </button>

          <Link
            to={`/stories/${chapter.story.slug}`}
            className="text-xs font-semibold text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400"
          >
            Danh sách chương
          </Link>

          <button
            type="button"
            disabled={chapter.nextChapterNumber === null}
            onClick={goToNextChapter}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
          >
            <span>Sau</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </nav>

      <DonateModal
        isOpen={donateOpen}
        onClose={() => setDonateOpen(false)}
        vietqr={config.vietqr}
        storyTitle={chapter.story.title}
      />

      <ReportChapterModal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        chapterId={chapter.id}
        storyTitle={chapter.story.title}
        chapterNumber={chapter.chapterNumber}
      />
    </div>
  );
}
