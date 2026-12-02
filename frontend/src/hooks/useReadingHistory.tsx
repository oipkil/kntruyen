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
import type { ApiResponse, ReadingHistoryItemDto } from '../types/api';
import { useAuth } from './useAuth';

export const GUEST_HISTORY_STORAGE_KEY = 'wedtruyen_guest_history';
export const MAX_HISTORY_ITEMS = 100;
export const FALLBACK_HISTORY_ITEMS = 50;
export const HISTORY_DEBOUNCE_MS = 2000;

export interface RecordChapterOpenParams {
  storyId: string;
  story?: {
    title: string;
    slug: string;
    coverUrl: string | null;
  };
  chapterId: string;
  chapterNumber: number;
  pageIndex?: number;
  scrollPercent?: number;
}

export interface UpdateScrollProgressParams {
  storyId: string;
  story?: {
    title: string;
    slug: string;
    coverUrl: string | null;
  };
  chapterId: string;
  chapterNumber: number;
  pageIndex: number;
  scrollPercent: number;
}

interface ReadingHistoryContextValue {
  history: ReadingHistoryItemDto[];
  isSyncing: boolean;
  hasPendingSync: boolean;
  recordChapterOpen: (params: RecordChapterOpenParams) => void;
  updateScrollProgress: (params: UpdateScrollProgressParams) => void;
  flushProgress: () => void;
  getStoryHistory: (storyId: string) => ReadingHistoryItemDto | undefined;
  syncWithServer: () => Promise<void>;
}

const ReadingHistoryContext = createContext<ReadingHistoryContextValue | null>(null);

function sortAndLimitHistory(items: ReadingHistoryItemDto[]): ReadingHistoryItemDto[] {
  return [...items]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, MAX_HISTORY_ITEMS);
}

function readLocalHistory(): ReadingHistoryItemDto[] {
  try {
    const raw = localStorage.getItem(GUEST_HISTORY_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return sortAndLimitHistory(
      parsed.filter(
        (item): item is ReadingHistoryItemDto =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as ReadingHistoryItemDto).storyId === 'string' &&
          typeof (item as ReadingHistoryItemDto).lastChapterId === 'string',
      ),
    );
  } catch {
    return [];
  }
}

function writeLocalHistory(items: ReadingHistoryItemDto[]): void {
  const limited = sortAndLimitHistory(items);
  try {
    localStorage.setItem(GUEST_HISTORY_STORAGE_KEY, JSON.stringify(limited));
  } catch {
    // EX-005: QuotaExceededError fallback -> trim to 50 newest items and retry
    try {
      localStorage.setItem(
        GUEST_HISTORY_STORAGE_KEY,
        JSON.stringify(limited.slice(0, FALLBACK_HISTORY_ITEMS)),
      );
    } catch {
      // Storage completely disabled; keep in-memory state only
    }
  }
}

function mergeUpsertItem(
  current: ReadingHistoryItemDto[],
  nextItem: ReadingHistoryItemDto,
): ReadingHistoryItemDto[] {
  const existing = current.find((item) => item.storyId === nextItem.storyId);
  const mergedReadIds = existing
    ? Array.from(new Set([...existing.readChapterIds, ...nextItem.readChapterIds]))
    : Array.from(new Set(nextItem.readChapterIds));

  const merged: ReadingHistoryItemDto = {
    ...nextItem,
    story: nextItem.story ?? existing?.story,
    readChapterIds: mergedReadIds,
  };

  const filtered = current.filter((item) => item.storyId !== nextItem.storyId);
  return sortAndLimitHistory([merged, ...filtered]);
}

export function ReadingHistoryProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [history, setHistory] = useState<ReadingHistoryItemDto[]>(() => readLocalHistory());
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [hasPendingSync, setHasPendingSync] = useState<boolean>(false);

  const historyRef = useRef<ReadingHistoryItemDto[]>(history);
  historyRef.current = history;

  const isAuthRef = useRef<boolean>(isAuthenticated);
  isAuthRef.current = isAuthenticated;

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingScrollRef = useRef<UpdateScrollProgressParams | null>(null);
  const lastSyncedUserIdRef = useRef<string | null>(null);

  const persistRemoteItem = useCallback(async (item: ReadingHistoryItemDto) => {
    if (!isAuthRef.current) {
      return;
    }
    try {
      await apiClient.put<ApiResponse<ReadingHistoryItemDto>>(`/history/${item.storyId}`, {
        lastChapterId: item.lastChapterId,
        pageIndex: item.pageIndex,
        scrollPercent: item.scrollPercent,
        readChapterIds: item.readChapterIds,
        updatedAt: item.updatedAt,
      });
      setHasPendingSync(false);
    } catch {
      // EX-005 / SM-05: Keep local record and mark pending sync
      setHasPendingSync(true);
    }
  }, []);

  const commitItem = useCallback(
    (item: ReadingHistoryItemDto) => {
      const updated = mergeUpsertItem(historyRef.current, item);
      historyRef.current = updated;
      setHistory(updated);
      writeLocalHistory(updated);
      void persistRemoteItem(item);
    },
    [persistRemoteItem],
  );

  const flushProgress = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const pending = pendingScrollRef.current;
    if (!pending) {
      return;
    }
    pendingScrollRef.current = null;

    const existing = historyRef.current.find((item) => item.storyId === pending.storyId);
    const readChapterIds = existing
      ? Array.from(new Set([...existing.readChapterIds, pending.chapterId]))
      : [pending.chapterId];

    const nextItem: ReadingHistoryItemDto = {
      storyId: pending.storyId,
      story: pending.story ?? existing?.story,
      lastChapterId: pending.chapterId,
      lastChapterNumber: pending.chapterNumber,
      pageIndex: Math.max(0, Math.floor(pending.pageIndex)),
      scrollPercent: Math.min(100, Math.max(0, pending.scrollPercent)),
      readChapterIds,
      updatedAt: new Date().toISOString(),
    };

    commitItem(nextItem);
  }, [commitItem]);

  const recordChapterOpen = useCallback(
    (params: RecordChapterOpenParams) => {
      if (
        pendingScrollRef.current &&
        pendingScrollRef.current.storyId === params.storyId &&
        pendingScrollRef.current.chapterId !== params.chapterId
      ) {
        flushProgress();
      } else if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
        pendingScrollRef.current = null;
      }

      const existing = historyRef.current.find((item) => item.storyId === params.storyId);
      const readChapterIds = existing
        ? Array.from(new Set([...existing.readChapterIds, params.chapterId]))
        : [params.chapterId];

      const isSameChapter = existing?.lastChapterId === params.chapterId;

      const nextItem: ReadingHistoryItemDto = {
        storyId: params.storyId,
        story: params.story ?? existing?.story,
        lastChapterId: params.chapterId,
        lastChapterNumber: params.chapterNumber,
        pageIndex: params.pageIndex ?? (isSameChapter ? existing.pageIndex : 0),
        scrollPercent: params.scrollPercent ?? (isSameChapter ? existing.scrollPercent : 0),
        readChapterIds,
        updatedAt: new Date().toISOString(),
      };

      commitItem(nextItem);
    },
    [commitItem, flushProgress],
  );

  const updateScrollProgress = useCallback(
    (params: UpdateScrollProgressParams) => {
      pendingScrollRef.current = params;
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        flushProgress();
      }, HISTORY_DEBOUNCE_MS);
    },
    [flushProgress],
  );

  const syncWithServer = useCallback(async () => {
    if (!isAuthRef.current) {
      return;
    }
    setIsSyncing(true);
    try {
      const localItems = historyRef.current.slice(0, MAX_HISTORY_ITEMS).map((item) => ({
        storyId: item.storyId,
        lastChapterId: item.lastChapterId,
        pageIndex: item.pageIndex,
        scrollPercent: item.scrollPercent,
        readChapterIds: item.readChapterIds,
        updatedAt: item.updatedAt,
      }));

      const res = await apiClient.post<ApiResponse<ReadingHistoryItemDto[]>>('/history/sync', {
        items: localItems,
      });

      const merged = sortAndLimitHistory(res.data);
      historyRef.current = merged;
      setHistory(merged);
      writeLocalHistory(merged);
      setHasPendingSync(false);
    } catch {
      setHasPendingSync(true);
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (user?.id && lastSyncedUserIdRef.current !== user.id) {
      lastSyncedUserIdRef.current = user.id;
      void syncWithServer();
    } else if (!user) {
      lastSyncedUserIdRef.current = null;
    }
  }, [user, syncWithServer]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handlePageHide = () => {
      flushProgress();
    };

    const handleOnline = () => {
      if (isAuthRef.current && hasPendingSync) {
        void syncWithServer();
      }
    };

    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('online', handleOnline);
      flushProgress();
    };
  }, [flushProgress, hasPendingSync, syncWithServer]);

  const getStoryHistory = useCallback(
    (storyId: string) => history.find((item) => item.storyId === storyId),
    [history],
  );

  const value = useMemo<ReadingHistoryContextValue>(
    () => ({
      history,
      isSyncing,
      hasPendingSync,
      recordChapterOpen,
      updateScrollProgress,
      flushProgress,
      getStoryHistory,
      syncWithServer,
    }),
    [
      history,
      isSyncing,
      hasPendingSync,
      recordChapterOpen,
      updateScrollProgress,
      flushProgress,
      getStoryHistory,
      syncWithServer,
    ],
  );

  return (
    <ReadingHistoryContext.Provider value={value}>{children}</ReadingHistoryContext.Provider>
  );
}

export function useReadingHistory(): ReadingHistoryContextValue {
  const ctx = useContext(ReadingHistoryContext);
  if (!ctx) {
    throw new Error('useReadingHistory must be used within a ReadingHistoryProvider');
  }
  return ctx;
}
