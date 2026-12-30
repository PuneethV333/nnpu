import React, { useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import RequireInventoryAccess from '@/components/inventory/RequireInventoryAccess';
import {
  InventoryHeader,
  useInventoryBack,
} from '@/components/inventory/InventoryHeader';
import { WriteOffDecisionSheet } from '@/components/inventory/WriteOffDecisionSheet';
import { AddInventoryFineSheet } from '@/components/inventory/AddInventoryFineSheet';
import {
  Banner,
  Card,
  Pill,
  PillTabs,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import { useAuth } from '@/src/hooks/useAuth';
import { useWriteOffRequests } from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import {
  formatStudentSection,
  inventoryFineStatusTone,
} from '@/src/libs/inventory';
import { formatIstDateTime, formatRupees } from '@/src/libs/library';
import type {
  InventoryWriteOffRequest,
  InventoryWriteOffRequestStatus,
} from '@/src/types/inventory';

type StatusFilter = 'All' | InventoryWriteOffRequestStatus;

const STATUS_COLOR: Record<InventoryWriteOffRequestStatus, string> = {
  Pending: '#D97706',
  Approved: '#16A34A',
  Rejected: '#DC2626',
};

export default function InventoryWriteOffRequestsScreen() {
  return (
    <RequireInventoryAccess>
      <InventoryWriteOffRequestsContent />
    </RequireInventoryAccess>
  );
}

function InventoryWriteOffRequestsContent() {
  const back = useInventoryBack();
  const tabBarClearance = useTabBarClearance();
  const { user } = useAuth();
  const [filter, setFilter] = useState<StatusFilter>('Pending');
  const params = useMemo(
    () => (filter === 'All' ? {} : { status: filter }),
    [filter],
  );
  const query = useWriteOffRequests(params);
  const requests = query.data ?? [];
  const [notice, setNotice] = useState<string | null>(null);
  const [decision, setDecision] = useState<{
    request: InventoryWriteOffRequest;
    mode: 'approve' | 'reject';
  } | null>(null);
  const [addFineRequest, setAddFineRequest] =
    useState<InventoryWriteOffRequest | null>(null);

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title="Write-off requests"
        subtitle="Approve or reject broken/lost item reports"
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

        <View className="mb-3">
          <PillTabs
            options={[
              { value: 'Pending', label: 'Pending' },
              { value: 'Approved', label: 'Approved' },
              { value: 'Rejected', label: 'Rejected' },
              { value: 'All', label: 'All' },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </View>

        {query.isLoading ? (
          <CenteredLoader label="Loading write-off requests…" />
        ) : query.isError ? (
          <ErrorState
            title="Couldn't load write-off requests"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : requests.length === 0 ? (
          <EmptyState
            icon="check"
            title={
              filter === 'Pending'
                ? 'No pending write-off requests'
                : 'No write-off requests'
            }
            subtitle="Requests submitted by lab in-charges will appear here."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {requests.map((request) => {
              const ownRequest = request.requestedBy.id === user?.id;
              const hasActiveFine = request.fines.some(
                (fine) => fine.status !== 'Waived',
              );
              return (
                <Card key={request.id} className="p-4">
                  <View className="flex-row items-start justify-between">
                    <View className="flex-1 pr-2">
                      <Text className="text-sm font-semibold text-gray-900">
                        {request.quantity} {request.item.unit} of{' '}
                        {request.item.name}
                      </Text>
                      <Text className="mt-0.5 text-xs text-gray-500">
                        {request.location.name} ({request.location.type}) ·
                        Reported by {request.requestedBy.name ?? 'Unknown'}
                      </Text>
                    </View>
                    <Pill
                      label={request.status}
                      color={STATUS_COLOR[request.status]}
                    />
                  </View>
                  <Text className="mt-2 text-sm text-gray-700">
                    {request.reason}
                  </Text>
                  {request.proposedFine && request.fines.length === 0 ? (
                    <Text className="mt-2 text-xs text-gray-500">
                      Proposed fine:{' '}
                      {request.proposedFine.student.name ?? 'Unnamed student'} ·{' '}
                      {formatStudentSection(request.proposedFine.student.section)}{' '}
                      · {formatRupees(request.proposedFine.amount)}
                    </Text>
                  ) : null}
                  {request.decidedBy ? (
                    <Text className="mt-2 text-xs text-gray-500">
                      {request.status} by{' '}
                      {request.decidedBy.name ?? 'Unknown'}
                      {request.decidedAt
                        ? ` on ${formatIstDateTime(request.decidedAt)}`
                        : ''}
                      {request.decisionNote
                        ? ` — ${request.decisionNote}`
                        : ''}
                    </Text>
                  ) : null}
                  {request.fines.length > 0 ? (
                    <View
                      className="mt-3 pt-2 border-t border-gray-100"
                      style={{ gap: 6 }}
                    >
                      {request.fines.map((fine) => (
                        <View
                          key={fine.id}
                          className="flex-row items-start justify-between"
                          style={{ gap: 8 }}
                        >
                          <View className="flex-1">
                            <Text className="text-xs text-gray-700">
                              {fine.student.name ?? 'Unnamed student'} ·{' '}
                              {formatStudentSection(fine.student.section)} ·{' '}
                              {formatRupees(fine.amount)}
                            </Text>
                            <Text className="text-[11px] text-gray-400 mt-0.5">
                              Added {formatIstDateTime(fine.createdAt)}
                            </Text>
                          </View>
                          <Pill
                            label={fine.status}
                            color={inventoryFineStatusTone[fine.status]}
                          />
                        </View>
                      ))}
                    </View>
                  ) : null}
                  {request.status === 'Approved' && !hasActiveFine ? (
                    <View className="mt-3">
                      <PrimaryButton
                        label="Fine a student"
                        tone="neutral"
                        icon="plus"
                        onPress={() => setAddFineRequest(request)}
                      />
                    </View>
                  ) : null}
                  {request.status === 'Pending' ? (
                    ownRequest ? (
                      <Text className="mt-3 text-xs text-gray-500">
                        You cannot decide your own request.
                      </Text>
                    ) : (
                      <View className="mt-3 flex-row" style={{ gap: 8 }}>
                        <View className="flex-1">
                          <PrimaryButton
                            label="Reject"
                            tone="red"
                            onPress={() =>
                              setDecision({ request, mode: 'reject' })
                            }
                          />
                        </View>
                        <View className="flex-1">
                          <PrimaryButton
                            label={
                              request.proposedFine
                                ? 'Approve & create fine'
                                : 'Approve'
                            }
                            onPress={() =>
                              setDecision({ request, mode: 'approve' })
                            }
                          />
                        </View>
                      </View>
                    )
                  ) : null}
                </Card>
              );
            })}
          </View>
        )}
      </ScrollView>

      {decision ? (
        <WriteOffDecisionSheet
          key={`${decision.request.id}-${decision.mode}`}
          request={decision.request}
          mode={decision.mode}
          onClose={() => setDecision(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}

      {addFineRequest ? (
        <AddInventoryFineSheet
          request={addFineRequest}
          onClose={() => setAddFineRequest(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
    </SafeAreaView>
  );
}
