import React, { useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import RequireInventoryAccess from '@/components/inventory/RequireInventoryAccess';
import {
  InventoryHeader,
  useInventoryBack,
} from '@/components/inventory/InventoryHeader';
import { InventoryTransactionCard } from '@/components/inventory/InventoryTransactionCard';
import { ReturnSheet } from '@/components/inventory/InventoryTransactionSheets';
import { Banner } from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import { useOutstandingIssues } from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import type { InventoryTransaction } from '@/src/types/inventory';

export default function InventoryOutstandingScreen() {
  return (
    <RequireInventoryAccess>
      <InventoryOutstandingContent />
    </RequireInventoryAccess>
  );
}

function InventoryOutstandingContent() {
  const back = useInventoryBack();
  const tabBarClearance = useTabBarClearance();
  const query = useOutstandingIssues(true);
  const issues = useMemo(() => query.data ?? [], [query.data]);
  const [returning, setReturning] = useState<InventoryTransaction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title="Outstanding issues"
        subtitle="Issued items not yet fully returned."
        onBack={back}
      />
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
        {notice ? (
          <View className="mx-4 mb-3">
            <Banner tone="success" title="Done">
              {notice}
            </Banner>
          </View>
        ) : null}
        {query.isLoading ? (
          <CenteredLoader label="Loading outstanding issues…" />
        ) : query.isError ? (
          <ErrorState
            title="Couldn't load outstanding issues"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : issues.length === 0 ? (
          <EmptyState
            icon="check-circle"
            title="Nothing is outstanding"
            subtitle="Issued items appear here until they are returned."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {issues.map((issue) => (
              <InventoryTransactionCard
                key={issue.id}
                tx={issue}
                onReturn={(tx) => setReturning(tx)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {returning ? (
        <ReturnSheet
          issue={returning}
          onClose={() => setReturning(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
    </SafeAreaView>
  );
}
