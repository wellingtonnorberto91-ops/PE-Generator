import AdminDashboard from '../pages/AdminDashboard';
import { useAuthAccess } from '../hooks/useAdmin';
import { Navigate } from 'react-router-dom';

export default function AdminRoute() {
  const { isAdmin, loading } = useAuthAccess();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  return <AdminDashboard />;
}
