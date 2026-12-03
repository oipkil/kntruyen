import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import DonateModal from '../src/components/DonateModal';
import { AuthProvider } from '../src/hooks/useAuth';
import { BookmarksProvider } from '../src/hooks/useBookmarks';
import { PublicConfigProvider } from '../src/hooks/usePublicConfig';
import { ReadingHistoryProvider } from '../src/hooks/useReadingHistory';
import { ThemeProvider } from '../src/hooks/useTheme';
import { apiClient } from '../src/services/apiClient';
import type { DonationLeaderboardDto, PublicConfigDto } from '../src/types/api';

const BASE_PUBLIC_CONFIG: PublicConfigDto = {
  vietqr: {
    enabled: true,
    bankId: 'VCB',
    accountNo: '0123456789',
    accountName: 'NGUYEN VAN A',
    defaultMessage: 'Ung ho nhom dich',
    thankYouText: 'Cảm ơn bạn đã ủng hộ!',
  },
  sponsor: { enabled: false, urls: [], cooldownMinutes: 30 },
  banners: { homeTop: [], chapterEnd: [] },
};

const SAMPLE_LEADERBOARD: DonationLeaderboardDto = {
  topDonors: [
    { donorName: 'Độc giả VIP', totalAmount: 500_000, donationCount: 2 },
    { donorName: 'Fan Truyện', totalAmount: 100_000, donationCount: 1 },
  ],
  recentDonations: [
    {
      id: 'don-1',
      donorName: 'Độc giả VIP',
      amount: 200_000,
      message: 'Chúc nhóm dịch ra chương đều!',
      provider: 'SEPAY',
      createdAt: '2026-12-03T10:00:00.000Z',
    },
  ],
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

describe('V4B Features (T17)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('TC-065a: AuthPage renders Forgot Password link and disabled Google button when VITE_GOOGLE_CLIENT_ID is unset', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      throw new Error(`Unexpected GET ${path}`);
    });

    renderWithProviders(<AppRoutes />, ['/login']);

    const forgotLink = await screen.findByRole('link', { name: 'Quên mật khẩu?' });
    expect(forgotLink.getAttribute('href')).toBe('/forgot-password');

    const googleBtn = screen.getByRole('button', { name: 'Đăng nhập bằng Google' });
    expect(googleBtn).toBeDisabled();
  });

  it('TC-065b: ForgotPasswordPage submits email to /auth/forgot-password and displays confirmation message', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      throw new Error(`Unexpected GET ${path}`);
    });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { message: 'Nếu email tồn tại, liên kết đặt lại mật khẩu đã được gửi.' },
    });

    renderWithProviders(<AppRoutes />, ['/forgot-password']);

    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: 'reader@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hướng dẫn đặt lại' }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/auth/forgot-password',
        { email: 'reader@example.com' },
        { skipAuth: true },
      );
    });

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Nếu email tồn tại, liên kết đặt lại mật khẩu đã được gửi.',
    );
  });

  it('TC-065c: ResetPasswordPage reads token from URL, validates matching passwords, and submits /auth/reset-password', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      throw new Error(`Unexpected GET ${path}`);
    });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { message: 'Đặt lại mật khẩu thành công.' },
    });

    renderWithProviders(<AppRoutes />, ['/reset-password?token=valid-reset-token']);

    fireEvent.change(await screen.findByLabelText('Mật khẩu mới'), {
      target: { value: 'NewPass123' },
    });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), {
      target: { value: 'Mismatch123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật mật khẩu' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Mật khẩu xác nhận không khớp.');
    expect(postSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), {
      target: { value: 'NewPass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật mật khẩu' }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/auth/reset-password',
        { token: 'valid-reset-token', newPassword: 'NewPass123' },
        { skipAuth: true },
      );
    });

    expect(await screen.findByRole('status')).toHaveTextContent('Đặt lại mật khẩu thành công.');
    expect(screen.getByRole('link', { name: 'Đăng nhập ngay' }).getAttribute('href')).toBe('/login');
  });

  it('TC-066a: DonateModal switches to Top Ủng Hộ tab and renders leaderboard from API', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: SAMPLE_LEADERBOARD });

    render(
      <DonateModal
        isOpen
        onClose={() => {}}
        vietqr={BASE_PUBLIC_CONFIG.vietqr}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Top Ủng Hộ' }));

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/donations/leaderboard', { skipAuth: true });
    });

    expect(await screen.findByText('Top 10 Người Ủng Hộ')).toBeInTheDocument();
    expect(screen.getAllByText('Độc giả VIP').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Chúc nhóm dịch ra chương đều!')).toBeInTheDocument();
  });

  it('TC-066b: RankingPage switches to Top Ủng Hộ tab and renders donor leaderboard', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') return { data: BASE_PUBLIC_CONFIG };
      if (path.startsWith('/ranking')) return { data: [] };
      if (path === '/donations/leaderboard') return { data: SAMPLE_LEADERBOARD };
      throw new Error(`Unexpected GET ${path}`);
    });

    renderWithProviders(<AppRoutes />, ['/ranking']);

    const donateTab = await screen.findByRole('tab', { name: 'Top Ủng Hộ' });
    fireEvent.click(donateTab);

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/donations/leaderboard', { skipAuth: true });
    });

    expect(await screen.findByText('Fan Truyện')).toBeInTheDocument();
    expect(screen.getByText('Ủng hộ gần đây')).toBeInTheDocument();
  });
});
