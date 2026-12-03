import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  apiClient,
  getStoredAuthToken,
  loginWithGoogle as loginWithGoogleApi,
  setStoredAuthToken,
  UNAUTHORIZED_EVENT,
} from '../services/apiClient';
import type { ApiResponse, AuthResponseDto, AuthUserDto } from '../types/api';

interface AuthContextValue {
  user: AuthUserDto | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AuthUserDto>;
  loginWithGoogle: (idToken: string) => Promise<AuthUserDto>;
  register: (email: string, password: string, displayName?: string) => Promise<AuthUserDto>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredAuthToken()));

  const refreshUser = useCallback(async () => {
    const token = getStoredAuthToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiClient.get<ApiResponse<AuthUserDto>>('/auth/me');
      setUser(res.data);
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const handleUnauthorized = () => {
      setStoredAuthToken(null);
      setUser(null);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<AuthUserDto> => {
    const res = await apiClient.post<ApiResponse<AuthResponseDto>>(
      '/auth/login',
      { email, password },
      { skipAuth: true },
    );
    setStoredAuthToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const loginWithGoogle = useCallback(async (idToken: string): Promise<AuthUserDto> => {
    const res = await loginWithGoogleApi(idToken);
    setStoredAuthToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const register = useCallback(
    async (email: string, password: string, displayName?: string): Promise<AuthUserDto> => {
      const res = await apiClient.post<ApiResponse<AuthResponseDto>>(
        '/auth/register',
        { email, password, displayName },
        { skipAuth: true },
      );
      setStoredAuthToken(res.data.token);
      setUser(res.data.user);
      return res.data.user;
    },
    [],
  );

  const logout = useCallback(() => {
    setStoredAuthToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: user !== null,
      login,
      loginWithGoogle,
      register,
      logout,
      refreshUser,
    }),
    [user, isLoading, login, loginWithGoogle, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
