import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { AuthProvider } from './hooks/useAuth';
import { BookmarksProvider } from './hooks/useBookmarks';
import { PublicConfigProvider } from './hooks/usePublicConfig';
import { ReadingHistoryProvider } from './hooks/useReadingHistory';
import { ThemeProvider } from './hooks/useTheme';
import AdminChaptersPage from './pages/admin/AdminChaptersPage';
import AdminCommentsPage from './pages/admin/AdminCommentsPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminGenresPage from './pages/admin/AdminGenresPage';
import AdminLayout from './pages/admin/AdminLayout';
import AdminMonetizationPage from './pages/admin/AdminMonetizationPage';
import AdminReportsPage from './pages/admin/AdminReportsPage';
import AdminStoriesPage from './pages/admin/AdminStoriesPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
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

export function AppRoutes() {
  return (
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
