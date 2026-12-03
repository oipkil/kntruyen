import { useCallback, useEffect, useState } from 'react';
import { Check, ExternalLink, Flag, RotateCcw, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import type {
  AdminChapterReportDto,
  ApiResponse,
  PaginatedResponse,
  PaginationMeta,
  ReportReason,
  ReportStatus,
} from '../../types/api';

const REASON_LABELS: Record<ReportReason, string> = {
  BROKEN_IMAGE: 'Ảnh hỏng / không tải được',
  WRONG_ORDER: 'Sai thứ tự ảnh',
  MISSING_PAGES: 'Thiếu trang',
  OTHER: 'Lỗi khác',
};

const STATUS_LABELS: Record<ReportStatus, string> = {
  PENDING: 'Chờ xử lý',
  RESOLVED: 'Đã xử lý',
  DISMISSED: 'Bỏ qua',
};

const STATUS_FILTERS: Array<{ value: '' | ReportStatus; label: string }> = [
  { value: '', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ xử lý' },
  { value: 'RESOLVED', label: 'Đã xử lý' },
  { value: 'DISMISSED', label: 'Bỏ qua' },
];

export default function AdminReportsPage() {
  const [reports, setReports] = useState<AdminChapterReportDto[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [statusFilter, setStatusFilter] = useState<'' | ReportStatus>('PENDING');
  const [page, setPage] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (statusFilter) {
        params.set('status', statusFilter);
      }
      const res = await apiClient.get<PaginatedResponse<AdminChapterReportDto>>(
        `/admin/reports?${params.toString()}`,
      );
      setReports(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách báo lỗi.');
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleUpdateStatus = async (reportId: string, nextStatus: ReportStatus) => {
    setUpdatingId(reportId);
    setError(null);
    try {
      const res = await apiClient.patch<ApiResponse<AdminChapterReportDto>>(
        `/admin/reports/${reportId}`,
        { status: nextStatus },
      );
      setReports((prev) =>
        prev.map((item) => (item.id === reportId ? { ...item, ...res.data } : item)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái báo lỗi.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-zinc-900 dark:text-white">
            <Flag className="h-5 w-5 text-emerald-500" />
            <span>Báo lỗi chương ({meta.total})</span>
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Tiếp nhận và xử lý phản hồi lỗi ảnh, thiếu trang từ độc giả.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc trạng thái báo lỗi">
          {STATUS_FILTERS.map((opt) => (
            <button
              key={opt.value || 'ALL'}
              type="button"
              onClick={() => {
                setStatusFilter(opt.value);
                setPage(1);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === opt.value
                  ? 'bg-emerald-500 text-zinc-950 shadow-xs'
                  : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800"
            />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          Không có báo lỗi nào ở trạng thái này.
        </div>
      ) : (
        <ul className="space-y-3">
          {reports.map((report) => {
            const isBusy = updatingId === report.id;
            const storyTitle = report.chapter?.story?.title ?? 'Truyện không xác định';
            const chapterNum = report.chapter?.chapterNumber;
            const storyId = report.chapter?.storyId ?? report.chapter?.story?.id;

            return (
              <li
                key={report.id}
                className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          report.status === 'PENDING'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : report.status === 'RESOLVED'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {STATUS_LABELS[report.status]}
                      </span>
                      <span className="rounded-full bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {REASON_LABELS[report.reason]}
                      </span>
                      <span className="text-xs text-zinc-400">
                        {new Date(report.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </div>

                    <p className="text-sm font-bold text-zinc-900 dark:text-white">
                      {storyTitle}
                      {chapterNum !== undefined ? ` — Chương ${chapterNum}` : ''}
                    </p>

                    {report.description && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-300">
                        Ghi chú: {report.description}
                      </p>
                    )}

                    {report.user && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Người báo: {report.user.displayName} ({report.user.email})
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {storyId && (
                      <Link
                        to={`/admin/stories/${storyId}/chapters`}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Quản lý chương</span>
                      </Link>
                    )}

                    {report.status !== 'RESOLVED' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUpdateStatus(report.id, 'RESOLVED')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Đã xử lý</span>
                      </button>
                    )}

                    {report.status !== 'DISMISSED' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUpdateStatus(report.id, 'DISMISSED')}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Bỏ qua</span>
                      </button>
                    )}

                    {report.status !== 'PENDING' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUpdateStatus(report.id, 'PENDING')}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Mở lại</span>
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {meta.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200"
          >
            Trang trước
          </button>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Trang {meta.page} / {meta.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
            className="rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200"
          >
            Trang sau
          </button>
        </div>
      )}
    </div>
  );
}
