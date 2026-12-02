import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../src/hooks/useAuth';
import {
  GUEST_HISTORY_STORAGE_KEY,
  HISTORY_DEBOUNCE_MS,
  MAX_HISTORY_ITEMS,
  ReadingHistoryProvider,
  useReadingHistory,
} from '../src/hooks/useReadingHistory';
import {
  SPONSOR_LAST_TS_KEY,
  SPONSOR_RR_INDEX_KEY,
  useSponsorCooldown,
} from '../src/hooks/useSponsorCooldown';
import { THEME_STORAGE_KEY, ThemeProvider, useTheme } from '../src/hooks/useTheme';
import { AUTH_TOKEN_KEY, apiClient } from '../src/services/apiClient';

function createMatchMediaMock(initialDark: boolean) {
  let matches = initialDark;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();

  const mock = vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: (_event: string, cb: (event: MediaQueryListEvent) => void) => {
      listeners.add(cb);
    },
    removeEventListener: (_event: string, cb: (event: MediaQueryListEvent) => void) => {
      listeners.delete(cb);
    },
    dispatchEvent: vi.fn(),
  }));

  return {
    mock,
    setDark(nextDark: boolean) {
      matches = nextDark;
      const event = { matches: nextDark } as MediaQueryListEvent;
      listeners.forEach((cb) => cb(event));
    },
  };
}

describe('Core Hooks & API Client', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('TC-036: useTheme (BR-026)', () => {
    it('defaults to system theme, applies .dark when prefers-color-scheme is dark, and persists manual light selection', () => {
      const mm = createMatchMediaMock(true);
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: mm.mock,
      });

      const wrapper = ({ children }: { children: ReactNode }) => (
        <ThemeProvider>{children}</ThemeProvider>
      );

      const { result } = renderHook(() => useTheme(), { wrapper });

      expect(result.current.theme).toBe('system');
      expect(result.current.resolvedTheme).toBe('dark');
      expect(document.documentElement.classList.contains('dark')).toBe(true);

      act(() => {
        mm.setDark(false);
      });
      expect(document.documentElement.classList.contains('dark')).toBe(false);

      act(() => {
        mm.setDark(true);
      });
      expect(document.documentElement.classList.contains('dark')).toBe(true);

      act(() => {
        result.current.setTheme('light');
      });
      expect(result.current.theme).toBe('light');
      expect(document.documentElement.classList.contains('dark')).toBe(false);
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    });
  });

  describe('TC-012: useReadingHistory (BR-015..BR-018, EX-005)', () => {
    it('debounces scroll progress by 2000ms and caps localStorage at 100 newest stories', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

      // Seed 100 stories in localStorage
      const seeded = Array.from({ length: MAX_HISTORY_ITEMS }, (_, idx) => ({
        storyId: `story-${idx + 1}`,
        lastChapterId: `ch-${idx + 1}`,
        lastChapterNumber: 1,
        pageIndex: 0,
        scrollPercent: 10,
        readChapterIds: [`ch-${idx + 1}`],
        updatedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, idx)).toISOString(),
      }));
      localStorage.setItem(GUEST_HISTORY_STORAGE_KEY, JSON.stringify(seeded));

      const wrapper = ({ children }: { children: ReactNode }) => (
        <AuthProvider>
          <ReadingHistoryProvider>{children}</ReadingHistoryProvider>
        </AuthProvider>
      );

      const { result } = renderHook(() => useReadingHistory(), { wrapper });
      expect(result.current.history).toHaveLength(100);

      // Advance time so the new 101st story is the newest
      vi.setSystemTime(new Date('2026-01-02T00:00:00.000Z'));

      act(() => {
        result.current.updateScrollProgress({
          storyId: 'story-101',
          chapterId: 'ch-101',
          chapterNumber: 3,
          pageIndex: 5,
          scrollPercent: 42,
        });
      });

      // Before 2000ms debounce, story-101 is not yet committed
      expect(result.current.getStoryHistory('story-101')).toBeUndefined();

      act(() => {
        vi.advanceTimersByTime(HISTORY_DEBOUNCE_MS);
      });

      // After 2000ms debounce, story-101 is saved and oldest story-1 is evicted
      expect(result.current.history).toHaveLength(100);
      expect(result.current.getStoryHistory('story-101')?.pageIndex).toBe(5);
      expect(result.current.getStoryHistory('story-1')).toBeUndefined();

      const stored = JSON.parse(localStorage.getItem(GUEST_HISTORY_STORAGE_KEY) ?? '[]');
      expect(stored).toHaveLength(100);
    });

    it('falls back to 50 newest items when localStorage throws QuotaExceededError (EX-005)', () => {
      const seeded = Array.from({ length: 80 }, (_, idx) => ({
        storyId: `story-${idx + 1}`,
        lastChapterId: `ch-${idx + 1}`,
        lastChapterNumber: 1,
        pageIndex: 0,
        scrollPercent: 0,
        readChapterIds: [`ch-${idx + 1}`],
        updatedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, idx)).toISOString(),
      }));
      localStorage.setItem(GUEST_HISTORY_STORAGE_KEY, JSON.stringify(seeded));

      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
      let callCount = 0;
      setItemSpy.mockImplementation((_key: string, _value: string) => {
        callCount += 1;
        if (callCount === 1) {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
      });

      const wrapper = ({ children }: { children: ReactNode }) => (
        <AuthProvider>
          <ReadingHistoryProvider>{children}</ReadingHistoryProvider>
        </AuthProvider>
      );

      const { result } = renderHook(() => useReadingHistory(), { wrapper });

      act(() => {
        result.current.recordChapterOpen({
          storyId: 'story-81',
          chapterId: 'ch-81',
          chapterNumber: 1,
        });
      });

      expect(setItemSpy).toHaveBeenCalledTimes(2);
      const secondCallPayload = JSON.parse(setItemSpy.mock.calls[1][1]);
      expect(secondCallPayload).toHaveLength(50);
    });
  });

  describe('TC-025 & TC-026: useSponsorCooldown (BR-023, BR-024, EX-014)', () => {
    it('rotates URLs round-robin and respects 30-minute cooldown (TC-025)', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-01T10:00:00.000Z'));

      const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      const { result } = renderHook(() =>
        useSponsorCooldown({
          enabled: true,
          urls: ['https://a.example', 'https://b.example'],
          cooldownMinutes: 30,
        }),
      );

      const nav1 = vi.fn();
      act(() => {
        result.current.navigateWithSponsor(nav1);
      });
      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(openSpy).toHaveBeenNthCalledWith(1, 'https://a.example', '_blank', 'noopener,noreferrer');
      expect(nav1).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem(SPONSOR_RR_INDEX_KEY)).toBe('1');
      expect(localStorage.getItem(SPONSOR_LAST_TS_KEY)).toBeTruthy();

      // Click again after 5 minutes -> cooldown active, should NOT open tab
      vi.advanceTimersByTime(5 * 60_000);
      const nav2 = vi.fn();
      act(() => {
        result.current.navigateWithSponsor(nav2);
      });
      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(nav2).toHaveBeenCalledTimes(1);

      // Advance 31 more minutes -> cooldown expired, opens second URL
      vi.advanceTimersByTime(31 * 60_000);
      const nav3 = vi.fn();
      act(() => {
        result.current.navigateWithSponsor(nav3);
      });
      expect(openSpy).toHaveBeenCalledTimes(2);
      expect(openSpy).toHaveBeenNthCalledWith(2, 'https://b.example', '_blank', 'noopener,noreferrer');
      expect(nav3).toHaveBeenCalledTimes(1);
    });

    it('completes navigation even when window.open throws or returns null (TC-026, EX-014)', () => {
      vi.spyOn(window, 'open').mockImplementation(() => {
        throw new Error('Popup blocked');
      });

      const { result } = renderHook(() =>
        useSponsorCooldown({
          enabled: true,
          urls: ['https://a.example'],
          cooldownMinutes: 30,
        }),
      );

      const onNavigate = vi.fn();
      expect(() => {
        act(() => {
          result.current.navigateWithSponsor(onNavigate);
        });
      }).not.toThrow();
      expect(onNavigate).toHaveBeenCalledTimes(1);
    });
  });

  describe('EX-009: apiClient & useAuth 401 handling', () => {
    it('clears expired auth token on 401 while preserving guest reading history', async () => {
      localStorage.setItem(AUTH_TOKEN_KEY, 'expired-jwt');
      localStorage.setItem(GUEST_HISTORY_STORAGE_KEY, JSON.stringify([{ storyId: 's1', lastChapterId: 'c1' }]));

      vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: 'UNAUTHORIZED', message: 'Token expired' },
            }),
            {
              status: 401,
              headers: { 'content-type': 'application/json' },
            },
          ),
        ),
      );

      const wrapper = ({ children }: { children: ReactNode }) => (
        <AuthProvider>{children}</AuthProvider>
      );

      const { result } = renderHook(() => useAuth(), { wrapper });

      await act(async () => {
        await expect(apiClient.get('/history')).rejects.toThrow('Token expired');
      });
      expect(localStorage.getItem(AUTH_TOKEN_KEY)).toBeNull();
      expect(localStorage.getItem(GUEST_HISTORY_STORAGE_KEY)).not.toBeNull();
      expect(result.current.user).toBeNull();
    });
  });
});
