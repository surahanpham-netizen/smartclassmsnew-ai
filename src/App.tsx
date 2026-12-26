import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { ClassProvider } from './contexts/ClassContext';
import { RoleGuard } from './routes/RoleGuard';
import { AppLayout } from './components/layout/AppLayout';

// Auth Pages
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { Forbidden403Page } from './pages/auth/Forbidden403Page';
import { NotFound404Page } from './pages/auth/NotFound404Page';

// Teacher Pages
import { TeacherDashboard } from './pages/teacher/TeacherDashboard';
import { ClassListPage } from './pages/teacher/ClassListPage';
import { ClassDetailPage } from './pages/teacher/ClassDetailPage';
import { StudentListPage } from './pages/teacher/StudentListPage';
import { StudentImportPage } from './pages/teacher/StudentImportPage';
import { StudentProfilePage } from './pages/teacher/StudentProfilePage';
import { AttendancePage } from './pages/teacher/AttendancePage';
import { SchedulePage } from './pages/teacher/SchedulePage';
import { AssignmentListPage } from './pages/teacher/AssignmentListPage';
import { AssignmentCreatePage } from './pages/teacher/AssignmentCreatePage';
import { AssignmentCreateFromBankPage } from './pages/teacher/AssignmentCreateFromBankPage';
import { AssignmentGradingPage } from './pages/teacher/AssignmentGradingPage';
import { LessonTopicsPage } from './pages/teacher/LessonTopicsPage';
import { QuestionBankPage } from './pages/teacher/QuestionBankPage';
import { AiAssistantPage } from './pages/teacher/AiAssistantPage';
import { GradebookPage } from './pages/teacher/GradebookPage';
import { BehaviorRewardPage } from './pages/teacher/BehaviorRewardPage';
import { AlertsPage } from './pages/teacher/AlertsPage';
import { ClassroomToolsPage } from './pages/teacher/ClassroomToolsPage';
import { AnnouncementsPage } from './pages/teacher/AnnouncementsPage';
import { ReportsPage } from './pages/teacher/ReportsPage';

// Student Pages
import { StudentDashboard } from './pages/student/StudentDashboard';
import { StudentAssignmentsPage } from './pages/student/StudentAssignmentsPage';
import { StudentGradesPage } from './pages/student/StudentGradesPage';
import { StudentAttendancePage } from './pages/student/StudentAttendancePage';
import { StudentProfilePage as StudentSelfProfilePage } from './pages/student/StudentProfilePage';

// Parent Pages
import { ParentDashboard } from './pages/parent/ParentDashboard';
import { ParentGradesPage } from './pages/parent/ParentGradesPage';
import { ParentAttendancePage } from './pages/parent/ParentAttendancePage';
import { ParentAssignmentsPage } from './pages/parent/ParentAssignmentsPage';
import { ParentTeacherChatPage } from './pages/parent/ParentTeacherChatPage';

// Admin Pages
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminSchoolsPage } from './pages/admin/AdminSchoolsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';

// Root Index Redirector based on authenticated role
const RootRedirector: React.FC = () => {
  const { isAuthenticated, role } = useAuth();

  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace />;
  }

  switch (role) {
    case 'TEACHER':
      return <Navigate to="/teacher/dashboard" replace />;
    case 'STUDENT':
      return <Navigate to="/student/dashboard" replace />;
    case 'PARENT':
      return <Navigate to="/parent/dashboard" replace />;
    case 'ADMIN':
      return <Navigate to="/admin/dashboard" replace />;
    default:
      return <Navigate to="/login" replace />;
  }
};

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ClassProvider>
          <BrowserRouter>
            <Routes>
              {/* Root redirect */}
              <Route path="/" element={<RootRedirector />} />

              {/* Public Auth Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/403" element={<Forbidden403Page />} />

              {/* Protected App Shell Layout */}
              <Route element={<AppLayout />}>
                {/* 1. TEACHER ROUTES (TEACHER & ADMIN) */}
                <Route
                  path="/teacher/dashboard"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <TeacherDashboard />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/classes"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <ClassListPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/classes/:id"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <ClassDetailPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/students"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <StudentListPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/students/create"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <StudentListPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/students/import"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <StudentImportPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/students/:id"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <StudentProfilePage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/attendance"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <AttendancePage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/attendance/history"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <AttendancePage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/schedule"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <SchedulePage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/assignments"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <AssignmentListPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/assignments/create"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <AssignmentCreatePage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/assignments/create-from-bank"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <AssignmentCreateFromBankPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/topics"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <LessonTopicsPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/assignments/:id/grading"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <AssignmentGradingPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/question-bank"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <QuestionBankPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/ai"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <AiAssistantPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/grades"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <GradebookPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/rewards"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <BehaviorRewardPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/behavior"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <BehaviorRewardPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/alerts"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <AlertsPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/tools"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <ClassroomToolsPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/announcements"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <AnnouncementsPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/announcements/create"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <AnnouncementsPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/teacher/reports"
                  element={
                    <RoleGuard allowedRoles={['TEACHER', 'ADMIN']}>
                      <ReportsPage />
                    </RoleGuard>
                  }
                />

                {/* 2. STUDENT ROUTES (STUDENT & ADMIN) */}
                <Route
                  path="/student/dashboard"
                  element={
                    <RoleGuard allowedRoles={['STUDENT', 'ADMIN']}>
                      <StudentDashboard />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/student/schedule"
                  element={
                    <RoleGuard allowedRoles={['STUDENT', 'ADMIN']}>
                      <SchedulePage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/student/assignments"
                  element={
                    <RoleGuard allowedRoles={['STUDENT', 'ADMIN']}>
                      <StudentAssignmentsPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/student/grades"
                  element={
                    <RoleGuard allowedRoles={['STUDENT', 'ADMIN']}>
                      <StudentGradesPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/student/attendance"
                  element={
                    <RoleGuard allowedRoles={['STUDENT', 'ADMIN']}>
                      <StudentAttendancePage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/student/achievements"
                  element={
                    <RoleGuard allowedRoles={['STUDENT', 'ADMIN']}>
                      <StudentGradesPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/student/announcements"
                  element={
                    <RoleGuard allowedRoles={['STUDENT', 'ADMIN']}>
                      <AnnouncementsPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/student/profile"
                  element={
                    <RoleGuard allowedRoles={['STUDENT', 'ADMIN']}>
                      <StudentSelfProfilePage />
                    </RoleGuard>
                  }
                />

                {/* 3. PARENT ROUTES (PARENT & ADMIN) */}
                <Route
                  path="/parent/dashboard"
                  element={
                    <RoleGuard allowedRoles={['PARENT', 'ADMIN']}>
                      <ParentDashboard />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/parent/grades"
                  element={
                    <RoleGuard allowedRoles={['PARENT', 'ADMIN']}>
                      <ParentGradesPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/parent/attendance"
                  element={
                    <RoleGuard allowedRoles={['PARENT', 'ADMIN']}>
                      <ParentAttendancePage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/parent/assignments"
                  element={
                    <RoleGuard allowedRoles={['PARENT', 'ADMIN']}>
                      <ParentAssignmentsPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/parent/chat"
                  element={
                    <RoleGuard allowedRoles={['PARENT', 'ADMIN']}>
                      <ParentTeacherChatPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/parent/schedule"
                  element={
                    <RoleGuard allowedRoles={['PARENT', 'ADMIN']}>
                      <SchedulePage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/parent/announcements"
                  element={
                    <RoleGuard allowedRoles={['PARENT', 'ADMIN']}>
                      <AnnouncementsPage />
                    </RoleGuard>
                  }
                />

                {/* 4. ADMIN ROUTES (ADMIN ONLY) */}
                <Route
                  path="/admin/dashboard"
                  element={
                    <RoleGuard allowedRoles={['ADMIN']}>
                      <AdminDashboard />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/admin/schools"
                  element={
                    <RoleGuard allowedRoles={['ADMIN']}>
                      <AdminSchoolsPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <RoleGuard allowedRoles={['ADMIN']}>
                      <AdminUsersPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/admin/audit-logs"
                  element={
                    <RoleGuard allowedRoles={['ADMIN']}>
                      <AdminAuditLogsPage />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/admin/settings"
                  element={
                    <RoleGuard allowedRoles={['ADMIN']}>
                      <AdminSettingsPage />
                    </RoleGuard>
                  }
                />
              </Route>

              {/* 404 Route */}
              <Route path="*" element={<NotFound404Page />} />
            </Routes>
          </BrowserRouter>
        </ClassProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
