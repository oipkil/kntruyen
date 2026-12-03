import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BookOpen, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useBookmarks } from '../hooks/useBookmarks';
import { apiClient } from '../services/apiClient';
import type { ApiResponse, BookmarkDto } from '../types/api';

export const NOTIF_SEEN_AT_KEY = 'wedtruyen_notif_seen_at';

function readLocalSeenAt(): string | null {
  try {
    return localStorage.getItem(NOTIF_SEEN_AT_KEY);
  } catch {
    return null;
  }
}

function writeLocalSeenAt(value: string): void {
  try {
    localStorage.setItem(NOTIF_SEEN_AT_KEY, value);
  } catch {
    // Ignore storage errors
  }
}

function isUnreadBookmark(bookmark: BookmarkDto, seenAt: string | null): boolean {
  if (!bookmark.hasNewChapter) {
    return false;
  }
  if (!seenAt) {
    return true;
  }
  const seenMs = new Date(seenAt).getTime();
  if (Number.isNaN(seenMs)) {
    return true;
  }
  const lastChapterAt =
    bookmark.story.lastChapterAt ?? bookmark.story.latestChapters?.[0]?.publishedAt ?? null;
  if (!lastChapterAt) {
    return false;
  }
  const chapterMs = new Date(lastChapterAt).getTime();
  if (Number.isNaN(chapterMs)) {
    return false;
  }
  return chapterMs > seenMs;
}

export default function NotificationBell() {
  const { user, isAuthenticated } = useAuth();
  const { bookmarks } = useBookmarks();
  const [open, setOpen] = useState(false);
  const [localSeenAt, setLocalSeenAt] = useState<string | null>(() => readLocalSeenAt());
  const [isMarking, setIsMarking] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const effectiveSeenAt = useMemo(() => {
    const candidates = [
      localSeenAt,
      isAuthenticated ? (user?.notificationsSeenAt ?? null) : null,
    ].filter((v): v is string => Boolean(v));
    if (candidates.length === 0) return null;
    return candidates.reduce((latest, cur) =>
      new Date(cur).getTime() > new Date(latest).getTime() ? cur : latest,
    );
  }, [localSeenAt, isAuthenticated, user?.notificationsSeenAt]);

  const unreadBookmarks = useMemo(
    () => bookmarks.filter((item) => isUnreadBookmark(item, effectiveSeenAt)),
    [bookmarks, effectiveSeenAt],
  );

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleMarkAllSeen = async () => {
    const nowIso = new Date().toISOString();
    setLocalSeenAt(nowIso);
    writeLocalSeenAt(nowIso);

    if (!isAuthenticated) {
      return;
    }

    setIsMarking(true);
    try {
      const res = await apiClient.post<ApiResponse<{ seenAt: string }>>('/notifications/seen');
      if (res?.data?.seenAt) {
        setLocalSeenAt(res.data.seenAt);
        writeLocalSeenAt(res.data.seenAt);
      }
    } catch {
      // Giữ mốc local đã cập nhật lạc quan
    } finally {
      setIsMarking(false);
    }
  };

  const unreadCount = unreadBookmarks.length;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0
            ? `Thông báo chương mới (${unreadCount} chưa xem)`
            : 'Thông báo chương mới'
        }
        aria-expanded={open}
        className="relative inline-flex items-center justify-center rounded-full border border-zinc-200 bg-white p-1.5 text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notif-badge"
            className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-zinc-950 shadow-xs"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Danh sách thông báo chương mới"
          className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              Chương mới ({unreadCount})
            </h2>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={isMarking}
                onClick={handleMarkAllSeen}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-50 disabled:opacity-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Đánh dấu đã xem tất cả</span>
              </button>
            )}
          </div>

          {unreadCount === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Không có chương mới nào chưa xem từ truyện đang theo dõi.
              </p>
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
              {unreadBookmarks.map((item) => {
                const latest = item.story.latestChapters?.[0];
                const targetUrl = latest
                  ? `/stories/${item.story.slug}/chapters/${latest.chapterNumber}`
                  : `/stories/${item.story.slug}`;

                return (
                  <li key={item.storyId}>
                    <Link
                      to={targetUrl}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-3 px-4 py-3 transition hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                    >
                      {item.story.coverUrl ? (
                        <img
                          src={item.story.coverUrl}
                          alt={item.story.title}
                          className="h-12 w-9 shrink-0 rounded-md object-cover bg-zinc-200 dark:bg-zinc-800"
                        />
                      ) : (
                        <div className="flex h-12 w-9 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
                          <BookOpen className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          {item.story.title}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          {latest
                            ? `Chương ${latest.chapterNumber}${latest.title ? `: ${latest.title}` : ''}`
                            : 'Có chương mới cập nhật'}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
