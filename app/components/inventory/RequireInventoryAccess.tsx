import React from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '@/src/hooks/useAuth';
import { CenteredLoader } from '@/components/ui/Feedback';

/**
 * Route-level gate for Inventory screens: Admins and active teachers with
 * `isAccountant=true` may enter. Everyone else is redirected home even on a
 * deep link.
 */
export default function RequireInventoryAccess({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, role, isLoading } = useAuth();

  if (isLoading || !user || !role) return <CenteredLoader />;

  const allowed =
    role === 'Admin' || (role === 'Teacher' && user.isAccountant === true);

  if (!allowed) return <Redirect href="/home" />;

  return <>{children}</>;
}
