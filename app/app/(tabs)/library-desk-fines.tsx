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
import { useAuth } from '@/src/hooks/useAuth';
import { useFines, usePayFine, useWaiveFine } from '@/src/hooks/useLibrary';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import {
  fineStatusTone,
  formatCalendarDate,
  formatIstDateTime,
  formatRupees,
} from '@/src/libs/library';
import {
  Banner,
  BottomSheet,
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
import RequireLibraryStaff from '@/components/library/RequireLibraryStaff';
import {
  LibraryHeader,
  useLibraryBack,
} from '@/components/library/LibraryHeader';
import type { FineReason, FineStatus, LibraryFine } from '@/src/types/library';

type StatusFilter = FineStatus | 'All';
type ReasonFilter = FineReason | 'All';

const REASONS: FineReason[] = ['Overdue', 'Damage', 'Lost'];

export default function DeskFinesScreen() {
  const back = useLibraryBack();
  const tabBarClearance = useTabBarClearance();
  const { user, role } = useAuth();
  const isAdmin = role === 'Admin';

  const [status, setStatus] = useState<StatusFilter>('Pending');
  const [reason, setReason] = useState<ReasonFilter>('All');
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const params = useMemo(
    () => ({
      ...(status !== 'All' ? { status } : {}),
      ...(reason !== 'All' ? { reason } : {}),
    }),
    [status, reason],
  );

  const query = useFines(params);
  const fines = query.data?.items ?? [];
  const totalDue = query.data?.totalDue ?? 0;

  const [waiving, setWaiving] = useState<LibraryFine | null>(null);
  const [waiveNote, setWaiveNote] = useState('');
  const [waiveError, setWaiveError] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);

  const payMutation = usePayFine();
  const waiveMutation = useWaiveFine();

  const isOwnFine = (fine: LibraryFine) =>
    fine.user.id === user?.id && !isAdmin;

  const confirmPay = (fine: LibraryFine) => {
    setActionError(null);
    setNotice(null);
    Alert.alert(
      'Mark fine as paid',
      `Confirm cash received: ${formatRupees(fine.amount)} from ${
        fine.user.details?.name ?? 'this borrower'
      } for "${fine.loan.copy.book.title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark as paid',
          onPress: () => {
            setPayingId(fine.id);
            payMutation.mutate(
              { fineId: fine.id },
              {
                onSuccess: (settled) => {
                  setNotice(
                    `Recorded cash payment of ${formatRupees(
                      settled.amount,
                    )} from ${
                      settled.user.details?.name ?? 'borrower'
                    }.`,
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

  const openWaive = (fine: LibraryFine) => {
    setWaiveNote('');
    setWaiveError(null);
    setWaiving(fine);
  };

  const submitWaive = () => {
    if (!waiving) return;
    setWaiveError(null);
    const note = waiveNote.trim();
    if (!note) {
      setWaiveError('A reason is required to waive a fine.');
      return;
    }
    waiveMutation.mutate(
      { fineId: waiving.id, note },
      {
        onSuccess: (fine) => {
          setWaiving(null);
          setActionError(null);
          setNotice(
            `Waived ${formatRupees(fine.amount)} fine for ${
              fine.user.details?.name ?? 'borrower'
            }.`,
          );
        },
        onError: (err) => setWaiveError(friendlyErrorMessage(err)),
      },
    );
  };

  return (
    <RequireLibraryStaff>
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <LibraryHeader
          title="Fines desk"
          subtitle="Cash is collected at the counter. Mark a fine paid when cash is received, or waive it with a required reason."
          onBack={back}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 8 }}
        >
          {(['All', ...REASONS] as ReasonFilter[]).map((option) => {
            const active = reason === option;
            return (
              <Pressable
                key={option}
                onPress={() => setReason(option)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => ({
                  borderRadius: 9999,
                  borderWidth: 1,
                  borderColor: active ? '#D97706' : '#E5E7EB',
                  backgroundColor: active
                    ? '#D97706'
                    : pressed
                      ? '#E5E7EB'
                      : '#FFFFFF',
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                })}
              >
                <Text
                  className="text-xs font-semibold"
                  style={{ color: active ? '#FFFFFF' : '#374151' }}
                >
                  {option === 'All' ? 'All reasons' : option}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View className="mx-4 mb-2 rounded-2xl border border-gray-100 bg-white px-4 py-3 flex-row items-center justify-between">
          <View>
            <Text className="text-xs text-gray-500">Total pending due</Text>
            <Text className="text-xl font-bold text-gray-900 mt-0.5">
              {formatRupees(totalDue)}
            </Text>
          </View>
          <Text className="text-xs text-gray-400">All pending library fines</Text>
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
          <CenteredLoader label="Loading fines…" />
        ) : query.isError ? (
          <ErrorState
            title="Couldn't load fines"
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
                subtitle="Try another status or reason filter."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {fines.map((fine) => {
                  const blocked = isOwnFine(fine);
                  return (
                    <View
                      key={fine.id}
                      style={{
                        marginHorizontal: 16,
                        borderRadius: 16,
                        borderWidth: 1,
                        borderColor: '#F3F4F6',
                        backgroundColor: '#FFFFFF',
                        padding: 14,
                      }}
                    >
                      <View className="flex-row items-start justify-between">
                        <View className="flex-1 pr-2">
                          <Text className="text-[15px] font-semibold text-gray-900">
                            {fine.user.details?.name ?? 'Unnamed borrower'}
                          </Text>
                          <Text className="text-xs text-gray-500">
                            {fine.user.role}
                            {fine.user.details?.email
                              ? ` · ${fine.user.details.email}`
                              : ''}
                          </Text>
                        </View>
                        <Pill
                          label={fine.status}
                          color={fineStatusTone(fine.status)}
                        />
                      </View>

                      <Text className="text-sm font-medium text-gray-900 mt-3">
                        {fine.loan.copy.book.title}
                      </Text>
                      <Text className="text-xs text-gray-500 mt-0.5">
                        {fine.loan.copy.accessionNumber} · due{' '}
                        {formatCalendarDate(fine.loan.dueDate)}
                      </Text>

                      <View className="flex-row flex-wrap mt-2" style={{ gap: 12 }}>
                        <Text className="text-sm font-bold text-gray-900">
                          {formatRupees(fine.amount)}
                        </Text>
                        <Text className="text-xs text-gray-600 self-center">
                          {fine.reason}
                        </Text>
                      </View>

                      <Text className="text-xs text-gray-400 mt-2">
                        Recorded {formatIstDateTime(fine.createdAt)}
                        {fine.settledAt
                          ? ` · settled ${formatIstDateTime(fine.settledAt)}${
                              fine.settledBy?.details?.name
                                ? ` by ${fine.settledBy.details.name}`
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
                        <View className="mt-3">
                          {blocked ? (
                            <Banner
                              tone="warning"
                              title="You cannot settle your own fine"
                            >
                              Librarians cannot settle their own fines; an Admin
                              must do it.
                            </Banner>
                          ) : (
                            <View className="flex-row" style={{ gap: 8 }}>
                              <View className="flex-1">
                                <PrimaryButton
                                  label="Mark as paid (cash received)"
                                  onPress={() => confirmPay(fine)}
                                  loading={
                                    payMutation.isPending &&
                                    payingId === fine.id
                                  }
                                  disabled={
                                    payMutation.isPending ||
                                    waiveMutation.isPending
                                  }
                                />
                              </View>
                              <Pressable
                                onPress={() => openWaive(fine)}
                                disabled={
                                  payMutation.isPending ||
                                  waiveMutation.isPending
                                }
                                accessibilityRole="button"
                                accessibilityState={{
                                  disabled:
                                    payMutation.isPending ||
                                    waiveMutation.isPending,
                                }}
                                style={({ pressed }) => ({
                                  borderRadius: 12,
                                  borderWidth: 1,
                                  borderColor: '#E5E7EB',
                                  backgroundColor: pressed
                                    ? '#E5E7EB'
                                    : '#FFFFFF',
                                  paddingHorizontal: 12,
                                  paddingVertical: 12,
                                  justifyContent: 'center',
                                  opacity:
                                    payMutation.isPending ||
                                    waiveMutation.isPending
                                      ? 0.4
                                      : 1,
                                })}
                              >
                                <Text className="text-sm font-semibold text-gray-700">
                                  Waive
                                </Text>
                              </Pressable>
                            </View>
                          )}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>
        )}

        {waiving ? (
          <BottomSheet
            title="Waive fine"
            subtitle={`${formatRupees(waiving.amount)} · ${
              waiving.user.details?.name ?? 'Borrower'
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
    </RequireLibraryStaff>
  );
}
