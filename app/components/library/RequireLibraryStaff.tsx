import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useIsLibraryStaff } from '@/src/hooks/useLibrary';
import { ErrorState } from '@/components/ui/Feedback';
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
  const isStaff = useIsLibraryStaff();
  const router = useRouter();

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
