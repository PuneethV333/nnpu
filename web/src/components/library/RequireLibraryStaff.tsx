import { Navigate, Outlet } from 'react-router-dom';
import { useIsLibraryStaff } from '@/hooks/useLibrary';
import { useAuth } from '@/hooks/useAuth';
import { CenteredLoader } from '@/components/ui/Feedback';

/**
 * Desk screens are for Admin and Teacher accounts with `isLibrarian=true`.
 * `isLibrarian` comes from `/auth/me`; a 403 anywhere refreshes that response,
 * so revoking a librarian removes access without waiting for a reload.
 */
export const RequireLibraryStaff = () => {
  const { user, isLoading } = useAuth();
  const isStaff = useIsLibraryStaff();

  if (isLoading || !user) return <CenteredLoader label="Checking access…" />;
  if (!isStaff) return <Navigate to="/library" replace />;
  return <Outlet />;
};
