import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Flame,
  Play,
  Sparkles,
} from 'lucide-react';
import type { StorySummaryDto } from '../types/api';
import { formatViews } from './StoryCard';

interface SpotlightCarouselProps {
  stories: StorySummaryDto[];
}

function getCircularDiff(index: number, activeIndex: number, count: number): number {
  let diff = index - activeIndex;
  if (count > 2) {
    if (diff > count / 2) diff -= count;
    if (diff < -count / 2) diff += count;
  }
  return diff;
}

export default function SpotlightCarousel({ stories }: SpotlightCarouselProps) {
  const items = stories.slice(0, 8);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef<number>(0);
  const lastDeltaRef = useRef<number>(0);
  const maxDeltaRef = useRef<number>(0);
  const suppressClickRef = useRef<boolean>(false);

  const count = items.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const activeStory = items[safeIndex];

  useEffect(() => {
    if (count <= 1 || isHovered || isDragging) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [count, isHovered, isDragging]);

  const goPrev = () => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
  };

  const goNext = () => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev + 1) % count);
  };

  const resetDragState = () => {
    pointerIdRef.current = null;
    setIsDragging(false);
    setDragOffset(0);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    lastDeltaRef.current = 0;
    maxDeltaRef.current = 0;
    suppressClickRef.current = false;
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;

    const rawDelta = e.clientX - startXRef.current;
    lastDeltaRef.current = rawDelta;
    const absDelta = Math.abs(rawDelta);
    if (absDelta > maxDeltaRef.current) {
      maxDeltaRef.current = absDelta;
    }

    if (absDelta > 8) {
      suppressClickRef.current = true;
      if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if pointer capture is unavailable in the current environment
        }
      }
    }

    const clampedOffset = Math.max(-140, Math.min(140, rawDelta));
    setDragOffset(clampedOffset);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture was already released
      }
    }

    const deltaX = lastDeltaRef.current;
    if (maxDeltaRef.current > 8) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }

    resetDragState();

    if (deltaX <= -36) {
      goNext();
    } else if (deltaX >= 36) {
      goPrev();
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture was already released
      }
    }

    suppressClickRef.current = false;
    resetDragState();
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      resetDragState();
    }
  };

  const handleTrackClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  const handleImageError = (storyId: string) => {
    setFailedImages((prev) => ({ ...prev, [storyId]: true }));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  if (count === 0) {
    return (
      <section
        aria-label="Tiêu điểm Webtoon"
        className="relative flex min-h-[220px] items-center overflow-hidden rounded-2xl border border-slate-200/80 bg-[#0F0E17] px-5 py-7 text-white shadow-lg sm:min-h-[260px] sm:px-8 dark:border-purple-500/20"
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-purple-950/60 via-[#0F0E17] to-emerald-950/40" />
        <div className="relative max-w-2xl space-y-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-emerald-400 uppercase sm:px-3 sm:py-1 sm:text-[11px]">
              <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              <span>Webtoon Cuộn Dọc</span>
            </div>
            <h1 className="font-display text-sm font-extrabold tracking-widest text-emerald-400 uppercase">
              KNTruyen
            </h1>
          </div>
          <p className="font-display text-xl leading-tight font-extrabold tracking-tight text-white sm:text-3xl">
            Kho Webtoon Cuộn Dọc Tốc Độ Cao
          </p>
          <p className="line-clamp-2 max-w-xl text-xs text-zinc-300 sm:text-sm">
            Đọc truyện tranh Webtoon tốc độ cao, tự động lưu tiến độ trên mọi thiết bị.
          </p>
          <div className="pt-1">
            <Link
              to="/search"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-emerald-500 px-5 py-2 text-xs font-bold text-zinc-950 shadow-[0_8px_24px_-4px_rgba(16,185,129,0.5)] transition hover:bg-emerald-400 sm:min-h-[44px] sm:text-sm"
            >
              <span>Khám phá kho truyện</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Tiêu điểm Webtoon"
      aria-roledescription="carousel"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-[#0F0E17] px-3 py-4 text-white shadow-xl sm:px-6 sm:py-6 dark:border-purple-500/20"
    >
      {items.map((story, idx) => {
        const diff = getCircularDiff(idx, safeIndex, count);
        if (Math.abs(diff) > 1 || !story.coverUrl || failedImages[story.id]) {
          return null;
        }
        return (
          <img
            key={`bg-${story.id}`}
            src={story.coverUrl}
            alt=""
            aria-hidden="true"
            draggable={false}
            className={`pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover blur-[6px] will-change-[opacity] transform-gpu transition-opacity duration-500 ease-out ${
              idx === safeIndex ? 'opacity-65' : 'opacity-0'
            }`}
          />
        );
      })}
      <div className="pointer-events-none absolute inset-0 bg-[#0F0E17]/25" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F0E17]/85 via-transparent to-[#0F0E17]/35" />

      <div className="relative z-10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-emerald-400 uppercase sm:px-3 sm:py-1 sm:text-[11px]">
              <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              <span>Tiêu điểm Webtoon</span>
            </div>
            <h1 className="font-display text-sm font-extrabold tracking-widest text-emerald-400 uppercase">
              KNTruyen
            </h1>
          </div>

          <Link
            to="/search"
            className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm transition hover:border-emerald-400/60 hover:bg-emerald-500/20 hover:text-emerald-300"
          >
            <span>Khám phá →</span>
          </Link>
        </div>

        <div className="lg:grid lg:grid-cols-12 lg:items-center lg:gap-8">
          {activeStory && (
            <div
              key={activeStory.id}
              className="animate-fade-up hidden pr-4 lg:col-span-6 lg:flex lg:flex-col lg:items-start lg:gap-4"
            >
              <h2 className="line-clamp-2 font-display text-2xl leading-tight font-extrabold text-white xl:text-3xl">
                {activeStory.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-zinc-200 xl:text-sm">
                {(activeStory.ratingCount ?? 0) > 0 && (
                  <>
                    <span className="inline-flex items-center gap-1 font-bold tabular-nums text-amber-300">
                      <span>★</span>
                      <span>{Number(activeStory.ratingAvg ?? 0).toFixed(1)}</span>
                    </span>
                    <span aria-hidden="true" className="text-white/40">
                      ·
                    </span>
                  </>
                )}
                <span className="tabular-nums">
                  {formatViews(activeStory.totalViews)} lượt xem
                </span>
                {activeStory.latestChapters[0] && (
                  <>
                    <span aria-hidden="true" className="text-white/40">
                      ·
                    </span>
                    <span className="tabular-nums">
                      Chương {activeStory.latestChapters[0].chapterNumber} mới nhất
                    </span>
                  </>
                )}
                {activeStory.author && (
                  <>
                    <span aria-hidden="true" className="text-white/40">
                      ·
                    </span>
                    <span className="truncate">{activeStory.author}</span>
                  </>
                )}
              </div>

              {activeStory.genres.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {activeStory.genres.slice(0, 3).map((genre) => (
                    <Link
                      key={genre.id}
                      to={`/search?genre=${genre.slug}`}
                      className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-zinc-100 backdrop-blur-sm transition hover:border-emerald-400/60 hover:bg-emerald-500/20"
                    >
                      {genre.name}
                    </Link>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={
                    activeStory.latestChapters[0]
                      ? `/stories/${activeStory.slug}/chapters/${activeStory.latestChapters[0].chapterNumber}`
                      : `/stories/${activeStory.slug}`
                  }
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-bold text-zinc-950 shadow-[0_8px_24px_-4px_rgba(16,185,129,0.45)] transition hover:bg-emerald-400"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Đọc ngay</span>
                </Link>
                <Link
                  to={`/stories/${activeStory.slug}`}
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:border-white/40 hover:bg-white/20"
                >
                  <span>Chi tiết truyện</span>
                </Link>
              </div>
            </div>
          )}

          <div className="lg:col-span-6">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              onPointerLeave={handlePointerLeave}
              onClickCapture={handleTrackClickCapture}
              className="relative flex h-64 w-full touch-pan-y select-none items-center justify-center overflow-hidden py-1 cursor-grab active:cursor-grabbing sm:h-84 sm:py-2"
            >
          {items.map((story, idx) => {
            const diff = getCircularDiff(idx, safeIndex, count);

            const isCenter = diff === 0;
            const isSide = Math.abs(diff) === 1;
            const isOffstage = Math.abs(diff) >= 2;

            let transform: string;
            let opacity: number;
            let zIndex: number;

            if (isCenter) {
              transform = `translate3d(${dragOffset}px, 0, 0) scale(1)`;
              opacity = 1;
              zIndex = 20;
            } else if (diff === -1) {
              transform = `translate3d(calc(-105% + ${dragOffset}px), 0, 0) scale(0.82)`;
              opacity = 0.6;
              zIndex = 10;
            } else if (diff === 1) {
              transform = `translate3d(calc(105% + ${dragOffset}px), 0, 0) scale(0.82)`;
              opacity = 0.6;
              zIndex = 10;
            } else {
              transform = `translate3d(${diff > 0 ? '185%' : '-185%'}, 0, 0) scale(0.68)`;
              opacity = 0;
              zIndex = 0;
            }

            const hasRating = (story.ratingCount ?? 0) > 0;
            const latestChapter = story.latestChapters[0];
            const genresText = story.genres
              .slice(0, 2)
              .map((g) => g.name)
              .join(' · ');

            return (
              <Link
                key={story.id}
                to={`/stories/${story.slug}`}
                draggable={false}
                tabIndex={isOffstage ? -1 : 0}
                aria-hidden={isOffstage || undefined}
                aria-label={isSide ? `Xem ${story.title}` : undefined}
                onClick={(e) => {
                  if (!isCenter) {
                    e.preventDefault();
                    if (isSide) {
                      setActiveIndex(idx);
                    }
                  }
                }}
                style={{
                  position: 'absolute',
                  transform,
                  opacity,
                  zIndex,
                  pointerEvents: isOffstage ? 'none' : 'auto',
                  willChange: 'transform, opacity',
                  transition: isDragging
                    ? 'none'
                    : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className={`group h-60 w-44 shrink-0 overflow-hidden rounded-xl bg-zinc-900 transform-gpu sm:h-80 sm:w-56 ${
                  isCenter
                    ? 'shadow-2xl ring-2 ring-emerald-500/50 hover:ring-emerald-400'
                    : 'cursor-pointer border border-white/15 shadow-lg hover:opacity-85'
                }`}
              >
                {story.coverUrl && !failedImages[story.id] ? (
                  <img
                    src={story.coverUrl}
                    alt={story.title}
                    width={224}
                    height={320}
                    draggable={false}
                    className={`h-full w-full object-cover ${
                      isCenter ? 'transition duration-500 group-hover:scale-105' : ''
                    }`}
                    onError={() => handleImageError(story.id)}
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-zinc-400">
                    <BookOpen className="h-10 w-10" />
                    {isCenter && <span className="text-xs">Chưa có bìa</span>}
                  </div>
                )}

                {isCenter && (
                  <div className="absolute top-2.5 left-2.5 z-10">
                    {hasRating ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-xs font-bold tabular-nums text-amber-300 backdrop-blur-sm">
                        <span>★</span>
                        <span>{Number(story.ratingAvg ?? 0).toFixed(1)}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-xs font-bold text-amber-300 backdrop-blur-sm">
                        <Flame className="h-3 w-3 text-amber-300" />
                        <span>Hot</span>
                      </span>
                    )}
                  </div>
                )}

                <div
                  className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t ${
                    isCenter
                      ? 'h-32 from-black/95 via-black/45 to-transparent'
                      : 'inset-0 from-black/75 via-transparent to-transparent'
                  }`}
                />

                {isCenter && (
                  <div className="absolute inset-x-0 bottom-0 z-10 space-y-1 p-3">
                    <p className="line-clamp-2 font-display text-sm leading-tight font-extrabold text-white drop-shadow sm:text-base">
                      {story.title}
                    </p>
                    {(latestChapter || genresText) && (
                      <p className="line-clamp-1 text-[11px] font-medium tabular-nums text-zinc-300">
                        {[
                          latestChapter ? `Chương ${latestChapter.chapterNumber}` : null,
                          genresText || null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                )}
              </Link>
            );
          })}
        </div>

        {count >= 2 && (
          <div className="flex items-center justify-center gap-1.5 pt-1" role="tablist" aria-label="Chọn truyện tiêu điểm">
            {items.map((story, idx) => {
              const isActive = idx === safeIndex;
              return (
                <button
                  key={story.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Chuyển đến ${story.title}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`h-2 rounded-full transition-all ${
                    isActive
                      ? 'w-6 bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.7)]'
                      : 'w-2 bg-white/30 hover:bg-white/60'
                  }`}
                />
              );
            })}
          </div>
        )}
          </div>
        </div>
      </div>
    </section>
  );
}
