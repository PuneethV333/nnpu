import React from 'react';
import { View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useAuth } from '@/src/hooks/useAuth';
import { useIsLibraryStaff } from '@/src/hooks/useLibrary';
import { CenteredLoader, ErrorState } from '@/components/ui/Feedback';
import { PrimaryButton } from '@/components/ui/Primitives';

/**
 * Gate for library-desk screens. Mirrors the backend `LibraryGuard` rule:
 * Admin, or a Teacher whose `/auth/me` says `isLibrarian`. The AuthProvider
 * refreshes `/auth/me` on a 403, so losing the flag removes this UI without a
 * restart.
 */
export default function RequireLibraryStaff({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, role, isLoading } = useAuth();
  const isStaff = useIsLibraryStaff();
  const router = useRouter();

  if (isLoading || !user || !role) return <CenteredLoader />;

  // A teacher without librarian access has no Library access at all; a deep
  // link to a hidden desk route should land on Home rather than an error.
  if (role === 'Teacher' && !user.isLibrarian) {
    return <Redirect href="/home" />;
  }

  if (!isStaff) {
    return (
      <View className="flex-1 bg-gray-50 justify-center px-6">
        <ErrorState
          title="Library desk access required"
          subtitle="Only an Admin or a teacher granted librarian access can use the library desk."
        />
        <View className="mt-4">
          <PrimaryButton
            label="Back to Library"
            onPress={() => router.replace('/library')}
          />
        </View>
      </View>
    );
  }

  return <>{children}</>;
}
