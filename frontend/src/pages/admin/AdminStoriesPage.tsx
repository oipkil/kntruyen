import { BookPlus, Layers, Pencil, Search, Trash2, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import type {
  AdminStoryDetailDto,
  ApiResponse,
  GenreDto,
  PaginatedResponse,
  PaginationMeta,
  StoryDetailDto,
  StoryStatus,
  StorySummaryDto,
} from '../../types/api';

interface StoryFormState {
  title: string;
  altTitle: string;
  author: string;
  description: string;
  status: StoryStatus;
  isFeatured: boolean;
  coverUrl: string;
  genreIds: string[];
}

const EMPTY_FORM: StoryFormState = {
  title: '',
  altTitle: '',
  author: '',
  description: '',
  status: 'ONGOING',
  isFeatured: false,
  coverUrl: '',
  genreIds: [],
};

const STATUS_LABELS: Record<StoryStatus, string> = {
  ONGOING: 'Đang tiến hành',
  COMPLETED: 'Hoàn thành',
  HIDDEN: 'Đang ẩn (HIDDEN)',
};

export default function AdminStoriesPage() {
  const [stories, setStories] = useState<StorySummaryDto[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [genres, setGenres] = useState<GenreDto[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingStoryId, setEditingStoryId] = useState<string | null>(null);
  const [form, setForm] = useState<StoryFormState>(EMPTY_FORM);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadGenres = useCallback(async () => {
    try {
      const res = await apiClient.get<ApiResponse<GenreDto[]>>('/genres');
      setGenres(res.data);
    } catch {
      // Keep empty genres if failed
    }
  }, []);

  const loadStories = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '20');
      if (query.trim()) {
        params.set('q', query.trim());
      }
      if (statusFilter) {
        params.set('status', statusFilter);
      }
      const res = await apiClient.get<PaginatedResponse<StorySummaryDto>>(
        `/admin/stories?${params.toString()}`,
      );
      setStories(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách truyện.');
    } finally {
      setIsLoading(false);
    }
  }, [page, query, statusFilter]);

  useEffect(() => {
    void loadGenres();
  }, [loadGenres]);

  useEffect(() => {
    void loadStories();
  }, [loadStories]);

  const handleOpenCreate = () => {
    setEditingStoryId(null);
    setForm(EMPTY_FORM);
    setCoverFile(null);
    setIsFormOpen(true);
    setError(null);
    setSuccessMsg(null);
  };

  const handleOpenEdit = async (storyId: string) => {
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiClient.get<ApiResponse<AdminStoryDetailDto>>(
        `/admin/stories/${storyId}`,
      );
      const detail = res.data;
      setEditingStoryId(detail.id);
      setForm({
        title: detail.title,
        altTitle: detail.altTitle ?? '',
        author: detail.author ?? '',
        description: detail.description ?? '',
        status: detail.status,
        isFeatured: detail.isFeatured,
        coverUrl: detail.coverUrl ?? '',
        genreIds: detail.genreIds ?? detail.genres.map((g) => g.id),
      });
      setCoverFile(null);
      setIsFormOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải chi tiết truyện.');
    }
  };

  const handleToggleGenre = (genreId: string) => {
    setForm((prev) => ({
      ...prev,
      genreIds: prev.genreIds.includes(genreId)
        ? prev.genreIds.filter((id) => id !== genreId)
        : [...prev.genreIds, genreId],
    }));
  };

  const handleCoverFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setCoverFile(file);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.title.trim()) {
      setError('Vui lòng nhập tên truyện.');
      return;
    }

    setIsSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const emptyOptional = editingStoryId ? null : undefined;
      const payload = {
        title: form.title.trim(),
        altTitle: form.altTitle.trim() || emptyOptional,
        author: form.author.trim() || emptyOptional,
        description: form.description.trim() || emptyOptional,
        status: form.status,
        isFeatured: form.isFeatured,
        coverUrl: form.coverUrl.trim() || emptyOptional,
        genreIds: form.genreIds,
      };

      let storyId = editingStoryId;
      if (editingStoryId) {
        await apiClient.patch<ApiResponse<StoryDetailDto>>(
          `/admin/stories/${editingStoryId}`,
          payload,
        );
      } else {
        const created = await apiClient.post<ApiResponse<StoryDetailDto>>(
          '/admin/stories',
          payload,
        );
        storyId = created.data.id;
      }

      if (coverFile && storyId) {
        const formData = new FormData();
        formData.append('file', coverFile);
        await apiClient.post<ApiResponse<{ coverUrl: string }>>(
          `/admin/stories/${storyId}/cover`,
          formData,
        );
      }

      setIsFormOpen(false);
      setCoverFile(null);
      setSuccessMsg(editingStoryId ? 'Đã cập nhật truyện.' : 'Đã tạo truyện mới.');
      await loadStories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu thông tin truyện.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (story: StorySummaryDto) => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`Xoá truyện "${story.title}" và toàn bộ chương/ảnh?`)
    ) {
      return;
    }

    setError(null);
    setSuccessMsg(null);
    try {
      await apiClient.delete<ApiResponse<{ deleted: boolean }>>(`/admin/stories/${story.id}`);
      setSuccessMsg(`Đã xoá truyện "${story.title}".`);
      await loadStories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xoá truyện.');
    }
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    void loadStories();
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <form onSubmit={handleSearchSubmit} className="flex flex-1 flex-wrap gap-2">
          <div className="relative min-w-48 flex-1">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên truyện, tác giả..."
              aria-label="Tìm truyện trong quản trị"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pr-9 pl-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-slate-400" />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Lọc trạng thái truyện"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ONGOING">Đang tiến hành</option>
            <option value="COMPLETED">Hoàn thành</option>
            <option value="HIDDEN">Đang ẩn (HIDDEN)</option>
          </select>

          <button
            type="submit"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Lọc
          </button>
        </form>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <BookPlus className="h-4 w-4" />
          <span>Thêm truyện mới</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
          {successMsg}
        </div>
      )}

      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-indigo-200 bg-white p-5 shadow-sm dark:border-indigo-900/60 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {editingStoryId ? 'Chỉnh sửa truyện' : 'Tạo truyện mới'}
            </h2>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              aria-label="Đóng biểu mẫu truyện"
              className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tên truyện *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tên khác (Alt Title)
              </label>
              <input
                type="text"
                value={form.altTitle}
                onChange={(e) => setForm((prev) => ({ ...prev, altTitle: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tác giả
              </label>
              <input
                type="text"
                value={form.author}
                onChange={(e) => setForm((prev) => ({ ...prev, author: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Trạng thái
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, status: e.target.value as StoryStatus }))
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="ONGOING">Đang tiến hành</option>
                <option value="COMPLETED">Hoàn thành</option>
                <option value="HIDDEN">Ẩn (HIDDEN)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                URL ảnh bìa (tuỳ chọn)
              </label>
              <input
                type="text"
                value={form.coverUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, coverUrl: e.target.value }))}
                placeholder="https://... hoặc upload file bên cạnh"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Upload ảnh bìa (.jpg, .png, .webp)
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Upload className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {coverFile ? coverFile.name : 'Chọn file ảnh bìa...'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={handleCoverFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Mô tả nội dung
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">Thể loại</p>
            {genres.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Chưa có thể loại nào.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {genres.map((genre) => {
                  const checked = form.genreIds.includes(genre.id);
                  return (
                    <label
                      key={genre.id}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        checked
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleGenre(genre.id)}
                        className="rounded"
                      />
                      <span>{genre.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={form.isFeatured}
              onChange={(e) => setForm((prev) => ({ ...prev, isFeatured: e.target.checked }))}
            />
            <span>Đánh dấu Truyện nổi bật (Hot)</span>
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Huỷ
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {isSaving ? 'Đang lưu...' : editingStoryId ? 'Lưu thay đổi' : 'Tạo truyện'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {isLoading ? (
          <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Đang tải danh sách truyện...
          </p>
        ) : stories.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Không tìm thấy truyện nào.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Truyện</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3">Thể loại</th>
                  <th className="px-4 py-3">Lượt xem</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {stories.map((story) => (
                  <tr key={story.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {story.coverUrl ? (
                          <img
                            src={story.coverUrl}
                            alt={story.title}
                            className="h-12 w-9 shrink-0 rounded object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-9 shrink-0 items-center justify-center rounded bg-slate-200 text-[10px] text-slate-500 dark:bg-slate-800">
                            No img
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                            {story.title}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {story.author || 'Chưa rõ tác giả'}
                            {story.isFeatured ? ' • Nổi bật' : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          story.status === 'HIDDEN'
                            ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            : story.status === 'COMPLETED'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        }`}
                      >
                        {STATUS_LABELS[story.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {story.genres.map((g) => g.name).join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {story.totalViews.toLocaleString('vi-VN')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <Link
                          to={`/admin/stories/${story.id}/chapters`}
                          className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300"
                        >
                          <Layers className="h-3.5 w-3.5" />
                          Chương
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleOpenEdit(story.id)}
                          aria-label={`Sửa ${story.title}`}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(story)}
                          aria-label={`Xoá ${story.title}`}
                          className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xoá
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
