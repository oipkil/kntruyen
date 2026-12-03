export type UserRole = 'USER' | 'TRANSLATOR' | 'ADMIN';
export type StoryStatus = 'ONGOING' | 'COMPLETED' | 'HIDDEN';
export type BannerPosition = 'HOME_TOP' | 'CHAPTER_END';
export type ReportReason = 'BROKEN_IMAGE' | 'WRONG_ORDER' | 'MISSING_PAGES' | 'OTHER';
export type ReportStatus = 'PENDING' | 'RESOLVED' | 'DISMISSED';

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
}

export interface AuthUserDto {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  avatarUrl?: string | null;
  notificationsSeenAt?: string | null;
}

export interface AuthResponseDto {
  token: string;
  user: AuthUserDto;
}

export interface GenreDto {
  id: string;
  name: string;
  slug: string;
}

export interface StorySummaryDto {
  id: string;
  title: string;
  slug: string;
  altTitle: string | null;
  author: string | null;
  coverUrl: string | null;
  status: StoryStatus;
  isFeatured: boolean;
  totalViews: number;
  ratingAvg: number;
  ratingCount: number;
  ownerId?: string | null;
  lastChapterAt: string | null;
  latestChapters: Array<{
    id: string;
    chapterNumber: number;
    title: string | null;
    publishedAt: string | null;
  }>;
  genres: GenreDto[];
}

export interface StoryDetailDto extends Omit<StorySummaryDto, 'latestChapters'> {
  description: string | null;
  chapters: Array<{
    id: string;
    chapterNumber: number;
    title: string | null;
    viewCount: number;
    isPublished?: boolean;
    publishedAt: string | null;
  }>;
}

export interface ChapterPageDto {
  id: string;
  pageNumber: number;
  imageUrl: string;
  width: number | null;
  height: number | null;
  isLocalUpload: boolean;
}

export interface ChapterDetailDto {
  id: string;
  story: {
    id: string;
    title: string;
    slug: string;
    coverUrl: string | null;
  };
  chapterNumber: number;
  title: string | null;
  viewCount: number;
  publishedAt: string | null;
  prevChapterNumber: number | null;
  nextChapterNumber: number | null;
  pages: ChapterPageDto[];
}

export interface ReadingHistoryItemDto {
  storyId: string;
  story?: {
    title: string;
    slug: string;
    coverUrl: string | null;
  };
  lastChapterId: string;
  lastChapterNumber: number;
  pageIndex: number;
  scrollPercent: number;
  readChapterIds: string[];
  updatedAt: string;
}

export interface CommentDto {
  id: string;
  chapterId: string;
  parentId: string | null;
  content: string;
  likeCount: number;
  isLiked: boolean;
  createdAt: string;
  user: {
    id: string;
    displayName: string;
    role: UserRole;
  };
  replies?: CommentDto[];
}

export interface CommentLikeToggleDto {
  liked: boolean;
  likeCount: number;
}

export interface StoryMetaDto {
  title: string;
  description: string;
  image: string | null;
  url: string;
  type: 'book';
}

export interface AdminUserDto extends AuthUserDto {
  createdAt: string;
}

export interface BannerDto {
  id: string;
  title: string;
  position: BannerPosition;
  imageUrl: string;
  targetUrl: string;
  width: number;
  height: number;
  sortOrder: number;
  isActive: boolean;
}

export interface SiteConfigDto {
  vietqrEnabled: boolean;
  vietqrBankId: string;
  vietqrAccountNo: string;
  vietqrAccountName: string;
  vietqrDefaultMessage: string;
  vietqrThankYouText: string;
  sponsorEnabled: boolean;
  sponsorUrls: string[];
  cooldownMinutes: number;
  updatedAt: string;
}

export interface PublicConfigDto {
  vietqr: {
    enabled: boolean;
    bankId: string;
    accountNo: string;
    accountName: string;
    defaultMessage: string;
    thankYouText: string;
  };
  sponsor: {
    enabled: boolean;
    urls: string[];
    cooldownMinutes: number;
  };
  banners: {
    homeTop: BannerDto[];
    chapterEnd: BannerDto[];
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CommentPaginationMeta {
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
    }
  }
}

export interface BookmarkDto {
  storyId: string;
  createdAt: string;
  hasNewChapter: boolean;
  story: StorySummaryDto;
}

export type RankingPeriod = 'day' | 'week' | 'month';

export type RankingItemDto = StorySummaryDto & { rankViews: number };

export interface ChapterReportDto {
  id: string;
  chapterId: string;
  userId: string;
  reason: ReportReason;
  description: string | null;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminChapterReportDto extends ChapterReportDto {
  user: {
    id: string;
    displayName: string;
    email: string;
  };
  chapter: {
    id: string;
    chapterNumber: number;
    title: string | null;
    story: {
      id: string;
      title: string;
      slug: string;
    };
  };
}

export interface StoryRatingSummaryDto {
  ratingAvg: number;
  ratingCount: number;
  userScore: number | null;
}

export interface AdminDashboardDto {
  counts: {
    stories: number;
    publicStories: number;
    hiddenStories: number;
    chapters: number;
    comments: number;
    pendingReports: number;
    totalViews: number;
  };
  dailyViews: Array<{
    day: string;
    views: number;
  }>;
  topStories: StorySummaryDto[];
}

export interface DonationDto {
  id: string;
  userId: string | null;
  donorName: string;
  amount: number;
  message: string | null;
  provider: string;
  externalTxId: string;
  createdAt: string;
}

export interface TopDonorDto {
  donorName: string;
  totalAmount: number;
  donationCount: number;
  lastDonatedAt: string;
}

export interface DonationLeaderboardDto {
  topDonors: TopDonorDto[];
  recentDonations: DonationDto[];
}

