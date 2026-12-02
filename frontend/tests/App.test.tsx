import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { apiClient } from '../src/services/apiClient';

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders heading', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/config/public') {
        return {
          data: {
            vietqr: {
              enabled: false,
              bankId: '',
              accountNo: '',
              accountName: '',
              defaultMessage: '',
              thankYouText: '',
            },
            sponsor: { enabled: false, urls: [], cooldownMinutes: 30 },
            banners: { homeTop: [], chapterEnd: [] },
          },
        };
      }
      return {
        data: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
      };
    });

    render(<App />);
    expect(screen.getByRole('heading', { name: 'WedTruyen' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Mới cập nhật')).toBeInTheDocument();
    });
  });
});
