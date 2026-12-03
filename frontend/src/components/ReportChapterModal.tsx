import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Flag, LogIn, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ApiError, apiClient } from '../services/apiClient';
import type { ApiResponse, ChapterReportDto, ReportReason } from '../types/api';

interface ReportChapterModalProps {
  isOpen: boolean;
  onClose: () => void;
  chapterId: string;
  storyTitle: string;
  chapterNumber: number;
}

const REASON_OPTIONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'BROKEN_IMAGE', label: 'Ảnh hỏng / không tải được' },
  { value: 'WRONG_ORDER', label: 'Sai thứ tự ảnh' },
  { value: 'MISSING_PAGES', label: 'Thiếu trang' },
  { value: 'OTHER', label: 'Lỗi khác' },
];

export default function ReportChapterModal({
  isOpen,
  onClose,
  chapterId,
  storyTitle,
  chapterNumber,
}: ReportChapterModalProps) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  const [reason, setReason] = useState<ReportReason>('BROKEN_IMAGE');
  const [description, setDescription] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setReason('BROKEN_IMAGE');
    setDescription('');
    setError(null);
    setSubmitted(false);
  }, [isOpen, chapterId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const loginRedirect = encodeURIComponent(location.pathname + location.search);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isAuthenticated) {
      return;
    }

    const trimmed = description.trim();
    if (trimmed.length > 500) {
      setError('Ghi chú không được vượt quá 500 ký tự.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await apiClient.post<ApiResponse<ChapterReportDto>>(`/chapters/${chapterId}/reports`, {
        reason,
        ...(trimmed ? { description: trimmed } : {}),
      });
      setSubmitted(true);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'REPORT_RATE_LIMITED' || err.status === 429) {
          setError('Bạn vừa gửi báo lỗi. Vui lòng đợi 60 giây trước khi gửi lại.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Không thể gửi báo lỗi lúc này. Vui lòng thử lại.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-chapter-title"
        className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Flag className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="report-chapter-title"
                className="text-base font-bold text-zinc-900 dark:text-white"
              >
                Báo lỗi chương {chapterNumber}
              </h2>
              <p className="line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
                {storyTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại báo lỗi"
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!isAuthenticated ? (
          <div className="mt-5 space-y-4 text-center">
            <AlertTriangle className="mx-auto h-9 w-9 text-amber-500" />
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Vui lòng đăng nhập để gửi báo lỗi chương cho đội ngũ quản trị.
            </p>
            <div className="flex justify-center gap-2">
              <Link
                to={`/login?redirect=${loginRedirect}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-2 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400"
              >
                <LogIn className="h-4 w-4" />
                <span>Đăng nhập ngay</span>
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-zinc-200 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Đóng
              </button>
            </div>
          </div>
        ) : submitted ? (
          <div className="mt-5 space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-zinc-900 dark:text-white">
                Đã gửi báo lỗi chương thành công!
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Cảm ơn bạn đã thông báo. Quản trị viên sẽ kiểm tra và khắc phục sớm nhất.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-emerald-500 px-5 py-2 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400"
            >
              Đóng
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold tracking-wide text-zinc-600 uppercase dark:text-zinc-400">
                Lý do báo lỗi
              </legend>
              <div className="space-y-2">
                {REASON_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm transition ${
                      reason === opt.value
                        ? 'border-emerald-500 bg-emerald-50/70 font-semibold text-emerald-900 dark:border-emerald-500/70 dark:bg-emerald-950/30 dark:text-emerald-200'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      value={opt.value}
                      checked={reason === opt.value}
                      onChange={() => setReason(opt.value)}
                      className="accent-emerald-500"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="report-description"
                  className="text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Ghi chú thêm (tuỳ chọn)
                </label>
                <span className="text-[11px] text-zinc-400">{description.length}/500</span>
              </div>
              <textarea
                id="report-description"
                rows={3}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ví dụ: Trang 5 và 6 bị lỗi không hiển thị ảnh..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:bg-zinc-900"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600 dark:bg-rose-950/40 dark:text-rose-400"
              >
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 shadow-sm transition hover:bg-emerald-400 disabled:opacity-50"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{isSubmitting ? 'Đang gửi...' : 'Gửi báo lỗi'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
