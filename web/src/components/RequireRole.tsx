import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import type { Role } from '@/types/auth';

/**
 * Route guard for role-specific screens.
 *
 * The backend already refuses out-of-role requests, but a Teacher landing on
 * the fees screen (or an Admin opening the teacher marks screen) would then
 * see a wall of failed requests. Sending them home keeps the portal honest
 * about who each screen is for.
 */
export const RequireRole = ({ roles }: { roles: Role[] }) => {
  const { role } = useAuth();

  if (!role || !roles.includes(role)) {
    return <Navigate to="/home" replace />;
  }

  return <Outlet />;
};
