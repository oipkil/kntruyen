import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Lock } from 'lucide-react';
import { ApiError, resetPassword } from '../services/apiClient';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') ?? '').trim();

  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!token) {
      setError('Liên kết đặt lại mật khẩu thiếu token hợp lệ.');
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 72) {
      setError('Mật khẩu mới phải có độ dài từ 6 đến 72 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await resetPassword(token, newPassword);
      setSuccessMessage(
        res.data?.message || 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập ngay bây giờ.',
      );
      setNewPassword('');
      setConfirmPassword('');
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
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Đặt lại mật khẩu</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tạo mật khẩu mới cho tài khoản KNTruyen của bạn.
          </p>
        </div>

        {!token ? (
          <div className="space-y-4">
            <p
              role="alert"
              className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
            >
              Liên kết đặt lại mật khẩu không hợp lệ hoặc thiếu mã xác thực.
            </p>
            <Link
              to="/forgot-password"
              className="flex w-full items-center justify-center rounded-full bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              Yêu cầu liên kết mới
            </Link>
          </div>
        ) : successMessage ? (
          <div className="space-y-4 text-center">
            <div
              role="status"
              className="flex flex-col items-center gap-2 rounded-xl bg-emerald-50 p-4 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              <p>{successMessage}</p>
            </div>
            <Link
              to="/login"
              className="flex w-full items-center justify-center rounded-full bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-sm transition hover:bg-emerald-400"
            >
              Đăng nhập ngay
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label
                htmlFor="reset-new-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Mật khẩu mới
              </label>
              <input
                id="reset-new-password"
                type="password"
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Từ 6 ký tự trở lên"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-purple-500/20 dark:bg-[#221F33] dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="reset-confirm-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Xác nhận mật khẩu mới
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-purple-500/20 dark:bg-[#221F33] dark:text-slate-100"
              />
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
              <Lock className="h-4 w-4" />
              <span>{isSubmitting ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}</span>
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
          <Link
            to="/login"
            className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            ← Quay lại Đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
}
