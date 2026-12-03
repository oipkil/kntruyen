import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import NotificationBell, { NOTIF_SEEN_AT_KEY } from '../src/components/NotificationBell';
import StoryCard from '../src/components/StoryCard';
import { AuthProvider } from '../src/hooks/useAuth';
import { BookmarksProvider } from '../src/hooks/useBookmarks';
import { PublicConfigProvider } from '../src/hooks/usePublicConfig';
import { ReadingHistoryProvider } from '../src/hooks/useReadingHistory';
import { ThemeProvider } from '../src/hooks/useTheme';
import { AUTH_TOKEN_KEY, apiClient } from '../src/services/apiClient';
import type {
  AdminChapterReportDto,
  AdminDashboardDto,
  AuthUserDto,
  BookmarkDto,
  ChapterDetailDto,
  PublicConfigDto,
  StoryDetailDto,
  StorySummaryDto,
} from '../src/types/api';

const BASE_PUBLIC_CONFIG: PublicConfigDto = {
  vietqr: {
    enabled: false,
    bankId: '',
    accountNo: '',
    accountName: '',
    defaultMessage: 'Ung ho nhom dich',
    thankYouText: 'Cảm ơn bạn!',
  },
  sponsor: { enabled: false, urls: [], cooldownMinutes: 30 },
  banners: { homeTop: [], chapterEnd: [] },
};

function renderAppRoute(initialPath: string) {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <ReadingHistoryProvider>
          <BookmarksProvider>
            <PublicConfigProvider>
              <MemoryRouter initialEntries={[initialPath]}>
                <AppRoutes />
              </MemoryRouter>
            </PublicConfigProvider>
          </BookmarksProvider>
        </ReadingHistoryProvider>
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe('V3 Features (T13)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('TC-049: NotificationBell displays unread count and marks all as seen (User & API)', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'user-jwt');
    const user: AuthUserDto = {
      id: 'u1',
      email: 'reader@test.local',
      displayName: 'Độc giả',
      role: 'USER',
      notificationsSeenAt: '2026-12-01T00:00:00.000Z',
    };

    const bookmarks: BookmarkDto[] = [
      {
        storyId: 's1',
        createdAt: '2026-11-20T00:00:00.000Z',
        hasNewChapter: true,
        story: {
          title: 'Solo Leveling',
          slug: 'solo-leveling',
          coverUrl: null,
          lastChapterAt: '2026-12-02T10:00:00.000Z',
          latestChapters: [
            {
              id: 'c10',
              chapterNumber: 10,
              title: 'Hầm ngục đỏ',
              publishedAt: '2026-12-02T10:00:00.000Z',
            },
          ],
        },
      },
      {
        storyId: 's2',
        createdAt: '2026-11-20T00:00:00.000Z',
        hasNewChapter: true,
        story: {
          title: 'Truyện Cũ',
          slug: 'truyen-cu',
          coverUrl: null,
          lastChapterAt: '2026-11-25T10:00:00.000Z', // trước notificationsSeenAt
        },
      },
    ];

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/auth/me') return { data: user };
      throw new Error(`Unexpected GET ${path}`);
    });

    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(async (path) => {
      if (path === '/bookmarks/sync') return { data: bookmarks };
      if (path === '/notifications/seen') {
        return { data: { seenAt: '2026-12-03T12:00:00.000Z' } };
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    render(
      <AuthProvider>
        <BookmarksProvider>
          <MemoryRouter>
            <NotificationBell />
          </MemoryRouter>
        </BookmarksProvider>
      </AuthProvider>,
    );

    expect(await screen.findByTestId('notif-badge')).toHaveTextContent('1');

    fireEvent.click(screen.getByRole('button', { name: /Thông báo chương mới/i }));
    expect(screen.getByText('Solo Leveling')).toBeInTheDocument();
    expect(screen.getByText('Chương 10: Hầm ngục đỏ')).toBeInTheDocument();
    expect(screen.queryByText('Truyện Cũ')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Đánh dấu đã xem tất cả/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/notifications/seen');
      expect(screen.queryByTestId('notif-badge')).not.toBeInTheDocument();
    });
    expect(localStorage.getItem(NOTIF_SEEN_AT_KEY)).toBe('2026-12-03T12:00:00.000Z');
  });

  it('TC-050: StarRating on StoryDetailPage & StoryCard shows average and submits user rating', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'user-jwt');

    const storyDetail: StoryDetailDto = {
      id: 'story-1',
      title: 'Thợ Săn Bóng Tối',
      slug: 'tho-san-bong-toi',
      altTitle: null,
      author: 'Tác giả A',
      coverUrl: null,
      status: 'ONGOING',
      isFeatured: false,
      totalViews: 1500,
      ratingAvg: 4.0,
      ratingCount: 2,
      lastChapterAt: null,
      genres: [],
      description: 'Mô tả truyện',
      chapters: [
        {
          id: 'ch-1',
          chapterNumber: 1,
          title: 'Khởi đầu',
          viewCount: 100,
          publishedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      if (path === '/auth/me') {
        return {
          data: {
            id: 'u1',
            email: 'u1@test.local',
            displayName: 'User 1',
            role: 'USER',
          } satisfies AuthUserDto,
        };
      }
      if (path === '/stories/tho-san-bong-toi') return { data: storyDetail };
      if (path === '/stories/story-1/rating') {
        return { data: { ratingAvg: 4.0, ratingCount: 2, userScore: null } };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    vi.spyOn(apiClient, 'post').mockResolvedValue({ data: [] });
    const putSpy = vi.spyOn(apiClient, 'put').mockImplementation(async (path) => {
      if (path === '/stories/story-1/rating') {
        return { data: { ratingAvg: 4.33, ratingCount: 3, userScore: 5 } };
      }
      throw new Error(`Unexpected PUT ${path}`);
    });

    renderAppRoute('/stories/tho-san-bong-toi');

    expect(await screen.findByText(/★ 4\.0/)).toBeInTheDocument();
    expect(screen.getByText(/\(2 đánh giá\)/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đánh giá 5 sao' }));

    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith('/stories/story-1/rating', { score: 5 });
      expect(screen.getByText(/★ 4\.33/)).toBeInTheDocument();
      expect(screen.getByText(/Bạn đã đánh giá 5\/5 sao\./)).toBeInTheDocument();
    });

    // Also verify StoryCard displays ratingAvg when ratingCount > 0
    const summary: StorySummaryDto = {
      ...storyDetail,
      ratingAvg: 4.8,
      ratingCount: 12,
      latestChapters: [],
    };
    render(
      <MemoryRouter>
        <StoryCard story={summary} />
      </MemoryRouter>,
    );
    expect(screen.getByText('4.8 (12)')).toBeInTheDocument();
  });

  it('TC-051: ReportChapterModal on ChapterReaderPage submits report payload and shows confirmation', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'user-jwt');

    const chapter: ChapterDetailDto = {
      id: 'chap-99',
      story: {
        id: 'story-1',
        title: 'Thợ Săn Bóng Tối',
        slug: 'tho-san-bong-toi',
        coverUrl: null,
      },
      chapterNumber: 5,
      title: 'Trận chiến',
      viewCount: 320,
      publishedAt: '2026-12-01T00:00:00.000Z',
      prevChapterNumber: 4,
      nextChapterNumber: 6,
      pages: [
        {
          id: 'p1',
          pageNumber: 1,
          imageUrl: '/uploads/p1.webp',
          width: 800,
          height: 1200,
          isLocalUpload: true,
        },
      ],
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      if (path === '/auth/me') {
        return {
          data: {
            id: 'u1',
            email: 'u1@test.local',
            displayName: 'User 1',
            role: 'USER',
          } satisfies AuthUserDto,
        };
      }
      if (path === '/stories/tho-san-bong-toi/chapters/5') return { data: chapter };
      if (path === '/stories/tho-san-bong-toi') {
        return {
          data: {
            id: 'story-1',
            title: 'Thợ Săn Bóng Tối',
            slug: 'tho-san-bong-toi',
            altTitle: null,
            author: null,
            coverUrl: null,
            status: 'ONGOING',
            isFeatured: false,
            totalViews: 100,
            lastChapterAt: null,
            genres: [],
            description: null,
            chapters: [],
          },
        };
      }
      if (path.startsWith('/chapters/chap-99/comments')) {
        return { data: [], meta: { page: 1, limit: 20, total: 0, hasMore: false } };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(async (path) => {
      if (path === '/bookmarks/sync') return { data: [] };
      if (path === '/chapters/chap-99/reports') {
        return {
          data: {
            id: 'rep-1',
            chapterId: 'chap-99',
            userId: 'u1',
            reason: 'MISSING_PAGES',
            description: 'Thiếu trang cuối',
            status: 'PENDING',
            createdAt: '2026-12-03T00:00:00.000Z',
            updatedAt: '2026-12-03T00:00:00.000Z',
          },
        };
      }
      return { data: null };
    });

    renderAppRoute('/stories/tho-san-bong-toi/chapters/5');

    const reportBtn = await screen.findByRole('button', { name: 'Báo lỗi chương' });
    fireEvent.click(reportBtn);

    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Thiếu trang'));
    fireEvent.change(screen.getByLabelText(/Ghi chú thêm/i), {
      target: { value: '  Thiếu trang cuối  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi báo lỗi' }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/chapters/chap-99/reports', {
        reason: 'MISSING_PAGES',
        description: 'Thiếu trang cuối',
      });
      expect(screen.getByText('Đã gửi báo lỗi chương thành công!')).toBeInTheDocument();
    });
  });

  it('TC-052: StoryDetailPage paginates 65 chapters into 3 pages (30+30+5) and filters instantly', async () => {
    const chapters = Array.from({ length: 65 }, (_, idx) => {
      const num = 65 - idx;
      return {
        id: `ch-${num}`,
        chapterNumber: num,
        title: `Tiêu đề ${num}`,
        viewCount: 10,
        publishedAt: '2026-12-01T00:00:00.000Z',
      };
    });

    const storyDetail: StoryDetailDto = {
      id: 'story-long',
      title: 'Bộ Truyện Dài',
      slug: 'bo-truyen-dai',
      altTitle: null,
      author: 'Tác giả B',
      coverUrl: null,
      status: 'ONGOING',
      isFeatured: false,
      totalViews: 9999,
      lastChapterAt: null,
      genres: [],
      description: null,
      chapters,
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      if (path === '/stories/bo-truyen-dai') return { data: storyDetail };
      if (path === '/stories/story-long/rating') {
        return { data: { ratingAvg: 0, ratingCount: 0, userScore: null } };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    renderAppRoute('/stories/bo-truyen-dai');

    expect(await screen.findByText('Danh sách chương (65)')).toBeInTheDocument();

    // Page 1: chapters 65..36 (30 items)
    expect(screen.getByText('Chương 65')).toBeInTheDocument();
    expect(screen.getByText('Chương 36')).toBeInTheDocument();
    expect(screen.queryByText('Chương 35')).not.toBeInTheDocument();

    // Switch to Page 3: chapters 5..1 (5 items)
    fireEvent.click(screen.getByRole('button', { name: 'Trang 3' }));
    expect(screen.getByText('Chương 5')).toBeInTheDocument();
    expect(screen.getByText('Chương 1')).toBeInTheDocument();
    expect(screen.queryByText('Chương 65')).not.toBeInTheDocument();

    // Quick search resets to page 1 and filters immediately
    const searchInput = screen.getByLabelText('Tìm số chương');
    fireEvent.change(searchInput, { target: { value: '64' } });

    expect(screen.getByText('Chương 64')).toBeInTheDocument();
    expect(screen.queryByText('Chương 1')).not.toBeInTheDocument();
  });

  it('AdminDashboardPage & AdminReportsPage render KPIs, chart, top stories and update report status', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'admin-jwt');

    const dashboard: AdminDashboardDto = {
      counts: {
        stories: 12,
        chapters: 340,
        comments: 89,
        pendingReports: 3,
        totalViews: 50000,
      },
      dailyViews: Array.from({ length: 14 }, (_, i) => ({
        day: `2026-11-${String(i + 10).padStart(2, '0')}`,
        views: (i + 1) * 100,
      })),
      topStories: [
        {
          id: 's1',
          title: 'Solo Leveling',
          slug: 'solo-leveling',
          altTitle: null,
          author: null,
          coverUrl: null,
          status: 'ONGOING',
          isFeatured: true,
          totalViews: 25000,
          lastChapterAt: null,
          latestChapters: [],
          genres: [],
        },
      ],
    };

    const reports: AdminChapterReportDto[] = [
      {
        id: 'rep-1',
        chapterId: 'chap-1',
        userId: 'u1',
        reason: 'BROKEN_IMAGE',
        description: 'Ảnh trang 3 bị lỗi',
        status: 'PENDING',
        createdAt: '2026-12-03T10:00:00.000Z',
        updatedAt: '2026-12-03T10:00:00.000Z',
        user: { id: 'u1', displayName: 'Độc giả 1', email: 'u1@test.local' },
        chapter: {
          id: 'chap-1',
          chapterNumber: 12,
          title: 'Hồi kết',
          storyId: 's1',
          story: { id: 's1', title: 'Solo Leveling', slug: 'solo-leveling' },
        },
      },
    ];

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      if (path === '/auth/me') {
        return {
          data: {
            id: 'a1',
            email: 'admin@test.local',
            displayName: 'Admin',
            role: 'ADMIN',
          } satisfies AuthUserDto,
        };
      }
      if (path === '/admin/dashboard') return { data: dashboard };
      if (path.startsWith('/admin/reports')) {
        return {
          data: reports,
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    vi.spyOn(apiClient, 'post').mockResolvedValue({ data: [] });
    const patchSpy = vi.spyOn(apiClient, 'patch').mockImplementation(async (path) => {
      if (path === '/admin/reports/rep-1') {
        return { data: { ...reports[0], status: 'RESOLVED' } };
      }
      throw new Error(`Unexpected PATCH ${path}`);
    });

    renderAppRoute('/admin');

    expect(await screen.findByText('Tổng quan hệ thống')).toBeInTheDocument();
    expect(screen.getByText('340')).toBeInTheDocument();
    expect(screen.getByTestId('daily-views-chart').children).toHaveLength(14);
    expect(screen.getByText('Solo Leveling')).toBeInTheDocument();

    // Navigate to Báo lỗi
    fireEvent.click(screen.getByRole('link', { name: 'Báo lỗi' }));

    expect(await screen.findByText(/Solo Leveling — Chương 12/)).toBeInTheDocument();
    const resolveButtons = screen.getAllByRole('button', { name: 'Đã xử lý' });
    fireEvent.click(resolveButtons[resolveButtons.length - 1]);

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/admin/reports/rep-1', { status: 'RESOLVED' });
    });
  });
});
