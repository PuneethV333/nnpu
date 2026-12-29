import React, { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMyLoans } from '@/src/hooks/useLibrary';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import {
  formatCalendarDate,
  formatIstDateTime,
  formatRupees,
} from '@/src/libs/library';
import { Pill, PillTabs } from '@/components/ui/Primitives';
import { CenteredLoader, EmptyState, ErrorState } from '@/components/ui/Feedback';
import { LibraryHeader } from '@/components/library/LibraryHeader';
import RequireLibraryAccess from '@/components/library/RequireLibraryAccess';

type Tab = 'active' | 'past';

export default function MyBooksScreen() {
  return (
    <RequireLibraryAccess>
      <MyBooksScreenContent />
    </RequireLibraryAccess>
  );
}

function MyBooksScreenContent() {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const params = useLocalSearchParams<{ loanId?: string }>();
  const highlightLoanId = typeof params.loanId === 'string' ? params.loanId : '';
  const [tab, setTab] = useState<Tab>('active');

  const query = useMyLoans({ active: tab === 'active' });
  const loans = query.data ?? [];

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/library');
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <LibraryHeader
        title="My books"
        subtitle="Currently issued books, due dates, accrued fines and history."
        onBack={back}
      />
      <View className="mb-2">
        <PillTabs<Tab>
          options={[
            { value: 'active', label: 'Currently borrowed' },
            { value: 'past', label: 'Past loans' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>

      {query.isLoading ? (
        <CenteredLoader label="Loading your books…" />
      ) : query.isError ? (
        <ErrorState
          title="Couldn't load your books"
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
          {loans.length === 0 ? (
            <EmptyState
              icon={tab === 'active' ? 'book-open' : 'clock'}
              title={
                tab === 'active'
                  ? 'No books borrowed right now'
                  : 'No past loans yet'
              }
              subtitle={
                tab === 'active'
                  ? 'Books issued to you by the library will appear here.'
                  : 'Returned books will appear here as your borrowing history.'
              }
            />
          ) : (
            <View style={{ gap: 10 }}>
              {loans.map((loan) => {
                const highlighted = highlightLoanId === loan.id;
                return (
                  <View
                    key={loan.id}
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
                          {loan.copy.book.title}
                        </Text>
                        <Text className="text-sm text-gray-600 mt-0.5">
                          {loan.copy.book.authors.join(', ')}
                        </Text>
                        <Text className="text-xs text-gray-400 mt-0.5">
                          Accession {loan.copy.accessionNumber}
                        </Text>
                      </View>
                      {loan.returnedAt ? (
                        <Pill label="Returned" color="#6B7280" />
                      ) : loan.isOverdue ? (
                        <Pill
                          label={`Overdue ${loan.daysOverdue}d`}
                          color="#DC2626"
                        />
                      ) : (
                        <Pill label="Issued" color="#2563EB" />
                      )}
                    </View>

                    <View className="flex-row flex-wrap mt-3" style={{ gap: 16 }}>
                      <View>
                        <Text className="text-[11px] text-gray-400">Due date</Text>
                        <Text className="text-sm font-semibold text-gray-900 mt-0.5">
                          {formatCalendarDate(loan.dueDate)}
                        </Text>
                      </View>
                      <View>
                        <Text className="text-[11px] text-gray-400">Issued</Text>
                        <Text className="text-sm text-gray-700 mt-0.5">
                          {formatIstDateTime(loan.issuedAt)}
                        </Text>
                      </View>
                      {loan.returnedAt ? (
                        <View>
                          <Text className="text-[11px] text-gray-400">Returned</Text>
                          <Text className="text-sm text-gray-700 mt-0.5">
                            {formatIstDateTime(loan.returnedAt)}
                          </Text>
                        </View>
                      ) : (
                        <View>
                          <Text className="text-[11px] text-gray-400">
                            Accrued fine
                          </Text>
                          <Text
                            className="text-sm font-semibold mt-0.5"
                            style={{
                              color:
                                loan.accruedFine > 0 ? '#DC2626' : '#111827',
                            }}
                          >
                            {formatRupees(loan.accruedFine)}
                          </Text>
                        </View>
                      )}
                    </View>

                    {loan.renewCount > 0 ? (
                      <Text className="text-xs text-gray-400 mt-2">
                        Renewed {loan.renewCount}
                        {loan.renewCount === 1 ? ' time' : ' times'}
                      </Text>
                    ) : null}

                    {!loan.returnedAt && loan.accruedFine > 0 ? (
                      <Text className="text-xs text-gray-500 mt-2">
                        Fines are recorded when the book is returned. Pay in
                        cash at the library counter.
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
