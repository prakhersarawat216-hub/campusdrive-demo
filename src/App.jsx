import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';

import { LandingPage } from './pages/LandingPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage.jsx';
import { ResetPasswordPage } from './pages/ResetPasswordPage.jsx';
import { PublicSharePage } from './pages/PublicSharePage.jsx';

import { DashboardPage } from './pages/DashboardPage.jsx';
import { MyFilesPage } from './pages/MyFilesPage.jsx';
import { FileUploadPage } from './pages/FileUploadPage.jsx';
import { FileDetailsPage } from './pages/FileDetailsPage.jsx';
import { SharedWithMePage } from './pages/SharedWithMePage.jsx';
import { VersionHistoryPage } from './pages/VersionHistoryPage.jsx';
import { StorageUsagePage } from './pages/StorageUsagePage.jsx';
import { MembersPage } from './pages/MembersPage.jsx';
import { ActivityLogsPage } from './pages/ActivityLogsPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/share/:token" element={<PublicSharePage />} />

              {/* Authenticated Multi-Tenant Routes */}
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/files" element={<MyFilesPage />} />
                <Route path="/files/:id" element={<FileDetailsPage />} />
                <Route path="/upload" element={<FileUploadPage />} />
                <Route path="/shared" element={<SharedWithMePage />} />
                <Route path="/versions" element={<VersionHistoryPage />} />
                <Route path="/storage" element={<StorageUsagePage />} />
                <Route path="/members" element={<MembersPage />} />
                <Route path="/activity" element={<ActivityLogsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute requireSuperAdmin>
                      <AdminDashboardPage />
                    </ProtectedRoute>
                  }
                />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
