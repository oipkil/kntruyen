import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Search, Shield, Users } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { fetchAdminUsers, updateAdminUserRole } from '../../services/apiClient';
import type { AdminUserDto, PaginationMeta, UserRole } from '../../types/api';

const PAGE_LIMIT = 20;

const ROLE_LABELS: Record<UserRole, string> = {
  USER: 'Độc giả',
  TRANSLATOR: 'Nhóm dịch',
  ADMIN: 'Quản trị viên',
};

const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  USER: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  TRANSLATOR: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  ADMIN: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
};

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<AdminUserDto[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });
  const [queryInput, setQueryInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUsers({
        q: appliedQuery,
        role: roleFilter,
        page,
        limit: PAGE_LIMIT,
      });
      setUsers(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách người dùng.');
    } finally {
      setIsLoading(false);
    }
  }, [appliedQuery, roleFilter, page]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setAppliedQuery(queryInput.trim());
  };

  const handleToggleRole = async (targetUser: AdminUserDto) => {
    if (targetUser.role === 'ADMIN' || targetUser.id === currentUser?.id) {
      return;
    }
    const nextRole: 'USER' | 'TRANSLATOR' =
      targetUser.role === 'USER' ? 'TRANSLATOR' : 'USER';

    setUpdatingId(targetUser.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await updateAdminUserRole(targetUser.id, nextRole);
      setUsers((prev) =>
        prev.map((item) =>
          item.id === targetUser.id ? { ...item, role: res.data.role } : item,
        ),
      );
      setFeedback(
        `Đã cập nhật quyền của ${targetUser.displayName} thành ${ROLE_LABELS[res.data.role]}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật quyền người dùng.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <Users className="h-5 w-5 text-emerald-500" />
            <span>Quản lý người dùng ({meta.total})</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tìm kiếm tài khoản và cấp/thu hồi quyền Nhóm dịch (TRANSLATOR).
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Tìm tên hoặc email..."
              aria-label="Tìm người dùng"
              className="w-52 rounded-lg border border-slate-300 bg-white py-1.5 pr-8 pl-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <Search className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>

          <select
            aria-label="Lọc theo vai trò"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as UserRole | '');
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="">Tất cả vai trò</option>
            <option value="USER">Độc giả (USER)</option>
            <option value="TRANSLATOR">Nhóm dịch (TRANSLATOR)</option>
            <option value="ADMIN">Quản trị (ADMIN)</option>
          </select>

          <button
            type="submit"
            className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            Tìm
          </button>
        </form>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {isLoading ? (
          <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Đang tải danh sách người dùng...
          </p>
        ) : users.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Không tìm thấy người dùng phù hợp.
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">Tên hiển thị</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Vai trò</th>
                <th className="px-4 py-3">Ngày tham gia</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {users.map((u) => {
                const isSelf = u.id === currentUser?.id;
                const isAdmin = u.role === 'ADMIN';
                const canToggle = !isSelf && !isAdmin;

                return (
                  <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {u.displayName}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{u.email}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${ROLE_BADGE_CLASSES[u.role]}`}
                      >
                        {isAdmin && <Shield className="h-3 w-3" />}
                        {ROLE_LABELS[u.role]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {new Date(u.createdAt).toLocaleDateString('vi-VN')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canToggle ? (
                        <button
                          type="button"
                          onClick={() => void handleToggleRole(u)}
                          disabled={updatingId === u.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                          <span>
                            {updatingId === u.id
                              ? 'Đang lưu...'
                              : u.role === 'USER'
                                ? 'Nâng lên Nhóm dịch'
                                : 'Hạ về Độc giả'}
                          </span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {isSelf ? 'Tài khoản hiện tại' : 'Không thể đổi'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Trang trước</span>
          </button>
          <span className="text-slate-600 dark:text-slate-300">
            Trang {page} / {meta.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span>Trang sau</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </section>
  );
}
