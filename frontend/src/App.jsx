import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import ErrorBoundary from './components/ErrorBoundary';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import DonorSearchPage from './pages/DonorSearchPage';
import BloodBanksPage from './pages/BloodBanksPage';
import MessagesPage from './pages/MessagesPage';
import RequesterDashboard from './pages/RequesterDashboard';
import DonorDashboard from './pages/DonorDashboard';
import BloodBankDashboard from './pages/BloodBankDashboard';
import AdminDashboard from './pages/AdminDashboard';
import { ContactPage, PrivacyPage, TermsPage } from './pages/LegalPages';

function ToastBanner() {
  const { toastMessage, clearToast } = useAuth();
  if (!toastMessage) return null;

  const styleMap = {
    success: 'bg-emerald-700 text-white',
    error: 'bg-red-700 text-white',
    info: 'bg-slate-900 text-white',
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 right-4 z-50 max-w-sm rounded-xl px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-sm font-semibold ${
        styleMap[toastMessage.type] || styleMap.info
      }`}
    >
      <span>{toastMessage.text}</span>
      <button
        type="button"
        onClick={clearToast}
        aria-label="Dismiss notification"
        className="text-white/80 hover:text-white font-bold"
      >
        &times;
      </button>
    </div>
  );
}

export function AppRoutes() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/donors" element={<DonorSearchPage />} />
          <Route path="/blood-banks" element={<BloodBanksPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />

          <Route
            path="/messages"
            element={
              <ProtectedRoute allowedRoles={['DONOR', 'REQUESTER', 'BLOOD_BANK']}>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages/:conversationId"
            element={
              <ProtectedRoute allowedRoles={['DONOR', 'REQUESTER', 'BLOOD_BANK']}>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/requester"
            element={
              <ProtectedRoute allowedRoles={['REQUESTER']}>
                <RequesterDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/donor"
            element={
              <ProtectedRoute allowedRoles={['DONOR']}>
                <DonorDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/blood-bank"
            element={
              <ProtectedRoute allowedRoles={['BLOOD_BANK']}>
                <BloodBankDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
      <ToastBanner />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <LanguageProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </LanguageProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
