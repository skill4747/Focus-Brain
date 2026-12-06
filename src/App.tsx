import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { PageLoader } from '@/components/ui';
import { AppShell } from '@/components/layout/AppShell';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { RedirectIfAuthenticated, RequireAuth } from '@/features/auth/guards';
import { adminNav, studentNav } from '@/app/navigation';

// Public
const HomePage = lazy(() => import('@/features/public/HomePage'));
const AboutPage = lazy(() => import('@/features/public/AboutPage'));
const AboutDrAliPage = lazy(() => import('@/features/public/AboutDrAliPage'));
const PublicSubjectsPage = lazy(() => import('@/features/public/SubjectsPage'));
const ContactPage = lazy(() => import('@/features/public/ContactPage'));
const PrivacyPage = lazy(() => import('@/features/public/LegalPages').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('@/features/public/LegalPages').then((m) => ({ default: m.TermsPage })));
const NotFoundPage = lazy(() => import('@/features/public/NotFoundPage'));
const ImageCreditsPage = lazy(() => import('@/features/public/ImageCreditsPage'));
// Auth
const LoginPage = lazy(() => import('@/features/auth/LoginPage'));
const RegisterPage = lazy(() => import('@/features/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('@/features/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/features/auth/ResetPasswordPage'));
// Student
const DashboardPage = lazy(() => import('@/features/student/pages/DashboardPage'));
const StudentSubjectsPage = lazy(() => import('@/features/student/pages/SubjectsPage'));
const SubjectDetailPage = lazy(() => import('@/features/student/pages/SubjectDetailPage'));
const PracticeSetupPage = lazy(() => import('@/features/student/pages/PracticeSetupPage'));
const PracticeSessionPage = lazy(() => import('@/features/student/pages/PracticeSessionPage'));
const QuestionBankPage = lazy(() => import('@/features/student/pages/QuestionBankPages').then((m) => ({ default: m.QuestionBankPage })));
const BookmarksPage = lazy(() => import('@/features/student/pages/QuestionBankPages').then((m) => ({ default: m.BookmarksPage })));
const ReviewPage = lazy(() => import('@/features/student/pages/QuestionBankPages').then((m) => ({ default: m.ReviewPage })));
const HistoryPage = lazy(() => import('@/features/student/pages/HistoryPage'));
const AnalyticsPage = lazy(() => import('@/features/student/pages/AnalyticsPage'));
const ExamsPage = lazy(() => import('@/features/student/pages/ExamsPage'));
const ProfilePage = lazy(() => import('@/features/student/pages/ProfilePage'));
const ExamTakePage = lazy(() => import('@/features/student/exam/ExamTakePage'));
const ExamResultPage = lazy(() => import('@/features/student/exam/ExamResultPage'));
const ExamReviewPage = lazy(() => import('@/features/student/exam/ExamReviewPage'));
// Admin
const AdminDashboardPage = lazy(() => import('@/features/admin/pages/AdminDashboardPage'));
const QuestionsPage = lazy(() => import('@/features/admin/pages/QuestionsPage'));
const QuestionEditorPage = lazy(() => import('@/features/admin/pages/QuestionEditorPage'));
const ImportPage = lazy(() => import('@/features/admin/pages/ImportPage'));
const SubjectsAdminPage = lazy(() => import('@/features/admin/pages/SubjectsAdminPage'));
const ExamsAdminPage = lazy(() => import('@/features/admin/pages/ExamsAdminPage'));
const ExamEditorPage = lazy(() => import('@/features/admin/pages/ExamEditorPage'));
const StudentsPage = lazy(() => import('@/features/admin/pages/StudentsPage'));
const StudentDetailPage = lazy(() => import('@/features/admin/pages/StudentDetailPage'));
const MessagesPage = lazy(() => import('@/features/admin/pages/MessagesPage'));
const TeamPage = lazy(() => import('@/features/admin/pages/TeamPage'));
const MediaLibraryPage = lazy(() => import('@/features/media/MediaLibraryPage'));

function AdminAttemptReview() {
  const { attemptId } = useParams();
  return <ExamReviewPage backTo={`/admin/attempts/${attemptId}`} />;
}

const adminOnly = (el: ReactNode) => <RequireAuth requirement="admin">{el}</RequireAuth>;

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="about-dr-ali" element={<AboutDrAliPage />} />
          <Route path="subjects" element={<PublicSubjectsPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="image-credits" element={<ImageCreditsPage />} />
        </Route>

        <Route path="login" element={<RedirectIfAuthenticated><LoginPage /></RedirectIfAuthenticated>} />
        <Route path="register" element={<RedirectIfAuthenticated><RegisterPage /></RedirectIfAuthenticated>} />
        <Route path="forgot-password" element={<RedirectIfAuthenticated><ForgotPasswordPage /></RedirectIfAuthenticated>} />
        <Route path="reset-password" element={<ResetPasswordPage />} />

        <Route path="app" element={<RequireAuth><AppShell sections={studentNav} homePath="/app" area="student" /></RequireAuth>}>
          <Route index element={<DashboardPage />} />
          <Route path="subjects" element={<StudentSubjectsPage />} />
          <Route path="subjects/:slug" element={<SubjectDetailPage />} />
          <Route path="practice" element={<PracticeSetupPage />} />
          <Route path="practice/session" element={<PracticeSessionPage />} />
          <Route path="questions" element={<QuestionBankPage />} />
          <Route path="bookmarks" element={<BookmarksPage />} />
          <Route path="review" element={<ReviewPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="exams" element={<ExamsPage />} />
          <Route path="exams/results/:attemptId" element={<ExamResultPage />} />
          <Route path="exams/results/:attemptId/review" element={<ExamReviewPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        <Route path="exam/:attemptId" element={<RequireAuth><ExamTakePage /></RequireAuth>} />

        <Route path="admin" element={<RequireAuth requirement="staff"><AppShell sections={adminNav} homePath="/admin" area="admin" /></RequireAuth>}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="questions" element={<QuestionsPage />} />
          <Route path="questions/new" element={<QuestionEditorPage />} />
          <Route path="questions/:id" element={<QuestionEditorPage />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="subjects" element={<SubjectsAdminPage />} />
          <Route path="media" element={<MediaLibraryPage />} />
          <Route path="exams" element={<ExamsAdminPage />} />
          <Route path="exams/:id" element={<ExamEditorPage />} />
          <Route path="attempts/:attemptId" element={<ExamResultPage backTo="/admin/exams" />} />
          <Route path="attempts/:attemptId/review" element={<AdminAttemptReview />} />
          <Route path="students" element={adminOnly(<StudentsPage />)} />
          <Route path="students/:id" element={adminOnly(<StudentDetailPage />)} />
          <Route path="messages" element={adminOnly(<MessagesPage />)} />
          <Route path="team" element={adminOnly(<TeamPage />)} />
        </Route>

        <Route path="home" element={<Navigate to="/" replace />} />
        <Route element={<PublicLayout />}>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
