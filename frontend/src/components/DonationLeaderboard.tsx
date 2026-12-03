import { useEffect, useState } from 'react';
import { AlertCircle, Award, Clock, HeartHandshake } from 'lucide-react';
import { fetchDonationLeaderboard } from '../services/apiClient';
import type { DonationLeaderboardDto } from '../types/api';

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(amount);
}

interface DonationLeaderboardProps {
  compact?: boolean;
}

export default function DonationLeaderboard({ compact = false }: DonationLeaderboardProps) {
  const [data, setData] = useState<DonationLeaderboardDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    fetchDonationLeaderboard()
      .then((res) => {
        if (active) {
          setData(res.data ?? { topDonors: [], recentDonations: [] });
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Không thể tải bảng vinh danh.');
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
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
      >
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const topDonors = data?.topDonors ?? [];
  const recentDonations = data?.recentDonations ?? [];

  if (topDonors.length === 0 && recentDonations.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
        Chưa có lượt ủng hộ nào được ghi nhận. Hãy là người đầu tiên tiếp sức cho nhóm dịch!
      </div>
    );
  }

  return (
    <div className={compact ? 'space-y-4' : 'grid gap-6 md:grid-cols-2'}>
      <section className="space-y-2.5">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          <Award className="h-4 w-4 text-amber-500" />
          <span>Top 10 Người Ủng Hộ</span>
        </h3>
        {topDonors.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">Chưa có dữ liệu.</p>
        ) : (
          <ol className="space-y-2">
            {topDonors.slice(0, 10).map((donor, idx) => (
              <li
                key={`${donor.donorName}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-800/60"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      idx === 0
                        ? 'bg-amber-400 text-zinc-950'
                        : idx === 1
                          ? 'bg-slate-300 text-zinc-900'
                          : idx === 2
                            ? 'bg-amber-700/80 text-white'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">
                      {donor.donorName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {donor.donationCount} lượt ủng hộ
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-bold text-emerald-600 dark:text-emerald-400">
                  {formatVnd(donor.totalAmount)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="space-y-2.5">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          <Clock className="h-4 w-4 text-indigo-500" />
          <span>Ủng hộ gần đây</span>
        </h3>
        {recentDonations.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">Chưa có giao dịch gần đây.</p>
        ) : (
          <ul className="space-y-2">
            {recentDonations.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                    <HeartHandshake className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                    <span className="truncate">{item.donorName}</span>
                  </span>
                  <span className="shrink-0 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    {formatVnd(item.amount)}
                  </span>
                </div>
                {item.message && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{item.message}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
