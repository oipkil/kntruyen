import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { AuthProvider } from './hooks/useAuth';
import { BookmarksProvider } from './hooks/useBookmarks';
import { PublicConfigProvider } from './hooks/usePublicConfig';
import { ReadingHistoryProvider } from './hooks/useReadingHistory';
import { ThemeProvider } from './hooks/useTheme';
import AuthPage from './pages/AuthPage';
import ChapterReaderPage from './pages/ChapterReaderPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import HomePage from './pages/HomePage';
import LibraryPage from './pages/LibraryPage';
import NotFoundPage from './pages/NotFoundPage';
import RankingPage from './pages/RankingPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import SearchPage from './pages/SearchPage';
import StoryDetailPage from './pages/StoryDetailPage';

const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminStoriesPage = lazy(() => import('./pages/admin/AdminStoriesPage'));
const AdminChaptersPage = lazy(() => import('./pages/admin/AdminChaptersPage'));
const AdminGenresPage = lazy(() => import('./pages/admin/AdminGenresPage'));
const AdminMonetizationPage = lazy(() => import('./pages/admin/AdminMonetizationPage'));
const AdminCommentsPage = lazy(() => import('./pages/admin/AdminCommentsPage'));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));

export function AppRoutes() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
          Đang tải...
        </div>
      }
    >
      <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/ranking" element={<RankingPage />} />
        <Route path="/stories/:slug" element={<StoryDetailPage />} />
        <Route path="/login" element={<AuthPage initialMode="login" />} />
        <Route path="/register" element={<AuthPage initialMode="register" />} />
        <Route path="/auth" element={<AuthPage initialMode="login" />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="stories" element={<AdminStoriesPage />} />
          <Route path="stories/:storyId/chapters" element={<AdminChaptersPage />} />
          <Route path="genres" element={<AdminGenresPage />} />
          <Route path="monetization" element={<AdminMonetizationPage />} />
          <Route path="comments" element={<AdminCommentsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="users" element={<AdminUsersPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="/stories/:slug/chapters/:chapterNumber" element={<ChapterReaderPage />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ReadingHistoryProvider>
          <BookmarksProvider>
          <PublicConfigProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </PublicConfigProvider>
          </BookmarksProvider>
        </ReadingHistoryProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
