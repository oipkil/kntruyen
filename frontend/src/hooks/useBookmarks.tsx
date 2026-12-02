import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiClient } from '../services/apiClient';
import type { ApiResponse, BookmarkDto, BookmarkStoryRef } from '../types/api';
import { useAuth } from './useAuth';

export const BOOKMARKS_STORAGE_KEY = 'wedtruyen_bookmarks';
export const MAX_BOOKMARKS = 200;

interface BookmarksContextValue {
  bookmarks: BookmarkDto[];
  isLoading: boolean;
  isBookmarked: (storyId: string) => boolean;
  toggleBookmark: (storyId: string, story: BookmarkStoryRef) => Promise<void>;
}

const BookmarksContext = createContext<BookmarksContextValue | null>(null);

function sortAndLimit(items: BookmarkDto[]): BookmarkDto[] {
  return [...items]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, MAX_BOOKMARKS);
}

function readLocalBookmarks(): BookmarkDto[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return sortAndLimit(
      parsed.filter(
        (item): item is BookmarkDto =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as BookmarkDto).storyId === 'string' &&
          typeof (item as BookmarkDto).createdAt === 'string' &&
          typeof (item as BookmarkDto).story === 'object' &&
          (item as BookmarkDto).story !== null,
      ),
    );
  } catch {
    return [];
  }
}

function writeLocalBookmarks(items: BookmarkDto[]): void {
  try {
    const payload = sortAndLimit(items).map((item) => ({
      storyId: item.storyId,
      story: {
        title: item.story.title,
        slug: item.story.slug,
        coverUrl: item.story.coverUrl,
      },
      createdAt: item.createdAt,
    }));
    localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // BR-028: storage lỗi -> chỉ giữ state trong bộ nhớ
  }
}

function clearLocalBookmarks(): void {
  try {
    localStorage.removeItem(BOOKMARKS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function BookmarksProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [bookmarks, setBookmarks] = useState<BookmarkDto[]>(() => readLocalBookmarks());
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const bookmarksRef = useRef<BookmarkDto[]>(bookmarks);
  bookmarksRef.current = bookmarks;
  const isAuthRef = useRef<boolean>(isAuthenticated);
  isAuthRef.current = isAuthenticated;
  const lastSyncedUserIdRef = useRef<string | null>(null);

  const applyState = useCallback((items: BookmarkDto[]) => {
    bookmarksRef.current = items;
    setBookmarks(items);
  }, []);

  // UC-15 / BR-029: hợp nhất Tủ truyện local lên server khi đăng nhập
  useEffect(() => {
    if (user?.id && lastSyncedUserIdRef.current !== user.id) {
      lastSyncedUserIdRef.current = user.id;
      let active = true;
      setIsLoading(true);
      const localItems = bookmarksRef.current.slice(0, MAX_BOOKMARKS).map((item) => ({
        storyId: item.storyId,
        createdAt: item.createdAt,
      }));
      apiClient
        .post<ApiResponse<BookmarkDto[]>>('/bookmarks/sync', { items: localItems })
        .then((res) => {
          if (!active) return;
          applyState(sortAndLimit(res.data));
          clearLocalBookmarks();
        })
        .catch(() => {
          // Giữ danh sách local; thử lại ở lần đăng nhập sau
          if (active) lastSyncedUserIdRef.current = null;
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
      return () => {
        active = false;
      };
    }
    if (!user) {
      if (lastSyncedUserIdRef.current !== null) {
        lastSyncedUserIdRef.current = null;
        applyState(readLocalBookmarks());
      }
    }
    return undefined;
  }, [user, applyState]);

  const isBookmarked = useCallback(
    (storyId: string) => bookmarks.some((item) => item.storyId === storyId),
    [bookmarks],
  );

  const toggleBookmark = useCallback(
    async (storyId: string, story: BookmarkStoryRef) => {
      const previous = bookmarksRef.current;
      const exists = previous.some((item) => item.storyId === storyId);
      const next = exists
        ? previous.filter((item) => item.storyId !== storyId)
        : sortAndLimit([
            {
              storyId,
              createdAt: new Date().toISOString(),
              hasNewChapter: false,
              story,
            },
            ...previous,
          ]);

      // Optimistic update (UC-13)
      applyState(next);

      if (!isAuthRef.current) {
        // EX-021: khách chỉ dùng localStorage, không gọi API
        writeLocalBookmarks(next);
        return;
      }

      try {
        if (exists) {
          await apiClient.delete<ApiResponse<{ deleted: boolean }>>(`/bookmarks/${storyId}`);
        } else {
          const res = await apiClient.put<ApiResponse<BookmarkDto>>(`/bookmarks/${storyId}`);
          const saved = res.data;
          applyState(
            sortAndLimit(
              bookmarksRef.current.map((item) => (item.storyId === storyId ? saved : item)),
            ),
          );
        }
      } catch {
        applyState(previous);
      }
    },
    [applyState],
  );

  const value = useMemo<BookmarksContextValue>(
    () => ({ bookmarks, isLoading, isBookmarked, toggleBookmark }),
    [bookmarks, isLoading, isBookmarked, toggleBookmark],
  );

  return <BookmarksContext.Provider value={value}>{children}</BookmarksContext.Provider>;
}

export function useBookmarks(): BookmarksContextValue {
  const ctx = useContext(BookmarksContext);
  if (!ctx) {
    throw new Error('useBookmarks must be used within a BookmarksProvider');
  }
  return ctx;
}
