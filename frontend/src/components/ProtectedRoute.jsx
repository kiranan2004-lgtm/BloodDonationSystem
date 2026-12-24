import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from './LoadingSpinner';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto py-16 px-4">
        <LoadingSpinner label="Verifying your session..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const fallback =
      user.role === 'ADMIN'
        ? '/dashboard/admin'
        : user.role === 'BLOOD_BANK'
        ? '/dashboard/blood-bank'
        : user.role === 'DONOR'
        ? '/dashboard/donor'
        : '/dashboard/requester';
    return <Navigate to={fallback} replace />;
  }

  return children;
}
