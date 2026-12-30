import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useCanAccessInventory } from '@/hooks/useInventory';
import { CenteredLoader } from '@/components/ui/Feedback';

/**
 * Inventory screens are for Admins and Teacher accounts with
 * `isAccountant=true`. The flag comes from `/auth/me`; a 403 anywhere refreshes
 * that response, so revoking access takes effect without waiting for a reload.
 */
export const RequireInventoryStaff = () => {
  const { user, isLoading } = useAuth();
  const allowed = useCanAccessInventory();

  if (isLoading || !user) return <CenteredLoader label="Checking access…" />;
  if (!allowed) return <Navigate to="/home" replace />;
  return <Outlet />;
};
