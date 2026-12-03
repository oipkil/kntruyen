import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { AuthProvider } from '../src/hooks/useAuth';
import { BookmarksProvider } from '../src/hooks/useBookmarks';
import { PublicConfigProvider } from '../src/hooks/usePublicConfig';
import { ReadingHistoryProvider } from '../src/hooks/useReadingHistory';
import { ThemeProvider } from '../src/hooks/useTheme';
import { AUTH_TOKEN_KEY, apiClient } from '../src/services/apiClient';
import type {
  AdminChapterDetailDto,
  AdminCommentDto,
  AdminStoryDetailDto,
  AuthUserDto,
  BannerDto,
  GenreDto,
  PublicConfigDto,
  SiteConfigDto,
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

function renderAdminRoutes(initialPath: string) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <ThemeProvider>
        <AuthProvider>
          <ReadingHistoryProvider>
            <BookmarksProvider>
              <PublicConfigProvider>
                <MemoryRouter initialEntries={[initialPath]}>{children}</MemoryRouter>
              </PublicConfigProvider>
            </BookmarksProvider>
          </ReadingHistoryProvider>
        </AuthProvider>
      </ThemeProvider>
    );
  }
  return render(<AppRoutes />, { wrapper: Wrapper });
}

describe('Admin CMS (/admin/*)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Admin Guard blocks Guest and USER role, allows ADMIN role', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') {
        return { data: BASE_PUBLIC_CONFIG };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    // 1. Guest
    const { unmount } = renderAdminRoutes('/admin/stories');
    expect(await screen.findByText('Yêu cầu đăng nhập Quản trị')).toBeInTheDocument();
    unmount();

    // 2. USER role
    localStorage.setItem(AUTH_TOKEN_KEY, 'user-jwt');
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') {
        return { data: BASE_PUBLIC_CONFIG };
      }
      if (path === '/auth/me') {
        const user: AuthUserDto = {
          id: 'u1',
          email: 'reader@test.local',
          displayName: 'Reader',
          role: 'USER',
        };
        return { data: user };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const { unmount: unmountUser } = renderAdminRoutes('/admin/stories');
    expect(await screen.findByText('Không có quyền truy cập (403)')).toBeInTheDocument();
    unmountUser();

    // 3. ADMIN role
    localStorage.setItem(AUTH_TOKEN_KEY, 'admin-jwt');
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') {
        return { data: BASE_PUBLIC_CONFIG };
      }
      if (path === '/auth/me') {
        const admin: AuthUserDto = {
          id: 'a1',
          email: 'admin@test.local',
          displayName: 'Admin',
          role: 'ADMIN',
        };
        return { data: admin };
      }
      if (path === '/genres') {
        return { data: [] };
      }
      if (path.startsWith('/admin/stories')) {
        return {
          data: [],
          meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
        };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    renderAdminRoutes('/admin/stories');
    expect(await screen.findByText('Quản trị WedTruyen CMS')).toBeInTheDocument();
    expect(screen.getByText('Thêm truyện mới')).toBeInTheDocument();
  });

  it('AdminChaptersPage sorts multi-file upload using natural sort (1, 2, 10) and uploads FormData', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'admin-jwt');

    const storyDetail: AdminStoryDetailDto = {
      id: 's1',
      title: 'Truyện Test',
      slug: 'truyen-test',
      altTitle: null,
      author: 'Tác giả',
      coverUrl: null,
      status: 'ONGOING',
      isFeatured: false,
      totalViews: 0,
      lastChapterAt: null,
      description: null,
      genres: [],
      genreIds: [],
      chapters: [
        {
          id: 'ch1',
          chapterNumber: 1,
          title: 'Mở đầu',
          viewCount: 0,
          isPublished: false,
          publishedAt: null,
        },
      ],
    };

    const chapterDetail: AdminChapterDetailDto = {
      id: 'ch1',
      story: { id: 's1', title: 'Truyện Test', slug: 'truyen-test', coverUrl: null },
      chapterNumber: 1,
      title: 'Mở đầu',
      viewCount: 0,
      isPublished: false,
      publishedAt: null,
      prevChapterNumber: null,
      nextChapterNumber: null,
      pages: [],
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') {
        return { data: BASE_PUBLIC_CONFIG };
      }
      if (path === '/auth/me') {
        return {
          data: { id: 'a1', email: 'admin@test.local', displayName: 'Admin', role: 'ADMIN' },
        };
      }
      if (path === '/admin/stories/s1') {
        return { data: storyDetail };
      }
      if (path === '/admin/chapters/ch1') {
        return { data: chapterDetail };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: [
        {
          id: 'p1',
          pageNumber: 1,
          imageUrl: '/uploads/chapters/1.webp',
          width: 800,
          height: 1200,
          isLocalUpload: true,
        },
      ],
    });

    renderAdminRoutes('/admin/stories/s1/chapters');

    expect(await screen.findByText('Thông tin Chương 1')).toBeInTheDocument();

    const fileInput = screen.getByLabelText('Chọn nhiều file ảnh chương') as HTMLInputElement;
    const files = [
      new File(['a'], 'page_10.png', { type: 'image/png' }),
      new File(['b'], 'page_2.png', { type: 'image/png' }),
      new File(['c'], 'page_1.png', { type: 'image/png' }),
    ];

    fireEvent.change(fileInput, { target: { files } });

    const queueItems = await screen.findAllByText(/page_\d+\.png/);
    expect(queueItems.map((el) => el.textContent)).toEqual([
      '1. page_1.png',
      '2. page_2.png',
      '3. page_10.png',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu upload' }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/admin/chapters/ch1/pages/upload?mode=replace&sortByName=false',
        expect.any(FormData),
      );
    });

    const uploadCall = postSpy.mock.calls.find(
      ([path]) => path === '/admin/chapters/ch1/pages/upload?mode=replace&sortByName=false',
    );
    expect(uploadCall).toBeDefined();
    const uploadedForm = uploadCall?.[1] as FormData;
    const uploadedNames = uploadedForm.getAll('files').map((f) => (f as File).name);
    expect(uploadedNames).toEqual(['page_1.png', 'page_2.png', 'page_10.png']);
  });

  it('AdminMonetizationPage updates VietQR/Sponsor config and manages banners', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'admin-jwt');

    const siteConfig: SiteConfigDto = {
      vietqrEnabled: false,
      vietqrBankId: 'MB',
      vietqrAccountNo: '0123456789',
      vietqrAccountName: 'NGUYEN VAN A',
      vietqrDefaultMessage: 'Ung ho nhom dich',
      vietqrThankYouText: 'Cảm ơn bạn!',
      sponsorEnabled: false,
      sponsorUrls: [],
      cooldownMinutes: 30,
    };

    const existingBanner: BannerDto = {
      id: 'b1',
      title: 'Banner Top',
      position: 'HOME_TOP',
      imageUrl: '/uploads/banners/b1.webp',
      targetUrl: 'https://example.com',
      width: 1200,
      height: 300,
      sortOrder: 1,
      isActive: true,
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') {
        return { data: BASE_PUBLIC_CONFIG };
      }
      if (path === '/auth/me') {
        return {
          data: { id: 'a1', email: 'admin@test.local', displayName: 'Admin', role: 'ADMIN' },
        };
      }
      if (path === '/admin/config') {
        return { data: siteConfig };
      }
      if (path === '/admin/banners') {
        return { data: [existingBanner] };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValue({
      data: {
        ...siteConfig,
        vietqrEnabled: true,
        sponsorEnabled: true,
        sponsorUrls: ['https://sponsor.test/go'],
        cooldownMinutes: 15,
      },
    });
    const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue({ data: { deleted: true } });

    renderAdminRoutes('/admin/monetization');

    expect(await screen.findByText('Cấu hình Ủng hộ VietQR')).toBeInTheDocument();
    expect(screen.getByText('Banner Top')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Bật nút Ủng hộ (VietQR)'));
    fireEvent.click(screen.getByLabelText('Bật Sponsor Cooldown'));
    fireEvent.change(screen.getByLabelText('Danh sách URL Sponsor'), {
      target: { value: 'https://sponsor.test/go' },
    });
    fireEvent.change(screen.getByLabelText('Thời gian chờ Sponsor (phút)'), {
      target: { value: '15' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình Doanh thu' }));

    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith(
        '/admin/config',
        expect.objectContaining({
          vietqrEnabled: true,
          sponsorEnabled: true,
          sponsorUrls: ['https://sponsor.test/go'],
          cooldownMinutes: 15,
        }),
      );
    });

    fireEvent.click(screen.getByLabelText('Xoá banner Banner Top'));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('/admin/banners/b1');
    });
  });

  it('AdminCommentsPage & AdminGenresPage handle moderation and genre CRUD', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'admin-jwt');

    const comments: AdminCommentDto[] = [
      {
        id: 'c1',
        chapterId: 'ch1',
        content: 'Bình luận spam cần xoá',
        createdAt: '2026-01-01T00:00:00.000Z',
        user: { id: 'u2', displayName: 'Spammer', role: 'USER' },
        storySlug: 'truyen-test',
        chapterNumber: 1,
      },
    ];

    const genres: GenreDto[] = [{ id: 'g1', name: 'Hành động', slug: 'hanh-dong' }];

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') {
        return { data: BASE_PUBLIC_CONFIG };
      }
      if (path === '/auth/me') {
        return {
          data: { id: 'a1', email: 'admin@test.local', displayName: 'Admin', role: 'ADMIN' },
        };
      }
      if (path.startsWith('/admin/comments')) {
        return {
          data: comments,
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        };
      }
      if (path === '/genres') {
        return { data: genres };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue({ data: { deleted: true } });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { id: 'g2', name: 'Huyền huyễn', slug: 'huyen-huyen' },
    });

    const { unmount } = renderAdminRoutes('/admin/comments');
    expect(await screen.findByText('Bình luận spam cần xoá')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Xoá bình luận của Spammer'));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('/comments/c1');
    });
    unmount();

    renderAdminRoutes('/admin/genres');
    expect(await screen.findByText('Hành động')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tên thể loại mới'), {
      target: { value: 'Huyền huyễn' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Thêm thể loại' }));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/admin/genres', { name: 'Huyền huyễn' });
    });
    expect(await screen.findByText('Huyền huyễn')).toBeInTheDocument();
  });

  it('AdminStoriesPage sends null for cleared optional fields when editing a story', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'admin-jwt');

    const existingStory: AdminStoryDetailDto = {
      id: 's1',
      title: 'Truyện Cũ',
      slug: 'truyen-cu',
      altTitle: 'Tên phụ cũ',
      author: 'Tác giả cũ',
      coverUrl: 'https://example.com/old-cover.webp',
      status: 'ONGOING',
      isFeatured: false,
      totalViews: 10,
      lastChapterAt: null,
      description: 'Mô tả cũ',
      genres: [],
      genreIds: [],
      chapters: [],
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') {
        return { data: BASE_PUBLIC_CONFIG };
      }
      if (path === '/auth/me') {
        return {
          data: { id: 'a1', email: 'admin@test.local', displayName: 'Admin', role: 'ADMIN' },
        };
      }
      if (path === '/genres') {
        return { data: [] };
      }
      if (path.startsWith('/admin/stories?')) {
        return {
          data: [
            {
              id: existingStory.id,
              title: existingStory.title,
              slug: existingStory.slug,
              altTitle: existingStory.altTitle,
              author: existingStory.author,
              coverUrl: existingStory.coverUrl,
              status: existingStory.status,
              isFeatured: existingStory.isFeatured,
              totalViews: existingStory.totalViews,
              lastChapterAt: existingStory.lastChapterAt,
              genres: existingStory.genres,
            },
          ],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        };
      }
      if (path === '/admin/stories/s1') {
        return { data: existingStory };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      data: {
        ...existingStory,
        altTitle: null,
        author: null,
        coverUrl: null,
        description: null,
      },
    });

    renderAdminRoutes('/admin/stories');

    expect(await screen.findByText('Truyện Cũ')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Truyện Cũ' }));

    expect(await screen.findByText('Chỉnh sửa truyện')).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('Tên phụ cũ'), { target: { value: '   ' } });
    fireEvent.change(screen.getByDisplayValue('Tác giả cũ'), { target: { value: '' } });
    fireEvent.change(screen.getByDisplayValue('https://example.com/old-cover.webp'), {
      target: { value: '' },
    });
    fireEvent.change(screen.getByDisplayValue('Mô tả cũ'), { target: { value: '  ' } });

    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/admin/stories/s1', {
        title: 'Truyện Cũ',
        altTitle: null,
        author: null,
        description: null,
        status: 'ONGOING',
        isFeatured: false,
        coverUrl: null,
        genreIds: [],
      });
    });
  });

  it('AdminChaptersPage preserves manual queue reorder and sends sortByName=false', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'admin-jwt');

    const storyDetail: AdminStoryDetailDto = {
      id: 's1',
      title: 'Truyện Test',
      slug: 'truyen-test',
      altTitle: null,
      author: 'Tác giả',
      coverUrl: null,
      status: 'ONGOING',
      isFeatured: false,
      totalViews: 0,
      lastChapterAt: null,
      description: null,
      genres: [],
      genreIds: [],
      chapters: [
        {
          id: 'ch1',
          chapterNumber: 1,
          title: 'Mở đầu',
          viewCount: 0,
          isPublished: false,
          publishedAt: null,
        },
      ],
    };

    const chapterDetail: AdminChapterDetailDto = {
      id: 'ch1',
      story: { id: 's1', title: 'Truyện Test', slug: 'truyen-test', coverUrl: null },
      chapterNumber: 1,
      title: 'Mở đầu',
      viewCount: 0,
      isPublished: false,
      publishedAt: null,
      prevChapterNumber: null,
      nextChapterNumber: null,
      pages: [],
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') {
        return { data: BASE_PUBLIC_CONFIG };
      }
      if (path === '/auth/me') {
        return {
          data: { id: 'a1', email: 'admin@test.local', displayName: 'Admin', role: 'ADMIN' },
        };
      }
      if (path === '/admin/stories/s1') {
        return { data: storyDetail };
      }
      if (path === '/admin/chapters/ch1') {
        return { data: chapterDetail };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: [] });

    renderAdminRoutes('/admin/stories/s1/chapters');

    expect(await screen.findByText('Thông tin Chương 1')).toBeInTheDocument();

    const fileInput = screen.getByLabelText('Chọn nhiều file ảnh chương') as HTMLInputElement;
    const files = [
      new File(['a'], 'page_1.png', { type: 'image/png' }),
      new File(['b'], 'page_2.png', { type: 'image/png' }),
    ];

    fireEvent.change(fileInput, { target: { files } });

    expect(await screen.findByText('1. page_1.png')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đưa page_2.png lên' }));

    const reorderedItems = await screen.findAllByText(/page_\d+\.png/);
    expect(reorderedItems.map((el) => el.textContent)).toEqual([
      '1. page_2.png',
      '2. page_1.png',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu upload' }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/admin/chapters/ch1/pages/upload?mode=replace&sortByName=false',
        expect.any(FormData),
      );
    });

    const uploadCall = postSpy.mock.calls.find(
      ([path]) => path === '/admin/chapters/ch1/pages/upload?mode=replace&sortByName=false',
    );
    const uploadedForm = uploadCall?.[1] as FormData;
    const uploadedNames = uploadedForm.getAll('files').map((f) => (f as File).name);
    expect(uploadedNames).toEqual(['page_2.png', 'page_1.png']);
  });
});
