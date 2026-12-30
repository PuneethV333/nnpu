import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import RequireInventoryAccess from '@/components/inventory/RequireInventoryAccess';
import {
  InventoryHeader,
  useInventoryBack,
} from '@/components/inventory/InventoryHeader';
import {
  Banner,
  BottomSheet,
  Card,
  FieldLabel,
  Pill,
  PillTabs,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import {
  useInventoryFines,
  usePayInventoryFine,
  useWaiveInventoryFine,
} from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import {
  formatStudentSection,
  inventoryFineStatusTone,
} from '@/src/libs/inventory';
import { formatIstDateTime, formatRupees } from '@/src/libs/library';
import type {
  InventoryFineStatus,
  InventoryStaffFine,
} from '@/src/types/inventory';

type StatusFilter = InventoryFineStatus | 'All';

export default function InventoryFinesScreen() {
  return (
    <RequireInventoryAccess>
      <InventoryFinesContent />
    </RequireInventoryAccess>
  );
}

function InventoryFinesContent() {
  const back = useInventoryBack();
  const tabBarClearance = useTabBarClearance();
  const [status, setStatus] = useState<StatusFilter>('Pending');
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [waiving, setWaiving] = useState<InventoryStaffFine | null>(null);
  const [waiveNote, setWaiveNote] = useState('');
  const [waiveError, setWaiveError] = useState<string | null>(null);

  const params = useMemo(
    () => (status === 'All' ? {} : { status }),
    [status],
  );
  const query = useInventoryFines(params);
  const fines = query.data?.items ?? [];
  const totalDue = query.data?.totalDue ?? 0;
  const payMutation = usePayInventoryFine();
  const waiveMutation = useWaiveInventoryFine();

  const confirmPay = (fine: InventoryStaffFine) => {
    setActionError(null);
    setNotice(null);
    Alert.alert(
      'Mark fine as paid',
      `Confirm cash received: ${formatRupees(fine.amount)} from ${
        fine.student.name ?? 'this student'
      } for ${fine.writeOffRequest.quantity} ${
        fine.writeOffRequest.item.unit
      } of ${fine.writeOffRequest.item.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark as paid',
          onPress: () => {
            setPayingId(fine.id);
            payMutation.mutate(
              { id: fine.id },
              {
                onSuccess: (settled) => {
                  setNotice(
                    `Recorded cash payment of ${formatRupees(
                      settled.amount,
                    )} from ${settled.student.name ?? 'student'}.`,
                  );
                },
                onError: (err) => setActionError(friendlyErrorMessage(err)),
                onSettled: () => setPayingId(null),
              },
            );
          },
        },
      ],
    );
  };

  const openWaive = (fine: InventoryStaffFine) => {
    setActionError(null);
    setNotice(null);
    setWaiveNote('');
    setWaiveError(null);
    setWaiving(fine);
  };

  const submitWaive = () => {
    if (!waiving) return;
    setWaiveError(null);
    const note = waiveNote.trim();
    if (!note) {
      setWaiveError('A note is required to waive a fine.');
      return;
    }
    waiveMutation.mutate(
      { id: waiving.id, body: { note } },
      {
        onSuccess: (settled) => {
          setWaiving(null);
          setNotice(
            `Waived ${formatRupees(settled.amount)} fine for ${
              settled.student.name ?? 'student'
            }.`,
          );
        },
        onError: (err) => setWaiveError(friendlyErrorMessage(err)),
      },
    );
  };

  const busy = payMutation.isPending || waiveMutation.isPending;

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title="Inventory fines"
        subtitle="Cash is collected at the counter. Mark a fine paid when cash is received, or waive it with a required note."
        onBack={back}
      />

      <View className="mx-4 mb-2 rounded-2xl border border-gray-100 bg-white px-4 py-3 flex-row items-center justify-between">
        <View>
          <Text className="text-xs text-gray-500">Total pending due</Text>
          <Text className="text-xl font-bold text-gray-900 mt-0.5">
            {formatRupees(totalDue)}
          </Text>
        </View>
        <Text className="text-xs text-gray-400">
          {fines.length} in this view
        </Text>
      </View>

      <View className="mb-2">
        <PillTabs<StatusFilter>
          options={[
            { value: 'Pending', label: 'Pending' },
            { value: 'Paid', label: 'Paid' },
            { value: 'Waived', label: 'Waived' },
            { value: 'All', label: 'All' },
          ]}
          value={status}
          onChange={setStatus}
        />
      </View>

      {notice ? (
        <View className="mx-4 mb-2">
          <Banner tone="success" title="Done">
            {notice}
          </Banner>
        </View>
      ) : null}
      {actionError ? (
        <View className="mx-4 mb-2">
          <Banner tone="danger" title="Action failed">
            {actionError}
          </Banner>
        </View>
      ) : null}

      {query.isLoading ? (
        <CenteredLoader label="Loading inventory fines…" />
      ) : query.isError ? (
        <ErrorState
          title="Couldn't load inventory fines"
          subtitle={friendlyErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
              tintColor="#2563EB"
            />
          }
        >
          {fines.length === 0 ? (
            <EmptyState
              icon="credit-card"
              title="No fines in this view"
              subtitle="Try another status filter."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {fines.map((fine) => (
                <Card key={fine.id} className="p-4">
                  <View className="flex-row items-start justify-between">
                    <View className="flex-1 pr-2">
                      <Text className="text-[15px] font-semibold text-gray-900">
                        {fine.student.name ?? 'Unnamed student'}
                      </Text>
                      <Text className="text-xs text-gray-500 mt-0.5">
                        {fine.student.authId ?? 'No admission ID'} ·{' '}
                        {formatStudentSection(fine.student.section)}
                      </Text>
                    </View>
                    <Pill
                      label={fine.status}
                      color={inventoryFineStatusTone[fine.status]}
                    />
                  </View>

                  <Text className="text-sm font-medium text-gray-900 mt-3">
                    {fine.writeOffRequest.quantity}{' '}
                    {fine.writeOffRequest.item.unit} of{' '}
                    {fine.writeOffRequest.item.name}
                  </Text>
                  <Text className="text-xs text-gray-500 mt-0.5">
                    {fine.writeOffRequest.location.name} ·{' '}
                    {fine.writeOffRequest.reason}
                  </Text>

                  <View
                    className="flex-row flex-wrap mt-2"
                    style={{ gap: 12 }}
                  >
                    <Text className="text-sm font-bold text-gray-900">
                      {formatRupees(fine.amount)}
                    </Text>
                  </View>

                  <Text className="text-xs text-gray-400 mt-2">
                    Recorded {formatIstDateTime(fine.createdAt)}
                    {fine.settledAt
                      ? ` · settled ${formatIstDateTime(fine.settledAt)}${
                          fine.settledBy?.name
                            ? ` by ${fine.settledBy.name}`
                            : ''
                        }`
                      : ''}
                  </Text>
                  {fine.note ? (
                    <Text className="text-sm text-gray-600 mt-2">
                      Note: {fine.note}
                    </Text>
                  ) : null}

                  {fine.status === 'Pending' ? (
                    <View className="flex-row mt-3" style={{ gap: 8 }}>
                      <View className="flex-1">
                        <PrimaryButton
                          label="Mark as paid (cash received)"
                          onPress={() => confirmPay(fine)}
                          loading={
                            payMutation.isPending && payingId === fine.id
                          }
                          disabled={busy}
                        />
                      </View>
                      <Pressable
                        onPress={() => openWaive(fine)}
                        disabled={busy}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: busy }}
                        style={({ pressed }) => ({
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: '#E5E7EB',
                          backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
                          paddingHorizontal: 12,
                          paddingVertical: 12,
                          justifyContent: 'center',
                          opacity: busy ? 0.4 : 1,
                        })}
                      >
                        <Text className="text-sm font-semibold text-gray-700">
                          Waive
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </Card>
              ))}
            </View>
          )}
        </ScrollView>
      )}

      {waiving ? (
        <BottomSheet
          title="Waive fine"
          subtitle={`${formatRupees(waiving.amount)} · ${
            waiving.student.name ?? 'Student'
          }`}
          onClose={() => {
            if (!waiveMutation.isPending) setWaiving(null);
          }}
        >
          {waiveError ? (
            <View className="mb-3">
              <Banner tone="danger" title="Couldn't waive this fine">
                {waiveError}
              </Banner>
            </View>
          ) : null}
          <FieldLabel>Reason for waiving</FieldLabel>
          <TextInput
            value={waiveNote}
            onChangeText={setWaiveNote}
            placeholder="Required — e.g. approved by principal"
            placeholderTextColor="#9CA3AF"
            multiline
            editable={!waiveMutation.isPending}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[15px] text-gray-900 mb-1"
            style={{ minHeight: 90, textAlignVertical: 'top' }}
          />
          <Text className="text-xs text-gray-400 mb-4">
            A note is required and is stored with the fine.
          </Text>
          <PrimaryButton
            label="Waive fine"
            tone="red"
            onPress={submitWaive}
            loading={waiveMutation.isPending}
            disabled={waiveMutation.isPending}
          />
        </BottomSheet>
      ) : null}
    </SafeAreaView>
  );
}
