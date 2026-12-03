import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ApiError, apiClient } from '../services/apiClient';
import type { ApiResponse, StoryRatingDto } from '../types/api';

interface StarRatingProps {
  storyId: string;
  initialAvg?: number;
  initialCount?: number;
}

export function formatRatingAvg(avg: number): string {
  return Number.isInteger(avg) ? avg.toFixed(1) : avg.toFixed(2).replace(/0$/, '');
}

export default function StarRating({
  storyId,
  initialAvg = 0,
  initialCount = 0,
}: StarRatingProps) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  const [ratingAvg, setRatingAvg] = useState<number>(initialAvg);
  const [ratingCount, setRatingCount] = useState<number>(initialCount);
  const [userScore, setUserScore] = useState<number | null>(null);
  const [hoverScore, setHoverScore] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRatingAvg(initialAvg);
    setRatingCount(initialCount);
  }, [initialAvg, initialCount]);

  useEffect(() => {
    let active = true;
    apiClient
      .get<ApiResponse<StoryRatingDto>>(`/stories/${storyId}/rating`)
      .then((res) => {
        if (!active || !res?.data) return;
        setRatingAvg(res.data.ratingAvg);
        setRatingCount(res.data.ratingCount);
        setUserScore(res.data.userScore);
      })
      .catch(() => {
        // Giữ giá trị initialAvg / initialCount từ StoryDetailDto
      });

    return () => {
      active = false;
    };
  }, [storyId, isAuthenticated]);

  const handleSelectScore = async (score: number) => {
    if (!isAuthenticated) {
      setError('Vui lòng đăng nhập để đánh giá sao cho truyện.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const res = await apiClient.put<ApiResponse<StoryRatingDto>>(
        `/stories/${storyId}/rating`,
        { score },
      );
      setRatingAvg(res.data.ratingAvg);
      setRatingCount(res.data.ratingCount);
      setUserScore(res.data.userScore);
      setFeedback(`Bạn đã đánh giá ${res.data.userScore}/5 sao.`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Không thể gửi đánh giá lúc này.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeStars = hoverScore ?? userScore ?? Math.round(ratingAvg);
  const loginRedirect = encodeURIComponent(location.pathname + location.search);

  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex flex-wrap items-center gap-3">
        <div
          className="flex items-center gap-1"
          onMouseLeave={() => setHoverScore(null)}
          role="group"
          aria-label="Đánh giá sao truyện"
        >
          {[1, 2, 3, 4, 5].map((star) => {
            const filled = star <= activeStars;
            return (
              <button
                key={star}
                type="button"
                disabled={isSubmitting}
                onMouseEnter={() => setHoverScore(star)}
                onClick={() => void handleSelectScore(star)}
                aria-label={`Đánh giá ${star} sao`}
                aria-pressed={userScore === star}
                className="rounded p-0.5 transition hover:scale-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Star
                  className={`h-5 w-5 transition-colors ${
                    filled
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-zinc-300 dark:text-zinc-600'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 text-sm">
          {ratingCount > 0 ? (
            <span className="font-bold text-zinc-900 dark:text-zinc-100">
              ★ {formatRatingAvg(ratingAvg)}{' '}
              <span className="font-normal text-zinc-500 dark:text-zinc-400">
                ({ratingCount} đánh giá)
              </span>
            </span>
          ) : (
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Chưa có đánh giá
            </span>
          )}
        </div>

        {!isAuthenticated && (
          <Link
            to={`/login?redirect=${loginRedirect}`}
            className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
          >
            Đăng nhập để chấm sao
          </Link>
        )}
      </div>

      {userScore !== null && !feedback && (
        <p className="text-xs text-emerald-600 dark:text-emerald-400">
          Đánh giá của bạn: {userScore}/5 sao (bấm sao khác để cập nhật)
        </p>
      )}

      {feedback && (
        <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
          {feedback}
        </p>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
