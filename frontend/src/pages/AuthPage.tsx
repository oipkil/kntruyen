import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ApiError } from '../services/apiClient';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleAccountsId {
  initialize: (options: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      width?: number | string;
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      locale?: string;
    },
  ) => void;
}

declare global {
  interface ImportMetaEnv {
    readonly VITE_GOOGLE_CLIENT_ID?: string;
  }
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

const GOOGLE_GSI_SCRIPT_ID = 'google-gsi-client-script';
const GOOGLE_GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

interface AuthPageProps {
  initialMode?: 'login' | 'register';
}

export default function AuthPage({ initialMode = 'login' }: AuthPageProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, loginWithGoogle, register } = useAuth();
  const googleButtonRef = useRef<HTMLDivElement | null>(null);

  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const redirectTo = searchParams.get('redirect') || '/';
  const safeRedirect = redirectTo.startsWith('/') ? redirectTo : '/';

  const handleGoogleCredential = useCallback(
    async (response: GoogleCredentialResponse) => {
      if (!response.credential) {
        setError('Không nhận được mã xác thực từ Google.');
        return;
      }
      setError(null);
      setIsSubmitting(true);
      try {
        await loginWithGoogle(response.credential);
        navigate(safeRedirect, { replace: true });
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('Đăng nhập bằng Google thất bại. Vui lòng thử lại.');
        }
      } finally {
        setIsSubmitting(false);
      }
    },
    [loginWithGoogle, navigate, safeRedirect],
  );

  useEffect(() => {
    if (!googleClientId || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    let cancelled = false;
    const renderGoogleButton = () => {
      if (cancelled || !googleButtonRef.current) {
        return;
      }
      const gsi = window.google?.accounts?.id;
      if (!gsi) {
        return;
      }
      googleButtonRef.current.innerHTML = '';
      gsi.initialize({
        client_id: googleClientId,
        callback: (res) => {
          void handleGoogleCredential(res);
        },
      });
      gsi.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        width: 320,
        text: 'signin_with',
        locale: 'vi',
      });
    };

    if (window.google?.accounts?.id) {
      renderGoogleButton();
      return () => {
        cancelled = true;
      };
    }

    let script = document.getElementById(GOOGLE_GSI_SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = GOOGLE_GSI_SCRIPT_ID;
      script.src = GOOGLE_GSI_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    script.addEventListener('load', renderGoogleButton);
    return () => {
      cancelled = true;
      script?.removeEventListener('load', renderGoogleButton);
    };
  }, [googleClientId, handleGoogleCredential]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Vui lòng nhập email.');
      return;
    }
    if (password.length < 6 || password.length > 72) {
      setError('Mật khẩu phải có độ dài từ 6 đến 72 ký tự.');
      return;
    }

    if (mode === 'register' && displayName.trim().length > 0) {
      const len = displayName.trim().length;
      if (len < 2 || len > 50) {
        setError('Tên hiển thị phải từ 2 đến 50 ký tự.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (mode === 'login') {
        await login(trimmedEmail, password);
      } else {
        await register(
          trimmedEmail,
          password,
          displayName.trim() ? displayName.trim() : undefined,
        );
      }
      navigate(safeRedirect, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Đã có lỗi xảy ra. Vui lòng thử lại.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-purple-500/15 dark:bg-[#181624]">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <BookOpen className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {mode === 'login' ? 'Đăng nhập KNTruyen' : 'Tạo tài khoản mới'}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Đồng bộ lịch sử đọc xuyên thiết bị và tham gia bình luận.
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-[#221F33]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#181624] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#181624] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Đăng ký
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label
              htmlFor="auth-email"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@example.com"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-purple-500/20 dark:bg-[#221F33] dark:text-slate-100"
            />
          </div>

          {mode === 'register' && (
            <div className="space-y-1">
              <label
                htmlFor="auth-display-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Tên hiển thị (tuỳ chọn)
              </label>
              <input
                id="auth-display-name"
                type="text"
                autoComplete="nickname"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Độc giả Webtoon"
                className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-purple-500/20 dark:bg-[#221F33] dark:text-zinc-100 dark:focus:bg-[#181624]"
              />
            </div>
          )}

          <div className="space-y-1">
            <label
              htmlFor="auth-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Mật khẩu
            </label>
            <input
              id="auth-password"
              type="password"
              required
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Từ 6 ký tự trở lên"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-purple-500/20 dark:bg-[#221F33] dark:text-slate-100"
            />
            {mode === 'login' && (
              <div className="flex justify-end pt-0.5">
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Quên mật khẩu?
                </Link>
              </div>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-sm transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {mode === 'login' ? (
              <>
                <LogIn className="h-4 w-4" />
                <span>{isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                <span>{isSubmitting ? 'Đang đăng ký...' : 'Đăng ký tài khoản'}</span>
              </>
            )}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200 dark:bg-purple-500/15" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Hoặc
          </span>
          <div className="h-px flex-1 bg-slate-200 dark:bg-purple-500/15" />
        </div>

        <div className="space-y-2">
          {googleClientId ? (
            <div
              ref={googleButtonRef}
              data-testid="google-signin-container"
              className="flex min-h-10 justify-center"
            />
          ) : (
            <div className="space-y-1.5 text-center">
              <button
                type="button"
                disabled
                title="Quản trị viên chưa bật Google OAuth (VITE_GOOGLE_CLIENT_ID)"
                className="flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-full border border-slate-300 bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-400 dark:border-purple-500/15 dark:bg-[#221F33]/60 dark:text-slate-500"
              >
                <span>Đăng nhập bằng Google</span>
              </button>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Quản trị viên chưa bật Google OAuth (VITE_GOOGLE_CLIENT_ID).
              </p>
            </div>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
          <Link to="/" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
            ← Quay về Trang chủ
          </Link>
        </p>
      </div>
    </div>
  );
}
