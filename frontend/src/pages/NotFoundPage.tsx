import { Link } from 'react-router-dom';
import { FileQuestion, Home } from 'lucide-react';

interface NotFoundPageProps {
  title?: string;
  description?: string;
}

export default function NotFoundPage({
  title = 'Không tìm thấy nội dung',
  description = 'Trang hoặc truyện bạn đang tìm không tồn tại hoặc đã bị ẩn.',
}: NotFoundPageProps) {
  return (
    <section className="mx-auto flex max-w-md flex-col items-center space-y-4 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
        <FileQuestion className="h-8 w-8" />
      </div>
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h1>
      <p className="text-sm text-slate-600 dark:text-slate-400">{description}</p>
      <Link
        to="/"
        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
      >
        <Home className="h-4 w-4" />
        <span>Về Trang chủ</span>
      </Link>
    </section>
  );
}
