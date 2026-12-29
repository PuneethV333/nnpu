import React, { useMemo } from 'react';
import {
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMyFines } from '@/src/hooks/useLibrary';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import {
  fineStatusTone,
  formatCalendarDate,
  formatIstDateTime,
  formatRupees,
} from '@/src/libs/library';
import { Banner, Pill } from '@/components/ui/Primitives';
import { CenteredLoader, EmptyState, ErrorState } from '@/components/ui/Feedback';
import { LibraryHeader } from '@/components/library/LibraryHeader';
import RequireLibraryAccess from '@/components/library/RequireLibraryAccess';
import type { LibraryFine } from '@/src/types/library';

export default function MyFinesScreen() {
  return (
    <RequireLibraryAccess>
      <MyFinesScreenContent />
    </RequireLibraryAccess>
  );
}

function MyFinesScreenContent() {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const params = useLocalSearchParams<{ loanId?: string }>();
  const highlightLoanId = typeof params.loanId === 'string' ? params.loanId : '';

  const query = useMyFines();
  const data = query.data;

  const { pending, settled } = useMemo(() => {
    const items = data?.items ?? [];
    return {
      pending: items.filter((fine) => fine.status === 'Pending'),
      settled: items.filter((fine) => fine.status !== 'Pending'),
    };
  }, [data]);

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/library');
  };

  const renderFine = (fine: LibraryFine) => {
    const highlighted = !!highlightLoanId && fine.loanId === highlightLoanId;
    return (
      <View
        key={fine.id}
        style={{
          marginHorizontal: 16,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: highlighted ? '#2563EB' : '#F3F4F6',
          backgroundColor: '#FFFFFF',
          padding: 14,
        }}
      >
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-2">
            <Text className="text-[15px] font-semibold text-gray-900">
              {fine.loan.copy.book.title}
            </Text>
            <Text className="text-xs text-gray-500 mt-0.5">
              Accession {fine.loan.copy.accessionNumber} · due{' '}
              {formatCalendarDate(fine.loan.dueDate)}
            </Text>
          </View>
          <View className="items-end">
            <Text
              className="text-base font-bold"
              style={{ color: fine.status === 'Pending' ? '#DC2626' : '#111827' }}
            >
              {formatRupees(fine.amount)}
            </Text>
            <View className="mt-1">
              <Pill label={fine.reason} color={fineStatusTone(fine.status)} />
            </View>
          </View>
        </View>
        <Text className="text-xs text-gray-400 mt-2">
          Added {formatIstDateTime(fine.createdAt)}
        </Text>
        {fine.status !== 'Pending' ? (
          <Text className="text-xs text-gray-500 mt-1">
            {fine.status} · {formatIstDateTime(fine.settledAt)}
            {fine.settledBy?.details?.name
              ? ` by ${fine.settledBy.details.name}`
              : ''}
          </Text>
        ) : null}
        {fine.note ? (
          <Text className="text-sm text-gray-600 mt-2">Note: {fine.note}</Text>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <LibraryHeader
        title="Library fines"
        subtitle="Outstanding dues and your fine history."
        onBack={back}
      />
      <View className="mx-4 mb-3">
        <Banner tone="info" title="Cash only — pay at the library">
          Library fines are collected in cash at the librarian desk. There is
          no online payment; the librarian marks a fine paid when cash is
          received.
        </Banner>
      </View>

      {query.isLoading ? (
        <CenteredLoader label="Loading your fines…" />
      ) : query.isError ? (
        <ErrorState
          title="Couldn't load your fines"
          subtitle={friendlyErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
              tintColor="#2563EB"
            />
          }
        >
          <View className="flex-row mx-4 mb-3" style={{ gap: 10 }}>
            <View className="flex-1 rounded-2xl border border-gray-100 bg-white px-4 py-3">
              <Text className="text-xs text-gray-500">Total due</Text>
              <Text className="text-xl font-bold text-gray-900 mt-1">
                {formatRupees(data?.totalDue ?? 0)}
              </Text>
              <Text className="text-xs text-gray-400 mt-0.5">
                {pending.length} pending {pending.length === 1 ? 'fine' : 'fines'}
              </Text>
            </View>
            <View className="flex-1 rounded-2xl border border-gray-100 bg-white px-4 py-3">
              <Text className="text-xs text-gray-500">Settled</Text>
              <Text className="text-xl font-bold text-gray-900 mt-1">
                {settled.length}
              </Text>
              <Text className="text-xs text-gray-400 mt-0.5">Paid or waived</Text>
            </View>
          </View>

          {pending.length === 0 && settled.length === 0 ? (
            <EmptyState
              icon="check-circle"
              title="No library fines"
              subtitle="You have no fines on record."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {pending.length > 0 ? (
                <>
                  <Text className="text-base font-semibold text-gray-900 px-4 mt-2">
                    Pending
                  </Text>
                  {pending.map(renderFine)}
                </>
              ) : null}
              {settled.length > 0 ? (
                <>
                  <Text className="text-base font-semibold text-gray-900 px-4 mt-3">
                    History
                  </Text>
                  {settled.map(renderFine)}
                </>
              ) : null}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
