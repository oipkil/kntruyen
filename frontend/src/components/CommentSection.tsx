import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CornerDownRight, Heart, MessageSquare, Reply, Send, Shield, Trash2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ApiError, apiClient, createComment, toggleCommentLike } from '../services/apiClient';
import type {
  CommentDto,
  CommentPaginationMeta,
  PaginatedResponse,
} from '../types/api';

interface CommentSectionProps {
  chapterId: string;
}

const COMMENTS_PAGE_SIZE = 20;
const MAX_COMMENT_LENGTH = 500;

function formatCommentDate(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleString('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return isoDate;
  }
}

export default function CommentSection({ chapterId }: CommentSectionProps) {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();

  const [comments, setComments] = useState<CommentDto[]>([]);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [total, setTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [content, setContent] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [likingId, setLikingId] = useState<string | null>(null);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState<string>('');
  const [isSubmittingReply, setIsSubmittingReply] = useState<boolean>(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  const fetchComments = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
        setLoadError(null);
      }

      try {
        const res = await apiClient.get<PaginatedResponse<CommentDto, CommentPaginationMeta>>(
          `/chapters/${chapterId}/comments?page=${targetPage}&limit=${COMMENTS_PAGE_SIZE}`,
        );
        setComments((prev) => (append ? [...prev, ...res.data] : res.data));
        setPage(res.meta.page);
        setHasMore(res.meta.hasMore);
        setTotal(res.meta.total);
      } catch (err) {
        if (!append) {
          setLoadError(err instanceof Error ? err.message : 'Không thể tải bình luận.');
        }
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [chapterId],
  );

  useEffect(() => {
    setComments([]);
    setPage(1);
    setHasMore(false);
    void fetchComments(1, false);
  }, [fetchComments]);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) {
      setSubmitError('Vui lòng nhập nội dung bình luận.');
      return;
    }
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      setSubmitError(`Bình luận tối đa ${MAX_COMMENT_LENGTH} ký tự.`);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await createComment(chapterId, { content: trimmed });
      setComments((prev) => [{ ...res.data, replies: res.data.replies ?? [] }, ...prev]);
      setTotal((prev) => prev + 1);
      setContent('');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'COMMENT_RATE_LIMITED') {
        setSubmitError(err.message);
        setCooldownSeconds(15);
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Không thể gửi bình luận.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReplySubmit = async (
    event: FormEvent<HTMLFormElement>,
    parentId: string,
  ) => {
    event.preventDefault();
    const trimmed = replyContent.trim();
    if (!trimmed) {
      setReplyError('Vui lòng nhập nội dung trả lời.');
      return;
    }
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      setReplyError(`Bình luận tối đa ${MAX_COMMENT_LENGTH} ký tự.`);
      return;
    }

    setIsSubmittingReply(true);
    setReplyError(null);
    try {
      const res = await createComment(chapterId, { content: trimmed, parentId });
      setComments((prev) =>
        prev.map((item) =>
          item.id === parentId
            ? { ...item, replies: [...(item.replies ?? []), res.data] }
            : item,
        ),
      );
      setTotal((prev) => prev + 1);
      setReplyContent('');
      setReplyingToId(null);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'COMMENT_RATE_LIMITED') {
        setReplyError(err.message);
        setCooldownSeconds(15);
      } else {
        setReplyError(err instanceof Error ? err.message : 'Không thể gửi trả lời.');
      }
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleToggleLike = async (commentId: string) => {
    if (!isAuthenticated) {
      setSubmitError('Vui lòng đăng nhập để thích bình luận.');
      return;
    }
    setLikingId(commentId);
    try {
      const res = await toggleCommentLike(commentId);
      const { liked, likeCount } = res.data;
      setComments((prev) =>
        prev.map((item) => {
          if (item.id === commentId) {
            return { ...item, isLiked: liked, likeCount };
          }
          if (item.replies?.some((reply) => reply.id === commentId)) {
            return {
              ...item,
              replies: item.replies.map((reply) =>
                reply.id === commentId ? { ...reply, isLiked: liked, likeCount } : reply,
              ),
            };
          }
          return item;
        }),
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Không thể thích bình luận.');
    } finally {
      setLikingId(null);
    }
  };

  const handleDelete = async (commentId: string) => {
    setDeletingId(commentId);
    try {
      await apiClient.delete(`/comments/${commentId}`);
      setComments((prev) =>
        prev
          .filter((item) => item.id !== commentId)
          .map((item) => ({
            ...item,
            replies: item.replies?.filter((reply) => reply.id !== commentId),
          })),
      );
      setTotal((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Không thể xoá bình luận.');
    } finally {
      setDeletingId(null);
    }
  };

  const loginRedirect = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;

  return (
    <section
      aria-label="Bình luận"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <MessageSquare className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <span>Bình luận ({total})</span>
        </h2>
      </div>

      {isAuthenticated ? (
        <form onSubmit={handleSubmit} className="space-y-2">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={3}
            maxLength={MAX_COMMENT_LENGTH + 50}
            placeholder="Chia sẻ cảm nghĩ của bạn về chương này..."
            aria-label="Nội dung bình luận"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`text-xs ${
                content.trim().length > MAX_COMMENT_LENGTH
                  ? 'font-semibold text-rose-600 dark:text-rose-400'
                  : 'text-slate-400'
              }`}
            >
              {content.trim().length}/{MAX_COMMENT_LENGTH} ký tự
            </span>

            <button
              type="submit"
              disabled={isSubmitting || cooldownSeconds > 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>
                {cooldownSeconds > 0
                  ? `Chờ ${cooldownSeconds}s`
                  : isSubmitting
                    ? 'Đang gửi...'
                    : 'Gửi bình luận'}
              </span>
            </button>
          </div>
          {submitError && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {submitError}
            </p>
          )}
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-800/50">
          <span className="text-slate-600 dark:text-slate-300">
            Đăng nhập để tham gia bình luận cùng cộng đồng.
          </span>
          <Link
            to={loginRedirect}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Đăng nhập để bình luận
          </Link>
        </div>
      )}

      {isLoading ? (
        <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">
          Đang tải bình luận...
        </p>
      ) : loadError ? (
        <div className="py-4 text-center text-sm text-rose-600 dark:text-rose-400">
          {loadError}
        </div>
      ) : comments.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">
          Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nhận!
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {comments.map((comment) => {
            const canDelete =
              Boolean(user) && (user?.id === comment.user.id || user?.role === 'ADMIN');
            const isRoot = (comment.parentId ?? null) === null;
            const replies = comment.replies ?? [];
            const likeCount = comment.likeCount ?? 0;
            const isLiked = Boolean(comment.isLiked);

            return (
              <li key={comment.id} className="space-y-2 py-3.5 first:pt-1 last:pb-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {comment.user.displayName}
                    </span>
                    {comment.user.role === 'ADMIN' && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        <Shield className="h-3 w-3" />
                        ADMIN
                      </span>
                    )}
                    {comment.user.role === 'TRANSLATOR' && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        Nhóm dịch
                      </span>
                    )}
                    <span className="text-xs text-slate-400">
                      {formatCommentDate(comment.createdAt)}
                    </span>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(comment.id)}
                      disabled={deletingId === comment.id}
                      aria-label="Xoá bình luận"
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Xoá</span>
                    </button>
                  )}
                </div>

                <p className="whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-300">
                  {comment.content}
                </p>

                <div className="flex items-center gap-3 pt-0.5">
                  <button
                    type="button"
                    onClick={() => void handleToggleLike(comment.id)}
                    disabled={likingId === comment.id}
                    aria-label={`Thích bình luận (${likeCount})`}
                    aria-pressed={isLiked}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition disabled:opacity-50 ${
                      isLiked
                        ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${isLiked ? 'fill-current' : ''}`} />
                    <span>Thích</span>
                    <span>({likeCount})</span>
                  </button>

                  {isRoot && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isAuthenticated) {
                          setSubmitError('Vui lòng đăng nhập để trả lời bình luận.');
                          return;
                        }
                        setReplyError(null);
                        setReplyContent('');
                        setReplyingToId((prev) => (prev === comment.id ? null : comment.id));
                      }}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Reply className="h-3.5 w-3.5" />
                      <span>Trả lời</span>
                    </button>
                  )}
                </div>

                {isRoot && replyingToId === comment.id && isAuthenticated && (
                  <form
                    onSubmit={(e) => void handleReplySubmit(e, comment.id)}
                    className="mt-2 ml-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <textarea
                      value={replyContent}
                      onChange={(e) => setReplyContent(e.target.value)}
                      rows={2}
                      maxLength={MAX_COMMENT_LENGTH + 50}
                      placeholder={`Trả lời ${comment.user.displayName}...`}
                      aria-label="Nội dung trả lời"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">
                        {replyContent.trim().length}/{MAX_COMMENT_LENGTH} ký tự
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyingToId(null);
                            setReplyContent('');
                            setReplyError(null);
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Huỷ
                        </button>
                        <button
                          type="submit"
                          disabled={isSubmittingReply || cooldownSeconds > 0}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>
                            {cooldownSeconds > 0
                              ? `Chờ ${cooldownSeconds}s`
                              : isSubmittingReply
                                ? 'Đang gửi...'
                                : 'Gửi trả lời'}
                          </span>
                        </button>
                      </div>
                    </div>
                    {replyError && (
                      <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                        {replyError}
                      </p>
                    )}
                  </form>
                )}

                {replies.length > 0 && (
                  <ul className="mt-2 ml-4 space-y-2 border-l-2 border-slate-200 pl-3 sm:ml-6 sm:pl-4 dark:border-slate-700">
                    {replies.map((reply) => {
                      const canDeleteReply =
                        Boolean(user) && (user?.id === reply.user.id || user?.role === 'ADMIN');
                      const replyLikeCount = reply.likeCount ?? 0;
                      const replyIsLiked = Boolean(reply.isLiked);

                      return (
                        <li
                          key={reply.id}
                          className="space-y-1 rounded-lg bg-slate-50/80 px-3 py-2 dark:bg-slate-800/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <CornerDownRight className="h-3.5 w-3.5 text-slate-400" />
                              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {reply.user.displayName}
                              </span>
                              {reply.user.role === 'ADMIN' && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                  <Shield className="h-3 w-3" />
                                  ADMIN
                                </span>
                              )}
                              {reply.user.role === 'TRANSLATOR' && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  Nhóm dịch
                                </span>
                              )}
                              <span className="text-[11px] text-slate-400">
                                {formatCommentDate(reply.createdAt)}
                              </span>
                            </div>

                            {canDeleteReply && (
                              <button
                                type="button"
                                onClick={() => void handleDelete(reply.id)}
                                disabled={deletingId === reply.id}
                                aria-label="Xoá trả lời"
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Xoá</span>
                              </button>
                            )}
                          </div>

                          <p className="whitespace-pre-wrap break-words text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                            {reply.content}
                          </p>

                          <div className="pt-0.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleLike(reply.id)}
                              disabled={likingId === reply.id}
                              aria-label={`Thích trả lời (${replyLikeCount})`}
                              aria-pressed={replyIsLiked}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium transition disabled:opacity-50 ${
                                replyIsLiked
                                  ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
                                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                              }`}
                            >
                              <Heart className={`h-3 w-3 ${replyIsLiked ? 'fill-current' : ''}`} />
                              <span>Thích</span>
                              <span>({replyLikeCount})</span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && (
        <div className="pt-2 text-center">
          <button
            type="button"
            disabled={isLoadingMore}
            onClick={() => void fetchComments(page + 1, true)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {isLoadingMore ? 'Đang tải...' : 'Xem thêm bình luận'}
          </button>
        </div>
      )}
    </section>
  );
}
