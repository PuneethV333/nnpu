import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useRouter } from 'expo-router';
import { InventoryHeader } from '@/components/inventory/InventoryHeader';
import { WriteOffRequestSheet } from '@/components/inventory/WriteOffRequestSheet';
import {
  Banner,
  Card,
  Pill,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import { useAuth } from '@/src/hooks/useAuth';
import {
  useMyLabs,
  useMyWriteOffRequests,
} from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { formatStudentSection } from '@/src/libs/inventory';
import { formatRupees } from '@/src/libs/library';
import type {
  InventoryInChargeRoom,
  InventoryInChargeRoomItem,
  InventoryWriteOffRequestStatus,
} from '@/src/types/inventory';

const STATUS_COLOR: Record<InventoryWriteOffRequestStatus, string> = {
  Pending: '#D97706',
  Approved: '#16A34A',
  Rejected: '#DC2626',
};

export default function MyLabsScreen() {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const { user, role, isLoading } = useAuth();
  const allowed = role === 'Teacher' && user?.isInCharge === true;
  const labsQuery = useMyLabs(allowed);
  const requestsQuery = useMyWriteOffRequests(allowed);
  const [notice, setNotice] = useState<string | null>(null);
  const [target, setTarget] = useState<{
    room: InventoryInChargeRoom;
    item: InventoryInChargeRoomItem;
  } | null>(null);

  const labs = useMemo(() => labsQuery.data ?? [], [labsQuery.data]);
  const requests = useMemo(
    () => requestsQuery.data ?? [],
    [requestsQuery.data],
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  };

  if (isLoading || !user || !role) {
    return (
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <InventoryHeader title="My Labs" onBack={goBack} />
        <CenteredLoader label="Loading your labs…" />
      </SafeAreaView>
    );
  }
  if (!allowed) return <Redirect href="/home" />;

  const refreshing = labsQuery.isRefetching || requestsQuery.isRefetching;
  const pendingCount = requests.filter((r) => r.status === 'Pending').length;

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title="My Labs"
        subtitle="Rooms you are in charge of"
        onBack={goBack}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void labsQuery.refetch();
              void requestsQuery.refetch();
            }}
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

        <View className="mx-4 mb-4 flex-row" style={{ gap: 10 }}>
          <View className="flex-1 rounded-2xl border border-gray-100 bg-white p-4">
            <Text className="text-xs text-gray-500">Labs assigned</Text>
            <Text className="mt-1 text-2xl font-bold text-gray-900">
              {labs.length}
            </Text>
          </View>
          <View className="flex-1 rounded-2xl border border-gray-100 bg-white p-4">
            <Text className="text-xs text-gray-500">Pending requests</Text>
            <Text className="mt-1 text-2xl font-bold text-gray-900">
              {pendingCount}
            </Text>
          </View>
        </View>

        <Text className="mx-4 mb-2 text-base font-semibold text-gray-900">
          Rooms
        </Text>
        {labsQuery.isLoading ? (
          <CenteredLoader label="Loading your labs…" />
        ) : labsQuery.isError ? (
          <ErrorState
            title="Couldn't load your labs"
            subtitle={friendlyErrorMessage(labsQuery.error)}
            onRetry={() => void labsQuery.refetch()}
          />
        ) : labs.length === 0 ? (
          <EmptyState
            icon="package"
            title="No labs assigned"
            subtitle="An admin has not put you in charge of any room yet."
          />
        ) : (
          <View style={{ gap: 12 }}>
            {labs.map((room) => (
              <Card key={room.id} className="p-4">
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-2">
                    <Text className="text-[15px] font-semibold text-gray-900">
                      {room.name}
                    </Text>
                    <Text className="mt-0.5 text-xs text-gray-500">
                      {room.type} · {room.itemCount} item
                      {room.itemCount === 1 ? '' : 's'} · {room.totalUnits} unit
                      {room.totalUnits === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <Pill
                    label={room.isActive ? 'Active' : 'Inactive'}
                    color={room.isActive ? '#16A34A' : '#6B7280'}
                  />
                </View>
                {room.items.length === 0 ? (
                  <Text className="mt-3 text-sm text-gray-500">
                    Nothing is currently held in this room.
                  </Text>
                ) : (
                  <View className="mt-3" style={{ gap: 10 }}>
                    {room.items.map((item) => (
                      <View
                        key={`${room.id}-${item.itemId}`}
                        className="rounded-xl border border-gray-100 p-3"
                      >
                        <View className="flex-row items-center justify-between">
                          <Text className="flex-1 pr-2 text-sm font-semibold text-gray-900">
                            {item.name}
                          </Text>
                          <Text className="text-sm font-semibold text-gray-900">
                            {item.quantity} {item.unit}
                          </Text>
                        </View>
                        <View className="mt-2">
                          <PrimaryButton
                            label="Report broken / lost"
                            icon="alert-triangle"
                            tone="neutral"
                            onPress={() => setTarget({ room, item })}
                          />
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </Card>
            ))}
          </View>
        )}

        <Text className="mx-4 mb-2 mt-5 text-base font-semibold text-gray-900">
          My requests
        </Text>
        {requestsQuery.isLoading ? (
          <CenteredLoader label="Loading your requests…" />
        ) : requestsQuery.isError ? (
          <ErrorState
            title="Couldn't load your requests"
            subtitle={friendlyErrorMessage(requestsQuery.error)}
            onRetry={() => void requestsQuery.refetch()}
          />
        ) : requests.length === 0 ? (
          <EmptyState
            icon="clipboard"
            title="No write-off requests yet"
            subtitle="Reports you submit for your rooms will appear here."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {requests.map((request) => (
              <Card key={request.id} className="p-4">
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-2">
                    <Text className="text-sm font-semibold text-gray-900">
                      {request.quantity} {request.item.unit} of{' '}
                      {request.item.name}
                    </Text>
                    <Text className="mt-0.5 text-xs text-gray-500">
                      {request.location.name} ·{' '}
                      {request.createdAt.toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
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
                {request.proposedFine ? (
                  <Text className="mt-2 text-xs text-gray-500">
                    Proposed fine:{' '}
                    {request.proposedFine.student.name ?? 'Unnamed student'} ·{' '}
                    {formatStudentSection(request.proposedFine.student.section)} ·{' '}
                    {formatRupees(request.proposedFine.amount)}
                  </Text>
                ) : null}
                {request.decisionNote ? (
                  <View className="mt-2 rounded-lg bg-gray-50 p-2">
                    <Text className="text-xs text-gray-600">
                      Decision note: {request.decisionNote}
                    </Text>
                  </View>
                ) : null}
              </Card>
            ))}
          </View>
        )}
      </ScrollView>

      {target ? (
        <WriteOffRequestSheet
          room={target.room}
          item={target.item}
          onClose={() => setTarget(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
    </SafeAreaView>
  );
}
