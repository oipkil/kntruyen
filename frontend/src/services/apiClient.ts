import type {
  AdminUserDto,
  ApiErrorResponse,
  ApiResponse,
  AuthResponseDto,
  AuthUserDto,
  CommentDto,
  DonationLeaderboardDto,
  PaginatedResponse,
  StorySummaryDto,
  ToggleCommentLikeDto,
} from '../types/api';

export const AUTH_TOKEN_KEY = 'wedtruyen_auth_token';
export const UNAUTHORIZED_EVENT = 'wedtruyen:unauthorized';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments (EX-005)
  }
}

function resolveApiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return normalized.startsWith('/api') ? normalized : `/api${normalized}`;
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuth?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers: customHeaders, skipAuth = false, ...rest } = options;

  const headers = new Headers(customHeaders);
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  if (!isFormData && body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!skipAuth) {
    const token = getStoredAuthToken();
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(resolveApiUrl(path), {
      ...rest,
      headers,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : typeof body === 'string'
              ? body
              : JSON.stringify(body),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể kết nối tới máy chủ.';
    throw new ApiError(0, 'NETWORK_ERROR', message);
  }

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && !skipAuth) {
      setStoredAuthToken(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
      }
    }

    const errBody = payload as Partial<ApiErrorResponse> | null;
    const code = errBody?.error?.code ?? 'HTTP_ERROR';
    const message = errBody?.error?.message ?? `Yêu cầu thất bại (${response.status})`;
    const details = errBody?.error?.details;
    throw new ApiError(response.status, code, message, details);
  }

  return payload as T;
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),

  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),

  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),

  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),

  delete: <T>(path: string, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'DELETE' }),
};

export interface FetchAdminUsersParams {
  q?: string;
  role?: 'USER' | 'TRANSLATOR' | 'ADMIN' | '';
  page?: number;
  limit?: number;
}

export function createComment(
  chapterId: string,
  payload: { content: string; parentId?: string },
): Promise<ApiResponse<CommentDto>> {
  return apiClient.post<ApiResponse<CommentDto>>(`/chapters/${chapterId}/comments`, payload);
}

export function toggleCommentLike(
  commentId: string,
): Promise<ApiResponse<ToggleCommentLikeDto>> {
  return apiClient.post<ApiResponse<ToggleCommentLikeDto>>(`/comments/${commentId}/like`);
}

export function fetchRelatedStories(slug: string): Promise<ApiResponse<StorySummaryDto[]>> {
  return apiClient.get<ApiResponse<StorySummaryDto[]>>(`/stories/${slug}/related`, {
    skipAuth: true,
  });
}

export function fetchAdminUsers(
  params: FetchAdminUsersParams = {},
): Promise<PaginatedResponse<AdminUserDto>> {
  const search = new URLSearchParams();
  if (params.q && params.q.trim()) {
    search.set('q', params.q.trim());
  }
  if (params.role) {
    search.set('role', params.role);
  }
  if (params.page) {
    search.set('page', String(params.page));
  }
  if (params.limit) {
    search.set('limit', String(params.limit));
  }
  const qs = search.toString();
  return apiClient.get<PaginatedResponse<AdminUserDto>>(`/admin/users${qs ? `?${qs}` : ''}`);
}

export function updateAdminUserRole(
  userId: string,
  role: 'USER' | 'TRANSLATOR',
): Promise<ApiResponse<AuthUserDto>> {
  return apiClient.patch<ApiResponse<AuthUserDto>>(`/admin/users/${userId}/role`, { role });
}

export function loginWithGoogle(idToken: string): Promise<ApiResponse<AuthResponseDto>> {
  return apiClient.post<ApiResponse<AuthResponseDto>>(
    '/auth/google',
    { idToken },
    { skipAuth: true },
  );
}

export function forgotPassword(email: string): Promise<ApiResponse<{ message: string }>> {
  return apiClient.post<ApiResponse<{ message: string }>>(
    '/auth/forgot-password',
    { email },
    { skipAuth: true },
  );
}

export function resetPassword(
  token: string,
  newPassword: string,
): Promise<ApiResponse<{ message: string }>> {
  return apiClient.post<ApiResponse<{ message: string }>>(
    '/auth/reset-password',
    { token, newPassword },
    { skipAuth: true },
  );
}

export function fetchDonationLeaderboard(): Promise<ApiResponse<DonationLeaderboardDto>> {
  return apiClient.get<ApiResponse<DonationLeaderboardDto>>('/donations/leaderboard', {
    skipAuth: true,
  });
}
