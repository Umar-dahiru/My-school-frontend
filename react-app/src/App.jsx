import { Navigate, Route, Routes } from 'react-router-dom';
import { ConfirmDialogProvider } from './components/ConfirmDialog.jsx';
import { savedUser } from '../../js/api.js';
import { AccessDeniedPage, AppErrorBoundary, NotFoundPage } from './components/RouteStatusPages.jsx';
import Login from './pages/Login.jsx';
import ForgotSchoolPassword from './pages/ForgotSchoolPassword.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import SchoolWorkspaceLayout from './components/SchoolWorkspaceLayout.jsx';
import StudentsPage from './pages/StudentsPage.jsx';
import ClassesPage from './pages/ClassesPage.jsx';
import SubjectsPage from './pages/SubjectsPage.jsx';
import TeachersPage from './pages/TeachersPage.jsx';
import AttendancePage from './pages/AttendancePage.jsx';
import SmsPage from './pages/SmsPage.jsx';
import ExamPapersPage from './pages/ExamPapersPage.jsx';
import AssessmentsPage from './pages/AssessmentsPage.jsx';
import ResultsReviewPage from './pages/ResultsReviewPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import PromotionsPage from './pages/PromotionsPage.jsx';
import AnnouncementsPage from './pages/AnnouncementsPage.jsx';
import SchoolSettingsPage from './pages/SchoolSettingsPage.jsx';
import ActivityPage from './pages/ActivityPage.jsx';
import AdministratorsPage from './pages/AdministratorsPage.jsx';
import AccountPage from './pages/AccountPage.jsx';
import PlatformLogin from './pages/PlatformLogin.jsx';
import PlatformPasswordReset from './pages/PlatformPasswordReset.jsx';
import SchoolPasswordReset from './pages/SchoolPasswordReset.jsx';
import PlatformDashboard from './pages/PlatformDashboard.jsx';
import PlatformOperationsPage from './pages/PlatformOperationsPage.jsx';
import PlatformTiersPage from './pages/PlatformTiersPage.jsx';
import PlatformBillingPage from './pages/PlatformBillingPage.jsx';
import PlatformEnrollmentSnapshotsPage from './pages/PlatformEnrollmentSnapshotsPage.jsx';
import PlatformLayout from './components/PlatformLayout.jsx';
import FeatureSubscriptionsPage from './pages/FeatureSubscriptionsPage.jsx';
import SchoolRegistrationPage from './pages/SchoolRegistrationPage.jsx';
import OverviewPage from './pages/OverviewPage.jsx';
import LandingPage from './pages/LandingPage.jsx';
import ParentLayout from './components/parent/ParentLayout.jsx';
import ParentSignup from './pages/parent/ParentSignup.jsx';
import ParentLogin from './pages/parent/ParentLogin.jsx';
import ParentVerify from './pages/parent/ParentVerify.jsx';
import ParentLinkSchool from './pages/parent/ParentLinkSchool.jsx';
import ParentDashboard from './pages/parent/ParentDashboard.jsx';
import ParentChat from './pages/parent/ParentChat.jsx';
import ParentChildPage from './pages/parent/ParentChildPage.jsx';
import ParentFeesPage from './pages/parent/ParentFeesPage.jsx';
import ParentSchoolInfoPage from './pages/parent/ParentSchoolInfoPage.jsx';
import ParentAccountPage from './pages/parent/ParentAccountPage.jsx';
import ParentSchoolChatPage from './pages/ParentSchoolChatPage.jsx';
import ParentForgotPassword from './pages/parent/ParentForgotPassword.jsx';
import ParentPasswordReset from './pages/parent/ParentPasswordReset.jsx';
import ParentLinkRequestsPage from './pages/ParentLinkRequestsPage.jsx';
import ParentsPage from './pages/ParentsPage.jsx';
import ParentDetailPage from './pages/ParentDetailPage.jsx';
import ReportVerificationPage from './pages/ReportVerificationPage.jsx';

function AdminParentsGuard({ children }) {
  const user = savedUser();
  const role = String(user?.role || user?.membershipRole || '').trim().toLowerCase().replace(/[ -]+/g, '_');
  if (!user) return <Navigate to="/login" replace />;
  if (!['admin', 'school_admin', 'administrator'].includes(role)) return <Navigate to="/access-denied" replace />;
  return children;
}

export default function App() {
  return (
    <ConfirmDialogProvider>
    <AppErrorBoundary>
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/parent" element={<ParentLayout />}>
        <Route path="signup" element={<ParentSignup />} />
        <Route path="register" element={<Navigate to="/parent/signup" replace />} />
        <Route path="login" element={<ParentLogin />} />
        <Route path="forgot-password" element={<ParentForgotPassword />} />
        <Route path="reset-password" element={<ParentPasswordReset />} />
        <Route path="verify" element={<ParentVerify />} />
        <Route path="link" element={<ParentLinkSchool />} />
        <Route path="dashboard" element={<ParentDashboard />} />
        <Route path="children" element={<ParentChildPage />} />
        <Route path="fees" element={<ParentFeesPage />} />
        <Route path="school-information" element={<ParentSchoolInfoPage />} />
        <Route path="account" element={<ParentAccountPage />} />
        <Route path="chat" element={<ParentChat />} />
        <Route index element={<Navigate to="dashboard" replace />} />
      </Route>
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotSchoolPassword />} />
      <Route path="/reset-password" element={<SchoolPasswordReset />} />
      <Route path="/verify/:token" element={<ReportVerificationPage />} />
      <Route path="/register-school" element={<SchoolRegistrationPage />} />
      <Route element={<SchoolWorkspaceLayout />}>
        <Route path="/dashboard" element={<AdminDashboard />} />
        <Route path="/subscriptions" element={<FeatureSubscriptionsPage />} />
        <Route path="/overview" element={<OverviewPage />} />
        <Route path="/students" element={<StudentsPage />} />
        <Route path="/classes" element={<ClassesPage />} />
        <Route path="/subjects" element={<SubjectsPage />} />
        <Route path="/teachers" element={<TeachersPage />} />
        <Route path="/attendance" element={<AttendancePage />} />
        <Route path="/sms" element={<SmsPage />} />
        <Route path="/exam-papers" element={<ExamPapersPage />} />
        <Route path="/assessments" element={<AssessmentsPage />} />
        <Route path="/grading-settings" element={<Navigate to="/settings#grading-settings" replace />} />
        <Route path="/results-review" element={<ResultsReviewPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/promotions" element={<PromotionsPage />} />
        <Route path="/announcements" element={<AnnouncementsPage />} />
        <Route path="/settings" element={<SchoolSettingsPage />} />
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="/administrators" element={<AdministratorsPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/parent-link-requests" element={<AdminParentsGuard><ParentLinkRequestsPage /></AdminParentsGuard>} />
        <Route path="/parents" element={<ParentsPage />} />
        <Route path="/parents/detail" element={<AdminParentsGuard><ParentDetailPage /></AdminParentsGuard>} />
        <Route path="/parent-school-chat" element={<ParentSchoolChatPage />} />
      </Route>
      <Route path="/platform/login" element={<PlatformLogin />} />
      <Route path="/platform/reset-password" element={<PlatformPasswordReset />} />
      <Route path="/platform" element={<PlatformLayout />}>
        <Route index element={<PlatformDashboard />} />
        <Route path="operations" element={<PlatformOperationsPage />} />
        <Route path="tiers" element={<PlatformTiersPage />} />
        <Route path="billing" element={<PlatformBillingPage />} />
        <Route path="enrollment-snapshots" element={<PlatformEnrollmentSnapshotsPage />} />
      </Route>
      <Route path="/access-denied" element={<AccessDeniedPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </AppErrorBoundary>
    </ConfirmDialogProvider>
  );
}
