import React from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '@/src/hooks/useAuth';
import { CenteredLoader } from '@/components/ui/Feedback';

/**
 * Route-level gate for the Library screens: Students, Admins, and teachers
 * with `isLibrarian=true` may enter. Non-librarian teachers are redirected
 * home even if they reach a library route by deep link.
 */
export default function RequireLibraryAccess({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, role, isLoading } = useAuth();

  if (isLoading || !user || !role) return <CenteredLoader />;

  const allowed =
    role === 'Student' ||
    role === 'Admin' ||
    (role === 'Teacher' && user.isLibrarian === true);

  if (!allowed) return <Redirect href="/home" />;

  return <>{children}</>;
}
