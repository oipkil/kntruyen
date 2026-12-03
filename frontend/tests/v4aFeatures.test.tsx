import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import CommentSection from '../src/components/CommentSection';
import { AuthProvider } from '../src/hooks/useAuth';
import { BookmarksProvider } from '../src/hooks/useBookmarks';
import { PublicConfigProvider } from '../src/hooks/usePublicConfig';
import { ReadingHistoryProvider } from '../src/hooks/useReadingHistory';
import { ThemeProvider } from '../src/hooks/useTheme';
import { READER_PREFS_KEY } from '../src/pages/ChapterReaderPage';
import { AUTH_TOKEN_KEY, apiClient } from '../src/services/apiClient';
import type {
  AdminUserDto,
  AuthUserDto,
  ChapterDetailDto,
  CommentDto,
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

function renderWithProviders(ui: React.ReactElement, initialEntries: string[] = ['/']) {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <ReadingHistoryProvider>
          <BookmarksProvider>
            <PublicConfigProvider>
              <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
            </PublicConfigProvider>
          </BookmarksProvider>
        </ReadingHistoryProvider>
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe('V4A Features (T15)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('TC-058: ChapterReaderPage switches between vertical and horizontal mode, updates width, and persists wedtruyen_reader_prefs', async () => {
    const chapter: ChapterDetailDto = {
      id: 'ch-1',
      story: {
        id: 'story-1',
        title: 'Thợ Săn Bóng Tối',
        slug: 'tho-san-bong-toi',
        coverUrl: null,
      },
      chapterNumber: 1,
      title: 'Khởi đầu',
      viewCount: 100,
      publishedAt: '2026-12-01T00:00:00.000Z',
      prevChapterNumber: null,
      nextChapterNumber: 2,
      pages: [
        { id: 'p1', pageNumber: 1, imageUrl: '/uploads/p1.webp', width: 800, height: 1200, isLocalUpload: true },
        { id: 'p2', pageNumber: 2, imageUrl: '/uploads/p2.webp', width: 800, height: 1200, isLocalUpload: true },
      ],
    };

    const storyDetail: StoryDetailDto = {
      id: 'story-1',
      title: 'Thợ Săn Bóng Tối',
      slug: 'tho-san-bong-toi',
      altTitle: null,
      author: 'Tác giả A',
      coverUrl: null,
      description: 'Mô tả',
      status: 'ONGOING',
      isFeatured: false,
      totalViews: 100,
      lastChapterAt: '2026-12-01T00:00:00.000Z',
      genres: [],
      chapters: [
        { id: 'ch-1', chapterNumber: 1, title: 'Khởi đầu', viewCount: 100, publishedAt: '2026-12-01T00:00:00.000Z' },
        { id: 'ch-2', chapterNumber: 2, title: 'Tiếp theo', viewCount: 50, publishedAt: '2026-12-02T00:00:00.000Z' },
      ],
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      if (path === '/stories/tho-san-bong-toi/chapters/1') return { data: chapter };
      if (path === '/stories/tho-san-bong-toi') return { data: storyDetail };
      if (path.startsWith('/chapters/ch-1/comments')) {
        return { data: [], meta: { page: 1, limit: 20, total: 0, hasMore: false } };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    renderWithProviders(<AppRoutes />, ['/stories/tho-san-bong-toi/chapters/1']);

    const strip = await screen.findByTestId('reader-image-strip');
    expect(strip.className).toContain('max-w-[800px]');

    // Change width to 1000px
    fireEvent.click(screen.getByRole('button', { name: '1000px' }));
    expect(screen.getByTestId('reader-image-strip').className).toContain('max-w-[1000px]');
    expect(JSON.parse(localStorage.getItem(READER_PREFS_KEY) ?? '{}')).toMatchObject({
      mode: 'vertical',
      width: '1000px',
    });

    // Change width to 100% (full)
    fireEvent.click(screen.getByRole('button', { name: '100%' }));
    expect(screen.getByTestId('reader-image-strip').className).toContain('max-w-full');

    // Toggle Auto-scroll on and change speed
    const autoScrollBtn = screen.getByRole('button', { name: /Tự động cuộn/i });
    fireEvent.click(autoScrollBtn);
    expect(screen.getByRole('button', { name: /Dừng cuộn/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Tốc độ tự động cuộn'), {
      target: { value: 'fast' },
    });

    // Switch to Horizontal (Manga paged) mode
    fireEvent.click(screen.getByRole('button', { name: 'Lật trang' }));
    expect(screen.getByTestId('reader-paged-container')).toBeInTheDocument();
    expect(screen.getByText('Trang 1 / 2')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(READER_PREFS_KEY) ?? '{}')).toMatchObject({
      mode: 'horizontal',
      width: 'full',
      autoScrollSpeed: 'fast',
    });

    // Next page via button
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(screen.getByText('Trang 2 / 2')).toBeInTheDocument();

    // Previous page via ArrowLeft key
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByText('Trang 1 / 2')).toBeInTheDocument();
  });

  it('TC-059: CommentSection displays nested replies, toggles like count, and submits 1-level reply', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'user-jwt');
    const user: AuthUserDto = {
      id: 'u1',
      email: 'reader@test.local',
      displayName: 'Độc giả A',
      role: 'USER',
    };

    const initialComments: CommentDto[] = [
      {
        id: 'c1',
        chapterId: 'ch-1',
        parentId: null,
        content: 'Chương này quá hay!',
        likeCount: 2,
        isLiked: false,
        createdAt: '2026-12-03T10:00:00.000Z',
        user: { id: 'u2', displayName: 'Bạn đọc B', role: 'USER' },
        replies: [
          {
            id: 'c1-r1',
            chapterId: 'ch-1',
            parentId: 'c1',
            content: 'Chuẩn luôn bạn ơi',
            likeCount: 1,
            isLiked: true,
            createdAt: '2026-12-03T10:05:00.000Z',
            user: { id: 'u3', displayName: 'Nhóm dịch X', role: 'TRANSLATOR' },
          },
        ],
      },
    ];

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/auth/me') return { data: user };
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      if (path.startsWith('/chapters/ch-1/comments')) {
        return { data: initialComments, meta: { page: 1, limit: 20, total: 2, hasMore: false } };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(async (path, body) => {
      if (path === '/comments/c1/like') {
        return { data: { liked: true, likeCount: 3 } };
      }
      if (path === '/chapters/ch-1/comments') {
        const payload = body as { content: string; parentId?: string };
        return {
          data: {
            id: 'c1-r2',
            chapterId: 'ch-1',
            parentId: payload.parentId ?? null,
            content: payload.content,
            likeCount: 0,
            isLiked: false,
            createdAt: '2026-12-03T10:10:00.000Z',
            user: { id: 'u1', displayName: 'Độc giả A', role: 'USER' },
          },
        };
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    renderWithProviders(
      <Routes>
        <Route path="/" element={<CommentSection chapterId="ch-1" />} />
      </Routes>,
    );

    expect(await screen.findByText('Chương này quá hay!')).toBeInTheDocument();
    expect(screen.getByText('Chuẩn luôn bạn ơi')).toBeInTheDocument();
    expect(screen.getByText('Nhóm dịch')).toBeInTheDocument();

    // Only 1 "Trả lời" button (for root comment c1, NOT for reply c1-r1)
    const replyButtons = screen.getAllByRole('button', { name: 'Trả lời' });
    expect(replyButtons).toHaveLength(1);

    // Toggle like on root comment
    const likeRootBtn = screen.getByRole('button', { name: 'Thích bình luận (2)' });
    fireEvent.click(likeRootBtn);

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/comments/c1/like');
      expect(screen.getByRole('button', { name: 'Thích bình luận (3)' })).toBeInTheDocument();
    });

    // Open inline reply form and submit reply
    fireEvent.click(replyButtons[0]);
    const replyInput = screen.getByLabelText('Nội dung trả lời');
    fireEvent.change(replyInput, { target: { value: 'Đồng ý hai tay!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi trả lời' }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/chapters/ch-1/comments', {
        content: 'Đồng ý hai tay!',
        parentId: 'c1',
      });
      expect(screen.getByText('Đồng ý hai tay!')).toBeInTheDocument();
    });
  });

  it('UC-24: StoryDetailPage renders related stories section', async () => {
    const storyDetail: StoryDetailDto = {
      id: 's1',
      title: 'Truyện Chính',
      slug: 'truyen-chinh',
      altTitle: null,
      author: 'Tác giả',
      coverUrl: null,
      description: 'Mô tả',
      status: 'ONGOING',
      isFeatured: false,
      totalViews: 500,
      lastChapterAt: null,
      genres: [{ id: 'g1', name: 'Hành động', slug: 'hanh-dong' }],
      chapters: [],
    };

    const related: StorySummaryDto[] = [
      {
        id: 's2',
        title: 'Truyện Tương Tự 1',
        slug: 'truyen-tuong-tu-1',
        altTitle: null,
        author: 'Tác giả 2',
        coverUrl: null,
        status: 'ONGOING',
        isFeatured: false,
        totalViews: 1200,
        lastChapterAt: null,
        latestChapters: [],
        genres: [{ id: 'g1', name: 'Hành động', slug: 'hanh-dong' }],
      },
    ];

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      if (path === '/stories/truyen-chinh') return { data: storyDetail };
      if (path === '/stories/truyen-chinh/related') return { data: related };
      if (path === '/stories/s1/rating') return { data: { ratingAvg: 0, ratingCount: 0, userScore: null } };
      throw new Error(`Unexpected GET ${path}`);
    });

    renderWithProviders(<AppRoutes />, ['/stories/truyen-chinh']);

    expect(await screen.findByText('Truyện tương tự')).toBeInTheDocument();
    expect(screen.getByText('Truyện Tương Tự 1')).toBeInTheDocument();
  });

  it('UC-25: TRANSLATOR sees Quản lý truyện link, restricted AdminLayout nav, and ADMIN can toggle user role on AdminUsersPage', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'translator-jwt');
    const translator: AuthUserDto = {
      id: 't1',
      email: 'translator@test.local',
      displayName: 'Nhóm Dịch A',
      role: 'TRANSLATOR',
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/auth/me') return { data: translator };
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      if (path.startsWith('/admin/stories')) {
        return { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } };
      }
      if (path === '/admin/genres') return { data: [] };
      throw new Error(`Unexpected GET ${path}`);
    });

    renderWithProviders(<AppRoutes />, ['/admin/stories']);

    expect(await screen.findByRole('link', { name: 'Quản lý truyện' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Người dùng' })).not.toBeInTheDocument();
  });

  it('UC-25: ADMIN manages users and toggles USER <-> TRANSLATOR on /admin/users', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'admin-jwt');
    const admin: AuthUserDto = {
      id: 'a1',
      email: 'admin@test.local',
      displayName: 'Admin',
      role: 'ADMIN',
    };

    const usersList: AdminUserDto[] = [
      {
        id: 'u10',
        email: 'member@test.local',
        displayName: 'Thành Viên',
        role: 'USER',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/auth/me') return { data: admin };
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      if (path.startsWith('/admin/users')) {
        return { data: usersList, meta: { page: 1, limit: 20, total: 1, totalPages: 1 } };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const patchSpy = vi.spyOn(apiClient, 'patch').mockImplementation(async (path) => {
      if (path === '/admin/users/u10/role') {
        return { data: { ...usersList[0], role: 'TRANSLATOR' } };
      }
      throw new Error(`Unexpected PATCH ${path}`);
    });

    renderWithProviders(<AppRoutes />, ['/admin/users']);

    expect(await screen.findByText('Thành Viên')).toBeInTheDocument();
    const promoteBtn = screen.getByRole('button', { name: 'Nâng lên Nhóm dịch' });
    fireEvent.click(promoteBtn);

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/admin/users/u10/role', { role: 'TRANSLATOR' });
      expect(screen.getByRole('button', { name: 'Hạ về Độc giả' })).toBeInTheDocument();
    });
  });
});
