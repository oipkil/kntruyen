import { BookOpen, DollarSign, Flag, LayoutDashboard, MessageSquare, ShieldAlert, Tags } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

const NAV_ITEMS = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/stories', label: 'Truyện', icon: BookOpen },
  { to: '/admin/genres', label: 'Thể loại', icon: Tags },
  { to: '/admin/monetization', label: 'Doanh thu & Banner', icon: DollarSign },
  { to: '/admin/comments', label: 'Bình luận', icon: MessageSquare },
  { to: '/admin/reports', label: 'Báo lỗi', icon: Flag },
];

export default function AdminLayout() {
  const { user, isLoading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Đang kiểm tra quyền truy cập quản trị...
        </p>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return (
      <section className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-amber-500" />
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          Yêu cầu đăng nhập Quản trị
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Vui lòng đăng nhập bằng tài khoản có quyền Quản trị viên (ADMIN) để tiếp tục.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Link
            to={`/login?redirect=${redirect}`}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Đăng nhập
          </Link>
          <Link
            to="/"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Về trang chủ
          </Link>
        </div>
      </section>
    );
  }

  if (user.role !== 'ADMIN') {
    return (
      <section className="mx-auto max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm dark:border-red-900/50 dark:bg-slate-900">
        <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-red-500" />
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          Không có quyền truy cập (403)
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Khu vực này chỉ dành cho Quản trị viên. Tài khoản hiện tại ({user.email}) không có quyền
          ADMIN.
        </p>
        <div className="mt-5">
          <Link
            to="/"
            className="inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Về trang chủ
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Quản trị WedTruyen CMS
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Đăng nhập với quyền ADMIN ({user.displayName})
          </p>
        </div>

        <nav aria-label="Điều hướng quản trị" className="flex flex-wrap gap-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <Outlet />
    </div>
  );
}
