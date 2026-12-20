import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@/src/hooks/useAuth';
import { errorStatus, friendlyErrorMessage } from '@/src/libs/errorMessage';
import { CenteredLoader, EmptyState, ErrorState } from './Feedback';

/** Role gate for the admin-only hidden routes. */
export const AdminGate = ({ children }: { children: React.ReactNode }) => {
  const router = useRouter();
  const { role, isLoading } = useAuth();

  if (isLoading || !role) {
    return (
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <CenteredLoader />
      </SafeAreaView>
    );
  }

  if (role !== 'Admin') {
    return (
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <EmptyState
          icon="lock"
          title="Admin access required"
          subtitle="This screen is only available to administrators."
          onRetry={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/home');
          }}
          retryLabel="Go back"
        />
      </SafeAreaView>
    );
  }

  return <>{children}</>;
};

/**
 * Query error view for admin screens: a 403 is explained as a permission
 * problem instead of offering a pointless retry, while 429/503 get a friendly
 * transient message from the shared error helper.
 */
export const AdminErrorState = ({
  error,
  title,
  onRetry,
}: {
  error: unknown;
  title: string;
  onRetry?: () => void;
}) => {
  const forbidden = errorStatus(error) === 403;

  return (
    <ErrorState
      title={forbidden ? 'Admin access required' : title}
      subtitle={
        forbidden
          ? 'You do not have permission to manage this. Ask an administrator for access.'
          : friendlyErrorMessage(
              error,
              'Check your connection and try again.',
            )
      }
      onRetry={forbidden ? undefined : onRetry}
    />
  );
};
