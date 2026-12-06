import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DonateModal from '../src/components/DonateModal';
import PromoBannerSlot from '../src/components/PromoBannerSlot';
import { AuthProvider } from '../src/hooks/useAuth';
import { BookmarksProvider } from '../src/hooks/useBookmarks';
import { PublicConfigProvider } from '../src/hooks/usePublicConfig';
import {
  GUEST_HISTORY_STORAGE_KEY,
  ReadingHistoryProvider,
} from '../src/hooks/useReadingHistory';
import { ThemeProvider } from '../src/hooks/useTheme';
import ChapterReaderPage from '../src/pages/ChapterReaderPage';
import SearchPage from '../src/pages/SearchPage';
import StoryDetailPage from '../src/pages/StoryDetailPage';
import { apiClient } from '../src/services/apiClient';
import type {
  BannerDto,
  ChapterDetailDto,
  PublicConfigDto,
  ReadingHistoryItemDto,
  StoryDetailDto,
} from '../src/types/api';

function TestProviders({
  children,
  initialEntries = ['/'],
}: {
  children: ReactNode;
  initialEntries?: string[];
}) {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ReadingHistoryProvider>
          <BookmarksProvider>
            <PublicConfigProvider>
              <MemoryRouter initialEntries={initialEntries}>{children}</MemoryRouter>
            </PublicConfigProvider>
          </BookmarksProvider>
        </ReadingHistoryProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

const BASE_PUBLIC_CONFIG: PublicConfigDto = {
  vietqr: {
    enabled: true,
    bankId: 'MB',
    accountNo: '0123456789',
    accountName: 'NGUYEN VAN A',
    defaultMessage: 'Ung ho nhom dich',
    thankYouText: 'Cảm ơn bạn đã ủng hộ!',
  },
  sponsor: {
    enabled: false,
    urls: [],
    cooldownMinutes: 30,
  },
  banners: {
    homeTop: [],
    chapterEnd: [],
  },
};

const SAMPLE_STORY: StoryDetailDto = {
  id: 'story-1',
  title: 'Độc Bộ Tiêu Dao',
  slug: 'doc-bo-tieu-dao',
  altTitle: null,
  author: 'Mặc Hương',
  coverUrl: '/uploads/covers/sample.webp',
  status: 'ONGOING',
  isFeatured: true,
  totalViews: 1500,
  lastChapterAt: '2026-01-01T00:00:00.000Z',
  description: 'Mô tả truyện mẫu',
  genres: [{ id: 'g1', name: 'Hành động', slug: 'hanh-dong' }],
  chapters: [
    {
      id: 'ch-3',
      chapterNumber: 3,
      title: 'Chương 3',
      viewCount: 300,
      publishedAt: '2026-01-03T00:00:00.000Z',
    },
    {
      id: 'ch-2',
      chapterNumber: 2,
      title: 'Chương 2',
      viewCount: 400,
      publishedAt: '2026-01-02T00:00:00.000Z',
    },
    {
      id: 'ch-1',
      chapterNumber: 1,
      title: 'Chương 1',
      viewCount: 800,
      publishedAt: '2026-01-01T00:00:00.000Z',
    },
  ],
};

function makeChapterDetail(overrides: Partial<ChapterDetailDto> = {}): ChapterDetailDto {
  return {
    id: 'ch-2',
    story: {
      id: 'story-1',
      title: 'Độc Bộ Tiêu Dao',
      slug: 'doc-bo-tieu-dao',
      coverUrl: '/uploads/covers/sample.webp',
    },
    chapterNumber: 2,
    title: 'Chương 2',
    viewCount: 400,
    publishedAt: '2026-01-02T00:00:00.000Z',
    prevChapterNumber: 1,
    nextChapterNumber: 3,
    pages: Array.from({ length: 6 }).map((_, idx) => ({
      id: `page-${idx + 1}`,
      pageNumber: idx + 1,
      imageUrl: `/uploads/chapters/p${idx + 1}.webp`,
      width: 800,
      height: 3200,
      isLocalUpload: true,
    })),
    ...overrides,
  };
}

describe('Reader Experience & Components', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('TC-006: StoryDetailPage read chapters & resume button', () => {
    it('dims read chapters and shows "Đọc tiếp Chương X" matching lastChapterNumber', async () => {
      const historyItem: ReadingHistoryItemDto = {
        storyId: 'story-1',
        lastChapterId: 'ch-2',
        lastChapterNumber: 2,
        pageIndex: 3,
        scrollPercent: 45,
        readChapterIds: ['ch-1', 'ch-2'],
        updatedAt: '2026-01-02T10:00:00.000Z',
      };
      localStorage.setItem(GUEST_HISTORY_STORAGE_KEY, JSON.stringify([historyItem]));

      vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
        if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
        if (path === '/stories/doc-bo-tieu-dao') return { data: SAMPLE_STORY };
        throw new Error(`Unexpected GET ${path}`);
      });

      render(
        <TestProviders initialEntries={['/stories/doc-bo-tieu-dao']}>
          <Routes>
            <Route path="/stories/:slug" element={<StoryDetailPage />} />
          </Routes>
        </TestProviders>,
      );

      expect(await screen.findByRole('button', { name: /Đọc tiếp Chương 2/i })).toBeInTheDocument();

      const ch1Link = screen.getByRole('link', { name: /Chương 1/i });
      const ch2Link = screen.getByRole('link', { name: /Chương 2/i });
      const ch3Link = screen.getByRole('link', { name: /Chương 3/i });

      expect(ch1Link).toHaveAttribute('data-read', 'true');
      expect(ch2Link).toHaveAttribute('data-read', 'true');
      expect(ch3Link).toHaveAttribute('data-read', 'false');
    });
  });

  describe('TC-008: ChapterReaderPage Zero-CLS & eager/lazy loading (BR-013)', () => {
    it('renders centered max-w-[800px] gap-0 strip with aspect-ratio and eager/lazy attributes', async () => {
      const chapter = makeChapterDetail();
      vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
        if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
        if (path === '/stories/doc-bo-tieu-dao/chapters/2') return { data: chapter };
        if (path === '/stories/doc-bo-tieu-dao') return { data: SAMPLE_STORY };
        if (path.includes('/comments')) {
          return { data: [], meta: { page: 1, limit: 20, total: 0, hasMore: false } };
        }
        throw new Error(`Unexpected GET ${path}`);
      });

      render(
        <TestProviders initialEntries={['/stories/doc-bo-tieu-dao/chapters/2']}>
          <Routes>
            <Route
              path="/stories/:slug/chapters/:chapterNumber"
              element={<ChapterReaderPage />}
            />
          </Routes>
        </TestProviders>,
      );

      const strip = await screen.findByTestId('reader-image-strip');
      expect(strip.className).toContain('max-w-[800px]');
      expect(strip.className).toContain('gap-0');

      const images = screen.getAllByRole('img');
      expect(images).toHaveLength(6);

      images.forEach((img, index) => {
        expect(img).toHaveAttribute('width', '800');
        expect(img).toHaveAttribute('height', '3200');
        expect((img as HTMLImageElement).style.aspectRatio).toBe('800 / 3200');
        expect(img).toHaveAttribute('loading', index < 3 ? 'eager' : 'lazy');
      });
    });
  });

  describe('TC-010: ChapterReaderPage 70% scroll preload (BR-014)', () => {
    it('fetches next chapter with ?preload=1 once and preloads up to 3 images at >=70% scroll', async () => {
      const currentChapter = makeChapterDetail({ id: 'ch-2', chapterNumber: 2, nextChapterNumber: 3 });
      const nextChapter = makeChapterDetail({
        id: 'ch-3',
        chapterNumber: 3,
        prevChapterNumber: 2,
        nextChapterNumber: null,
        pages: [
          { id: 'n1', pageNumber: 1, imageUrl: '/uploads/chapters/n1.webp', width: 800, height: 1200, isLocalUpload: true },
          { id: 'n2', pageNumber: 2, imageUrl: '/uploads/chapters/n2.webp', width: 800, height: 1200, isLocalUpload: true },
          { id: 'n3', pageNumber: 3, imageUrl: '/uploads/chapters/n3.webp', width: 800, height: 1200, isLocalUpload: true },
          { id: 'n4', pageNumber: 4, imageUrl: '/uploads/chapters/n4.webp', width: 800, height: 1200, isLocalUpload: true },
        ],
      });

      const preloadedSrcs: string[] = [];
      class MockImage {
        set src(value: string) {
          preloadedSrcs.push(value);
        }
      }
      vi.stubGlobal('Image', MockImage);

      const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
        if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
        if (path === '/stories/doc-bo-tieu-dao/chapters/2') return { data: currentChapter };
        if (path === '/stories/doc-bo-tieu-dao/chapters/3?preload=1') return { data: nextChapter };
        if (path === '/stories/doc-bo-tieu-dao') return { data: SAMPLE_STORY };
        if (path.includes('/comments')) {
          return { data: [], meta: { page: 1, limit: 20, total: 0, hasMore: false } };
        }
        throw new Error(`Unexpected GET ${path}`);
      });

      render(
        <TestProviders initialEntries={['/stories/doc-bo-tieu-dao/chapters/2']}>
          <Routes>
            <Route
              path="/stories/:slug/chapters/:chapterNumber"
              element={<ChapterReaderPage />}
            />
          </Routes>
        </TestProviders>,
      );

      await screen.findByTestId('reader-image-strip');

      Object.defineProperty(document.documentElement, 'scrollHeight', {
        configurable: true,
        value: 2000,
      });
      Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        value: 1000,
      });
      Object.defineProperty(window, 'scrollY', {
        configurable: true,
        value: 750,
      });

      fireEvent.scroll(window);
      fireEvent.scroll(window);

      await waitFor(() => {
        expect(preloadedSrcs).toEqual([
          '/uploads/chapters/n1.webp',
          '/uploads/chapters/n2.webp',
          '/uploads/chapters/n3.webp',
        ]);
      });

      const preloadCalls = getSpy.mock.calls.filter(([p]) => p.includes('preload=1'));
      expect(preloadCalls).toHaveLength(1);
    });
  });

  describe('TC-011: ChapterReaderPage image error retry (EX-004)', () => {
    it('shows retry button for errored page only and reloads with ?retry=1', async () => {
      const chapter = makeChapterDetail();
      vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
        if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
        if (path === '/stories/doc-bo-tieu-dao/chapters/2') return { data: chapter };
        if (path === '/stories/doc-bo-tieu-dao') return { data: SAMPLE_STORY };
        if (path.includes('/comments')) {
          return { data: [], meta: { page: 1, limit: 20, total: 0, hasMore: false } };
        }
        throw new Error(`Unexpected GET ${path}`);
      });

      render(
        <TestProviders initialEntries={['/stories/doc-bo-tieu-dao/chapters/2']}>
          <Routes>
            <Route
              path="/stories/:slug/chapters/:chapterNumber"
              element={<ChapterReaderPage />}
            />
          </Routes>
        </TestProviders>,
      );

      const images = await screen.findAllByRole('img');
      fireEvent.error(images[1]);

      expect(await screen.findByText(/Không tải được ảnh trang #2/i)).toBeInTheDocument();
      const retryBtn = screen.getByRole('button', { name: /Tải lại ảnh/i });
      expect(screen.getAllByRole('img')).toHaveLength(5);

      fireEvent.click(retryBtn);

      const updatedImages = await screen.findAllByRole('img');
      expect(updatedImages).toHaveLength(6);
      expect(updatedImages[1]).toHaveAttribute('src', '/uploads/chapters/p2.webp?retry=1');
    });
  });

  describe('TC-013: ChapterReaderPage restore scroll by pageIndex (BR-017)', () => {
    it('calls scrollIntoView on page element matching saved pageIndex', async () => {
      const historyItem: ReadingHistoryItemDto = {
        storyId: 'story-1',
        lastChapterId: 'ch-2',
        lastChapterNumber: 2,
        pageIndex: 5,
        scrollPercent: 80,
        readChapterIds: ['ch-1', 'ch-2'],
        updatedAt: '2026-01-02T10:00:00.000Z',
      };
      localStorage.setItem(GUEST_HISTORY_STORAGE_KEY, JSON.stringify([historyItem]));

      const scrollIntoViewMock = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoViewMock;

      const chapter = makeChapterDetail();
      vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
        if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
        if (path === '/stories/doc-bo-tieu-dao/chapters/2') return { data: chapter };
        if (path === '/stories/doc-bo-tieu-dao') return { data: SAMPLE_STORY };
        if (path.includes('/comments')) {
          return { data: [], meta: { page: 1, limit: 20, total: 0, hasMore: false } };
        }
        throw new Error(`Unexpected GET ${path}`);
      });

      render(
        <TestProviders initialEntries={['/stories/doc-bo-tieu-dao/chapters/2']}>
          <Routes>
            <Route
              path="/stories/:slug/chapters/:chapterNumber"
              element={<ChapterReaderPage />}
            />
          </Routes>
        </TestProviders>,
      );

      await screen.findByTestId('reader-image-strip');

      await waitFor(() => {
        expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
      });
      const calledElement = scrollIntoViewMock.mock.instances[0] as HTMLElement;
      expect(calledElement.getAttribute('data-page-index')).toBe('5');
    });
  });

  describe('TC-023 & TC-024: DonateModal VietQR & fallback (BR-022, EX-013)', () => {
    it('generates VietQR QuickLink with unaccented addInfo and omits amount for Tuỳ tâm', () => {
      render(
        <DonateModal
          isOpen
          onClose={vi.fn()}
          vietqr={BASE_PUBLIC_CONFIG.vietqr}
        />,
      );

      const messageInput = screen.getByLabelText(/Lời nhắn chuyển khoản/i);
      fireEvent.change(messageInput, { target: { value: 'Ủng hộ truyện!' } });
      fireEvent.click(screen.getByRole('button', { name: '20.000đ' }));

      const qrImg = screen.getByAltText('Mã QR chuyển khoản VietQR') as HTMLImageElement;
      expect(qrImg.src).toContain('https://img.vietqr.io/image/MB-0123456789-compact2.png');
      expect(qrImg.src).toContain('amount=20000');
      expect(qrImg.src).toContain('addInfo=Ung%20ho%20truyen');

      fireEvent.click(screen.getByRole('button', { name: 'Tuỳ tâm' }));
      expect(qrImg.src).not.toContain('amount=');
    });

    it('hides Donate button when vietqrEnabled=false and keeps STK + Copy when QR fails', async () => {
      const disabledConfig: PublicConfigDto = {
        ...BASE_PUBLIC_CONFIG,
        vietqr: { ...BASE_PUBLIC_CONFIG.vietqr, enabled: false },
      };

      vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
        if (path === '/config/public') return { data: disabledConfig };
        if (path === '/stories/doc-bo-tieu-dao') return { data: SAMPLE_STORY };
        throw new Error(`Unexpected GET ${path}`);
      });

      const { unmount } = render(
        <TestProviders initialEntries={['/stories/doc-bo-tieu-dao']}>
          <Routes>
            <Route path="/stories/:slug" element={<StoryDetailPage />} />
          </Routes>
        </TestProviders>,
      );

      await screen.findByRole('heading', { name: 'Độc Bộ Tiêu Dao' });
      expect(screen.queryByRole('button', { name: /Ủng hộ/i })).not.toBeInTheDocument();
      unmount();

      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: writeTextMock },
      });

      render(
        <DonateModal
          isOpen
          onClose={vi.fn()}
          vietqr={BASE_PUBLIC_CONFIG.vietqr}
        />,
      );

      const qrImg = screen.getByAltText('Mã QR chuyển khoản VietQR');
      fireEvent.error(qrImg);

      expect(
        screen.queryByAltText('Mã QR chuyển khoản VietQR'),
      ).not.toBeInTheDocument();
      expect(screen.getByText('0123456789')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Copy STK/i }));
      expect(writeTextMock).toHaveBeenCalledWith('0123456789');
    });
  });

  describe('TC-027: PromoBannerSlot sorting, Zero-CLS & neutral naming (BR-025, RSK-03)', () => {
    it('renders active CHAPTER_END banners sorted by sortOrder with width/height and hides inactive ones', () => {
      const banners: BannerDto[] = [
        {
          id: 'b-2',
          title: 'Banner Thu 2',
          position: 'CHAPTER_END',
          imageUrl: '/uploads/banners/b2.webp',
          targetUrl: 'https://partner2.example',
          width: 1200,
          height: 300,
          sortOrder: 2,
          isActive: true,
        },
        {
          id: 'b-inactive',
          title: 'Banner An',
          position: 'CHAPTER_END',
          imageUrl: '/uploads/banners/b3.webp',
          targetUrl: 'https://partner3.example',
          width: 1200,
          height: 300,
          sortOrder: 0,
          isActive: false,
        },
        {
          id: 'b-1',
          title: 'Banner Thu 1',
          position: 'CHAPTER_END',
          imageUrl: '/uploads/banners/b1.webp',
          targetUrl: 'https://partner1.example',
          width: 1200,
          height: 240,
          sortOrder: 1,
          isActive: true,
        },
      ];

      const { container } = render(<PromoBannerSlot banners={banners} position="CHAPTER_END" />);

      const imgs = screen.getAllByRole('img');
      expect(imgs).toHaveLength(2);
      expect(imgs[0]).toHaveAttribute('alt', 'Banner Thu 1');
      expect(imgs[0]).toHaveAttribute('width', '1200');
      expect(imgs[0]).toHaveAttribute('height', '240');
      expect(imgs[1]).toHaveAttribute('alt', 'Banner Thu 2');
      expect(screen.queryByAltText('Banner An')).not.toBeInTheDocument();

      expect(container.querySelector('.ad-banner')).toBeNull();
      expect(container.querySelector('.adsbox')).toBeNull();
    });
  });

  describe('T39: SearchPage multi-genre filter', () => {
    it('supports selecting multiple genres simultaneously and updates /stories query param', async () => {
      const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
        if (path === '/genres') {
          return {
            data: [
              { id: 'g1', name: 'Action', slug: 'action' },
              { id: 'g2', name: 'Romance', slug: 'romance' },
              { id: 'g3', name: 'Comedy', slug: 'comedy' },
            ],
          };
        }
        if (path.startsWith('/stories')) {
          return {
            data: [],
            meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
          };
        }
        if (path === '/config/public') {
          return { data: BASE_PUBLIC_CONFIG };
        }
        throw new Error(`Unexpected GET ${path}`);
      });

      render(
        <TestProviders initialEntries={['/search?genre=action']}>
          <Routes>
            <Route path="/search" element={<SearchPage />} />
          </Routes>
        </TestProviders>,
      );

      const actionBtn = await screen.findByRole('button', { name: 'Action' });
      const romanceBtn = screen.getByRole('button', { name: 'Romance' });
      expect(actionBtn).toHaveAttribute('aria-pressed', 'true');
      expect(romanceBtn).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(romanceBtn);

      await waitFor(() => {
        expect(getSpy).toHaveBeenCalledWith(
          expect.stringMatching(/^\/stories\?.*genre=action(%2C|,)romance/),
          { skipAuth: true },
        );
      });

      expect(screen.getByRole('button', { name: 'Action' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Romance' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(screen.getByText('Đã chọn 2 — khớp tất cả')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn' }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Action' })).toHaveAttribute(
          'aria-pressed',
          'false',
        );
      });
    });
  });
});
