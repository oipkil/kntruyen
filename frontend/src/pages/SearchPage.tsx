import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Filter, RotateCcw, Search } from 'lucide-react';
import StoryCard from '../components/StoryCard';
import { apiClient } from '../services/apiClient';
import type {
  ApiResponse,
  GenreDto,
  PaginatedResponse,
  PaginationMeta,
  StorySummaryDto,
} from '../types/api';

const SEARCH_DEBOUNCE_MS = 300;

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const urlQuery = searchParams.get('q') ?? '';
  const genre = searchParams.get('genre') ?? '';
  const status = searchParams.get('status') ?? '';
  const sort = searchParams.get('sort') ?? 'latest';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const [keywordInput, setKeywordInput] = useState<string>(urlQuery);
  const [genres, setGenres] = useState<GenreDto[]>([]);
  const [stories, setStories] = useState<StorySummaryDto[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setKeywordInput(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    let active = true;
    apiClient
      .get<ApiResponse<GenreDto[]>>('/genres', { skipAuth: true })
      .then((res) => {
        if (active) {
          setGenres(res.data);
        }
      })
      .catch(() => {
        // Ignore genre load failures
      });
    return () => {
      active = false;
    };
  }, []);

  const updateParams = useCallback(
    (updates: Record<string, string>) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(updates)) {
        if (value) {
          next.set(key, value);
        } else {
          next.delete(key);
        }
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  useEffect(() => {
    const trimmed = keywordInput.trim();
    if (trimmed === urlQuery) {
      return;
    }
    const timer = setTimeout(() => {
      updateParams({ q: trimmed, page: '1' });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [keywordInput, urlQuery, updateParams]);

  const fetchStories = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (urlQuery) qs.set('q', urlQuery);
      if (genre) qs.set('genre', genre);
      if (status) qs.set('status', status);
      if (sort) qs.set('sort', sort);
      qs.set('page', String(page));
      qs.set('limit', '20');

      const res = await apiClient.get<PaginatedResponse<StorySummaryDto>>(
        `/stories?${qs.toString()}`,
        { skipAuth: true },
      );
      setStories(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tìm kiếm truyện.');
    } finally {
      setIsLoading(false);
    }
  }, [urlQuery, genre, status, sort, page]);

  useEffect(() => {
    void fetchStories();
  }, [fetchStories]);

  const handleResetFilters = () => {
    setKeywordInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5 dark:border-purple-500/15 dark:bg-[#181624]">
        <div className="flex items-center gap-2">
          <Filter className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <h1 className="font-display text-xl font-bold text-zinc-900 dark:text-white">
            Tìm kiếm & Lọc truyện
          </h1>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="Nhập tên truyện, tác giả (có dấu hoặc không dấu)..."
              aria-label="Từ khoá tìm kiếm"
              className="w-full rounded-xl border border-zinc-300 bg-zinc-50 py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-purple-500/20 dark:bg-[#221F33] dark:text-zinc-100 dark:focus:bg-[#181624]"
            />
          </div>

          <select
            value={genre}
            onChange={(e) => updateParams({ genre: e.target.value, page: '1' })}
            aria-label="Lọc theo thể loại"
            className="rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-purple-500/20 dark:bg-[#221F33] dark:text-zinc-100"
          >
            <option value="">Tất cả thể loại</option>
            {genres.map((item) => (
              <option key={item.id} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={status}
              onChange={(e) => updateParams({ status: e.target.value, page: '1' })}
              aria-label="Lọc theo trạng thái"
              className="rounded-xl border border-zinc-300 bg-zinc-50 px-2.5 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-purple-500/20 dark:bg-[#221F33] dark:text-zinc-100"
            >
              <option value="">Mọi trạng thái</option>
              <option value="ONGOING">Đang ra</option>
              <option value="COMPLETED">Hoàn thành</option>
            </select>

            <select
              value={sort}
              onChange={(e) => updateParams({ sort: e.target.value, page: '1' })}
              aria-label="Sắp xếp"
              className="rounded-xl border border-zinc-300 bg-zinc-50 px-2.5 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-purple-500/20 dark:bg-[#221F33] dark:text-zinc-100"
            >
              <option value="latest">Mới cập nhật</option>
              <option value="views">Xem nhiều</option>
              <option value="newest">Truyện mới</option>
            </select>
          </div>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-center text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
        >
          {error}
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-[3/4] animate-pulse rounded-xl bg-slate-200 dark:bg-[#221F33]"
            />
          ))}
        </div>
      ) : stories.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 py-14 text-center dark:border-purple-500/20">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Không tìm thấy truyện nào khớp với tiêu chí của bạn.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Xoá bộ lọc</span>
          </button>
        </div>
      ) : (
        <>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tìm thấy <span className="font-semibold text-slate-900 dark:text-white">{meta.total}</span> truyện
          </p>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {stories.map((story) => (
              <StoryCard key={story.id} story={story} />
            ))}
          </div>

          {meta.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => updateParams({ page: String(page - 1) })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-purple-500/20 dark:text-slate-200 dark:hover:bg-[#221F33]"
              >
                Trang trước
              </button>
              <span className="text-xs text-slate-600 dark:text-slate-400">
                Trang {meta.page} / {meta.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= meta.totalPages}
                onClick={() => updateParams({ page: String(page + 1) })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-purple-500/20 dark:text-slate-200 dark:hover:bg-[#221F33]"
              >
                Trang sau
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
