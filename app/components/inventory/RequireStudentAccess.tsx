import React from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '@/src/hooks/useAuth';
import { CenteredLoader } from '@/components/ui/Feedback';

/**
 * Route-level gate for student-only screens such as their own inventory
 * fines. Staff and teachers are redirected home even on a deep link.
 */
export default function RequireStudentAccess({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, role, isLoading } = useAuth();

  if (isLoading || !user || !role) return <CenteredLoader />;

  if (role !== 'Student') return <Redirect href="/home" />;

  return <>{children}</>;
}
