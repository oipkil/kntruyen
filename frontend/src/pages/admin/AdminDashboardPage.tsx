import { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Eye,
  Flag,
  Layers,
  MessageSquare,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatViews } from '../../components/StoryCard';
import { apiClient } from '../../services/apiClient';
import type { AdminDashboardDto, ApiResponse } from '../../types/api';

function formatShortDay(dayStr: string): string {
  const parts = dayStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return dayStr;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    apiClient
      .get<ApiResponse<AdminDashboardDto>>('/admin/dashboard')
      .then((res) => {
        if (active) {
          setData(res.data);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu thống kê.');
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800"
            />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
      >
        {error ?? 'Không có dữ liệu thống kê.'}
      </div>
    );
  }

  const maxDailyViews = Math.max(1, ...data.dailyViews.map((d) => d.views));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
            Tổng quan hệ thống
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Tổng lượt xem toàn trang: {formatViews(data.counts.totalViews)} lượt
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Tổng số truyện
            </span>
            <BookOpen className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-900 dark:text-white">
            {data.counts.stories.toLocaleString('vi-VN')}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Tổng số chương
            </span>
            <Layers className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-900 dark:text-white">
            {data.counts.chapters.toLocaleString('vi-VN')}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Tổng bình luận
            </span>
            <MessageSquare className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-900 dark:text-white">
            {data.counts.comments.toLocaleString('vi-VN')}
          </p>
        </div>

        <Link
          to="/admin/reports?status=PENDING"
          className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs transition hover:border-amber-400 dark:border-amber-900/50 dark:bg-amber-950/30 dark:hover:border-amber-700"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              Báo lỗi đang chờ
            </span>
            <Flag className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-900 dark:text-amber-200">
            {data.counts.pendingReports.toLocaleString('vi-VN')}
          </p>
        </Link>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-emerald-500" />
          <h3 className="text-base font-bold text-zinc-900 dark:text-white">
            Lượt xem 14 ngày gần nhất
          </h3>
        </div>

        {data.dailyViews.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Chưa có dữ liệu lượt xem theo ngày.
          </p>
        ) : (
          <div
            data-testid="daily-views-chart"
            className="flex h-52 items-end gap-1.5 overflow-x-auto pt-6 pb-2 sm:gap-2"
          >
            {data.dailyViews.map((item) => {
              const heightPercent = Math.max(4, Math.round((item.views / maxDailyViews) * 100));
              return (
                <div
                  key={item.day}
                  className="flex min-w-8 flex-1 flex-col items-center gap-1.5"
                  title={`${item.day}: ${item.views.toLocaleString('vi-VN')} lượt xem`}
                >
                  <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                    {formatViews(item.views)}
                  </span>
                  <div className="flex h-32 w-full items-end justify-center rounded-t-md bg-zinc-100 dark:bg-zinc-800/70">
                    <div
                      style={{ height: `${heightPercent}%` }}
                      className="w-full rounded-t-md bg-emerald-500 transition-all hover:bg-emerald-400"
                    />
                  </div>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                    {formatShortDay(item.day)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-emerald-500" />
          <h3 className="text-base font-bold text-zinc-900 dark:text-white">
            Top 5 truyện xem nhiều nhất
          </h3>
        </div>

        {data.topStories.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Chưa có truyện nào.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs text-zinc-500 uppercase dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Tên truyện</th>
                  <th className="py-2 pr-3">Trạng thái</th>
                  <th className="py-2 text-right">Lượt xem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {data.topStories.map((story, idx) => (
                  <tr key={story.id}>
                    <td className="py-2.5 pr-3 font-bold text-emerald-600 dark:text-emerald-400">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-zinc-900 dark:text-zinc-100">
                      <Link
                        to={`/admin/stories/${story.id}/chapters`}
                        className="hover:text-emerald-600 hover:underline dark:hover:text-emerald-400"
                      >
                        {story.title}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-zinc-500 dark:text-zinc-400">
                      {story.status === 'COMPLETED'
                        ? 'Hoàn thành'
                        : story.status === 'HIDDEN'
                          ? 'Đang ẩn'
                          : 'Đang ra'}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-zinc-700 dark:text-zinc-300">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5 text-emerald-500" />
                        {story.totalViews.toLocaleString('vi-VN')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
