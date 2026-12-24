import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import type { Role } from '@/types/auth';

/**
 * Client-side role gate for portal routes.
 *
 * The backend enforces roles on every endpoint; this only keeps a signed-in
 * user from landing on a screen built for another role and staring at 403s.
 * Unauthorised visits go back to the role's own home.
 */
export const RequireRole = ({
  allow,
  children,
}: {
  allow: Role[];
  children: ReactNode;
}) => {
  const { role } = useAuth();

  if (!role || !allow.includes(role)) {
    return <Navigate to="/home" replace />;
  }

  return <>{children}</>;
};
