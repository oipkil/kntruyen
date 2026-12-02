import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BookmarkButton from '../src/components/BookmarkButton';
import TopRankingSection from '../src/components/TopRankingSection';
import { AuthProvider } from '../src/hooks/useAuth';
import {
  BOOKMARKS_STORAGE_KEY,
  BookmarksProvider,
  MAX_BOOKMARKS,
} from '../src/hooks/useBookmarks';
import {
  GUEST_HISTORY_STORAGE_KEY,
  ReadingHistoryProvider,
} from '../src/hooks/useReadingHistory';
import LibraryPage from '../src/pages/LibraryPage';
import RankingPage from '../src/pages/RankingPage';
import { AUTH_TOKEN_KEY, apiClient } from '../src/services/apiClient';
import type { RankedStoryDto } from '../src/types/api';

function makeRankedStory(index: number, rankViews = 1000 - index * 10): RankedStoryDto {
  return {
    id: `story-${index}`,
    title: `Truyện Top ${index}`,
    slug: `truyen-top-${index}`,
    altTitle: null,
    author: 'Tác giả',
    coverUrl: null,
    status: 'ONGOING',
    isFeatured: false,
    totalViews: rankViews * 2,
    lastChapterAt: null,
    latestChapters: [],
    genres: [],
    rankViews,
  };
}

function renderWithProviders(ui: React.ReactNode, initialPath = '/') {
  return render(
    <AuthProvider>
      <ReadingHistoryProvider>
        <BookmarksProvider>
          <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
        </BookmarksProvider>
      </ReadingHistoryProvider>
    </AuthProvider>,
  );
}

describe('Bookmarks & Ranking (T11)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('TC-040: BookmarkButton & useBookmarks (BR-028, EX-021)', () => {
    it('guest toggles bookmark into wedtruyen_bookmarks without calling API', async () => {
      const putSpy = vi.spyOn(apiClient, 'put');
      const deleteSpy = vi.spyOn(apiClient, 'delete');

      renderWithProviders(
        <BookmarkButton
          storyId="story-1"
          story={{ title: 'Solo Leveling', slug: 'solo-leveling', coverUrl: null }}
        />,
      );

      const btn = screen.getByRole('button', { name: 'Theo dõi' });
      expect(btn).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(btn);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Đang theo dõi' })).toHaveAttribute(
          'aria-pressed',
          'true',
        );
      });

      expect(putSpy).not.toHaveBeenCalled();
      expect(deleteSpy).not.toHaveBeenCalled();

      const stored = JSON.parse(localStorage.getItem(BOOKMARKS_STORAGE_KEY) ?? '[]');
      expect(stored).toHaveLength(1);
      expect(stored[0].storyId).toBe('story-1');
      expect(stored[0].story.slug).toBe('solo-leveling');

      // Toggle off
      fireEvent.click(screen.getByRole('button', { name: 'Đang theo dõi' }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Theo dõi' })).toHaveAttribute(
          'aria-pressed',
          'false',
        );
      });
      expect(JSON.parse(localStorage.getItem(BOOKMARKS_STORAGE_KEY) ?? '[]')).toHaveLength(0);
    });

    it('drops oldest bookmark when exceeding 200 items', async () => {
      const initial = Array.from({ length: MAX_BOOKMARKS }, (_, idx) => ({
        storyId: `old-${idx}`,
        story: { title: `Old ${idx}`, slug: `old-${idx}`, coverUrl: null },
        // old-0 is the oldest
        createdAt: new Date(1_700_000_000_000 + idx * 1000).toISOString(),
      }));
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(initial));

      renderWithProviders(
        <BookmarkButton
          storyId="story-new"
          story={{ title: 'New Story', slug: 'new-story', coverUrl: null }}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Theo dõi' }));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Đang theo dõi' })).toBeInTheDocument();
      });

      const stored = JSON.parse(localStorage.getItem(BOOKMARKS_STORAGE_KEY) ?? '[]') as Array<{
        storyId: string;
      }>;
      expect(stored).toHaveLength(MAX_BOOKMARKS);
      expect(stored[0].storyId).toBe('story-new');
      expect(stored.some((item) => item.storyId === 'old-0')).toBe(false);
    });

    it('does not crash UI when localStorage throws', async () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      renderWithProviders(
        <BookmarkButton
          storyId="story-err"
          story={{ title: 'Safe Story', slug: 'safe-story', coverUrl: null }}
        />,
      );

      const btn = screen.getByRole('button', { name: 'Theo dõi' });
      fireEvent.click(btn);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Đang theo dõi' })).toHaveAttribute(
          'aria-pressed',
          'true',
        );
      });
    });

    it('syncs local bookmarks on authenticated session and clears localStorage (UC-15, BR-029)', async () => {
      localStorage.setItem(AUTH_TOKEN_KEY, 'fake-jwt-token');
      localStorage.setItem(
        BOOKMARKS_STORAGE_KEY,
        JSON.stringify([
          {
            storyId: 'local-1',
            story: { title: 'Local 1', slug: 'local-1', coverUrl: null },
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ]),
      );

      vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
        if (path === '/auth/me') {
          return {
            data: { id: 'user-1', email: 'u@example.com', displayName: 'Reader', role: 'USER' },
          };
        }
        return { data: [] };
      });

      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
        data: [
          {
            storyId: 'local-1',
            createdAt: '2026-01-01T00:00:00.000Z',
            hasNewChapter: false,
            story: { title: 'Local 1', slug: 'local-1', coverUrl: null },
          },
        ],
      });

      renderWithProviders(<LibraryPage />);

      await waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith('/bookmarks/sync', {
          items: [{ storyId: 'local-1', createdAt: '2026-01-01T00:00:00.000Z' }],
        });
      });

      await waitFor(() => {
        expect(localStorage.getItem(BOOKMARKS_STORAGE_KEY)).toBeNull();
      });
      expect(screen.getByText('Local 1')).toBeInTheDocument();
    });
  });

  describe('TC-043: LibraryPage (UC-14)', () => {
    it('renders empty state when no bookmarks exist', () => {
      renderWithProviders(<LibraryPage />);
      expect(screen.getByRole('heading', { name: 'Tủ truyện' })).toBeInTheDocument();
      expect(screen.getByText('Tủ truyện của bạn đang trống.')).toBeInTheDocument();
    });

    it('renders guest bookmarks and shows "Có chương mới" only when lastChapterAt > history.updatedAt', () => {
      localStorage.setItem(
        BOOKMARKS_STORAGE_KEY,
        JSON.stringify([
          {
            storyId: 's-new',
            createdAt: '2026-01-02T00:00:00.000Z',
            story: {
              title: 'Truyện Có Chương Mới',
              slug: 'truyen-co-chuong-moi',
              coverUrl: null,
              lastChapterAt: '2026-01-10T12:00:00.000Z',
              latestChapters: [{ id: 'c2', chapterNumber: 2, title: null, publishedAt: null }],
            },
          },
          {
            storyId: 's-read',
            createdAt: '2026-01-01T00:00:00.000Z',
            story: {
              title: 'Truyện Đã Đọc Hết',
              slug: 'truyen-da-doc-het',
              coverUrl: null,
              lastChapterAt: '2026-01-05T12:00:00.000Z',
            },
          },
          {
            storyId: 's-no-history',
            createdAt: '2026-01-01T00:00:00.000Z',
            story: {
              title: 'Truyện Chưa Đọc',
              slug: 'truyen-chua-doc',
              coverUrl: null,
              lastChapterAt: '2026-01-10T12:00:00.000Z',
            },
          },
        ]),
      );

      localStorage.setItem(
        GUEST_HISTORY_STORAGE_KEY,
        JSON.stringify([
          {
            storyId: 's-new',
            lastChapterId: 'c1',
            lastChapterNumber: 1,
            pageIndex: 0,
            scrollPercent: 100,
            readChapterIds: ['c1'],
            updatedAt: '2026-01-09T12:00:00.000Z',
          },
          {
            storyId: 's-read',
            lastChapterId: 'c1',
            lastChapterNumber: 1,
            pageIndex: 0,
            scrollPercent: 100,
            readChapterIds: ['c1'],
            updatedAt: '2026-01-06T12:00:00.000Z',
          },
        ]),
      );

      renderWithProviders(<LibraryPage />);

      expect(screen.getByText('Truyện Có Chương Mới')).toBeInTheDocument();
      expect(screen.getByText('Truyện Đã Đọc Hết')).toBeInTheDocument();
      expect(screen.getByText('Truyện Chưa Đọc')).toBeInTheDocument();
      expect(screen.getAllByText('Có chương mới')).toHaveLength(1);
    });
  });

  describe('TC-044: RankingPage & TopRankingSection (UC-16, EX-024)', () => {
    it('switches tabs on RankingPage and calls correct period', async () => {
      const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
        if (path.includes('period=day')) {
          return { data: [makeRankedStory(1, 500)] };
        }
        if (path.includes('period=month')) {
          return { data: [] };
        }
        return { data: [makeRankedStory(2, 1200)] };
      });

      renderWithProviders(
        <Routes>
          <Route path="/ranking" element={<RankingPage />} />
        </Routes>,
        '/ranking',
      );

      await waitFor(() => {
        expect(screen.getByText('Truyện Top 2')).toBeInTheDocument();
      });
      expect(getSpy).toHaveBeenCalledWith('/ranking?period=week&limit=20', { skipAuth: true });

      fireEvent.click(screen.getByRole('tab', { name: 'Ngày' }));
      await waitFor(() => {
        expect(screen.getByText('Truyện Top 1')).toBeInTheDocument();
      });
      expect(getSpy).toHaveBeenCalledWith('/ranking?period=day&limit=20', { skipAuth: true });

      fireEvent.click(screen.getByRole('tab', { name: 'Tháng' }));
      await waitFor(() => {
        expect(
          screen.getByText('Chưa có dữ liệu xếp hạng cho khoảng thời gian này.'),
        ).toBeInTheDocument();
      });
      expect(getSpy).toHaveBeenCalledWith('/ranking?period=month&limit=20', { skipAuth: true });
    });

    it('renders Top 5 in TopRankingSection and hides when empty', async () => {
      const top5 = [1, 2, 3, 4, 5].map((n) => makeRankedStory(n));
      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: top5 });

      const { unmount } = renderWithProviders(<TopRankingSection />);

      await waitFor(() => {
        expect(screen.getByText('Top tuần này')).toBeInTheDocument();
      });
      expect(getSpy).toHaveBeenCalledWith('/ranking?period=week&limit=5', { skipAuth: true });
      expect(screen.getByText('Truyện Top 5')).toBeInTheDocument();

      unmount();

      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: [] });
      const { container } = renderWithProviders(<TopRankingSection />);
      await waitFor(() => {
        expect(container.querySelector('section')).toBeNull();
      });
    });
  });
});
