import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiClient } from '../services/apiClient';
import type { ApiResponse, PublicConfigDto } from '../types/api';

export const DEFAULT_PUBLIC_CONFIG: PublicConfigDto = {
  vietqr: {
    enabled: false,
    bankId: '',
    accountNo: '',
    accountName: '',
    defaultMessage: 'Ung ho nhom dich',
    thankYouText: 'Cảm ơn bạn đã ủng hộ nhóm dịch!',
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

interface PublicConfigContextValue {
  config: PublicConfigDto;
  isLoading: boolean;
  error: string | null;
  refreshConfig: () => Promise<void>;
}

const PublicConfigContext = createContext<PublicConfigContextValue | null>(null);

export function PublicConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<PublicConfigDto>(DEFAULT_PUBLIC_CONFIG);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshConfig = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<ApiResponse<PublicConfigDto>>('/config/public', {
        skipAuth: true,
      });
      setConfig(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải cấu hình.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  const value = useMemo<PublicConfigContextValue>(
    () => ({
      config,
      isLoading,
      error,
      refreshConfig,
    }),
    [config, isLoading, error, refreshConfig],
  );

  return (
    <PublicConfigContext.Provider value={value}>{children}</PublicConfigContext.Provider>
  );
}

export function usePublicConfig(): PublicConfigContextValue {
  const ctx = useContext(PublicConfigContext);
  const [fallbackConfig, setFallbackConfig] = useState<PublicConfigDto>(DEFAULT_PUBLIC_CONFIG);
  const [fallbackLoading, setFallbackLoading] = useState<boolean>(!ctx);
  const [fallbackError, setFallbackError] = useState<string | null>(null);

  const fetchStandalone = useCallback(async () => {
    setFallbackLoading(true);
    setFallbackError(null);
    try {
      const res = await apiClient.get<ApiResponse<PublicConfigDto>>('/config/public', {
        skipAuth: true,
      });
      setFallbackConfig(res.data);
    } catch (err) {
      setFallbackError(err instanceof Error ? err.message : 'Không thể tải cấu hình.');
    } finally {
      setFallbackLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ctx) {
      void fetchStandalone();
    }
  }, [ctx, fetchStandalone]);

  if (ctx) {
    return ctx;
  }

  return {
    config: fallbackConfig,
    isLoading: fallbackLoading,
    error: fallbackError,
    refreshConfig: fetchStandalone,
  };
}
