import { Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import type { AdminCommentDto, ApiResponse, PaginatedResponse, PaginationMeta } from '../../types/api';

export default function AdminCommentsPage() {
  const [comments, setComments] = useState<AdminCommentDto[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadComments = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '20');
      if (query.trim()) {
        params.set('q', query.trim());
      }
      const res = await apiClient.get<PaginatedResponse<AdminCommentDto>>(
        `/admin/comments?${params.toString()}`,
      );
      setComments(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách bình luận.');
    } finally {
      setIsLoading(false);
    }
  }, [page, query]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    void loadComments();
  };

  const handleDelete = async (commentId: string) => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm('Xoá bình luận này?')
    ) {
      return;
    }

    setError(null);
    try {
      await apiClient.delete<ApiResponse<{ deleted: boolean }>>(`/comments/${commentId}`);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xoá bình luận.');
    }
  };

  return (
    <section className="space-y-4">
      <form
        onSubmit={handleSearch}
        className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="relative flex-1">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm nội dung bình luận hoặc người dùng..."
            aria-label="Tìm bình luận"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pr-9 pl-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-slate-400" />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Tìm kiếm
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {isLoading ? (
          <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Đang tải bình luận...
          </p>
        ) : comments.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Không có bình luận nào.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {comments.map((comment) => (
              <li
                key={comment.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {comment.user.displayName}
                    </span>
                    <span>•</span>
                    <Link
                      to={`/stories/${comment.storySlug}/chapters/${comment.chapterNumber}`}
                      className="text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {comment.storySlug} (Chương {comment.chapterNumber})
                    </Link>
                    <span>•</span>
                    <span>{new Date(comment.createdAt).toLocaleString('vi-VN')}</span>
                  </div>
                  <p className="break-words text-sm text-slate-800 dark:text-slate-200">
                    {comment.content}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleDelete(comment.id)}
                  aria-label={`Xoá bình luận của ${comment.user.displayName}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xoá
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {meta.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-slate-700"
          >
            Trang trước
          </button>
          <span className="text-sm text-slate-600 dark:text-slate-400">
            Trang {meta.page} / {meta.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-slate-700"
          >
            Trang sau
          </button>
        </div>
      )}
    </section>
  );
}
