import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../../services/apiClient';
import type { ApiResponse, GenreDto } from '../../types/api';

export default function AdminGenresPage() {
  const [genres, setGenres] = useState<GenreDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const loadGenres = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<ApiResponse<GenreDto[]>>('/genres');
      setGenres(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách thể loại.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGenres();
  }, [loadGenres]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setError('Vui lòng nhập tên thể loại.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await apiClient.post<ApiResponse<GenreDto>>('/admin/genres', { name: trimmed });
      setGenres((prev) => [...prev, res.data]);
      setNewName('');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Không thể tạo thể loại.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = (genre: GenreDto) => {
    setEditingId(genre.id);
    setEditingName(genre.name);
    setError(null);
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setError('Tên thể loại không được để trống.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await apiClient.patch<ApiResponse<GenreDto>>(`/admin/genres/${id}`, {
        name: trimmed,
      });
      setGenres((prev) => prev.map((g) => (g.id === id ? res.data : g)));
      setEditingId(null);
      setEditingName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật thể loại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (genre: GenreDto) => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`Xoá thể loại "${genre.name}"?`)
    ) {
      return;
    }

    setError(null);
    try {
      await apiClient.delete<ApiResponse<{ deleted: boolean }>>(`/admin/genres/${genre.id}`);
      setGenres((prev) => prev.filter((g) => g.id !== genre.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xoá thể loại.');
    }
  };

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
          Thêm thể loại mới
        </h2>
        <form onSubmit={handleCreate} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Ví dụ: Hành động, Huyền huyễn..."
            aria-label="Tên thể loại mới"
            className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>Thêm thể loại</span>
          </button>
        </form>
      </div>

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
            Đang tải danh sách thể loại...
          </p>
        ) : genres.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Chưa có thể loại nào.
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">Tên thể loại</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {genres.map((genre) => (
                <tr key={genre.id}>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                    {editingId === genre.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          aria-label={`Sửa tên thể loại ${genre.name}`}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(genre.id)}
                          disabled={isSubmitting}
                          className="rounded bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                        >
                          Lưu
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Huỷ sửa"
                          className="rounded border border-slate-300 p-1 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      genre.name
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{genre.slug}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(genre)}
                        aria-label={`Sửa ${genre.name}`}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(genre)}
                        aria-label={`Xoá ${genre.name}`}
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
        )}
      </div>
    </section>
  );
}
