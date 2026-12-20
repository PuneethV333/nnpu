import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useGetPeriods, useDeletePeriod } from '@/src/hooks/useTimeTable';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { AdminErrorState } from '@/components/ui/AdminGate';
import { EmptyState } from '@/components/ui/Feedback';
import { SkeletonList } from '@/components/ui/skeletons';
import { Card, Pill, PillTabs, PrimaryButton } from '@/components/ui/Primitives';
import { colors } from '@/constants/theme';
import type { PeriodView, Stream } from '@/src/types/timeTable';
import PeriodFormSheet from './PeriodFormSheet';

const STREAM_OPTIONS: { value: Stream; label: string }[] = [
  { value: 'Science', label: 'Science' },
  { value: 'Commerce', label: 'Commerce' },
];

type FormTarget =
  | { mode: 'create' }
  | { mode: 'edit'; period: PeriodView };

const PeriodsTab = () => {
  const [stream, setStream] = useState<Stream>('Science');
  const [form, setForm] = useState<FormTarget | null>(null);

  const { data: periods, isLoading, isError, error, refetch } = useGetPeriods(stream);
  const {
    mutate: removePeriod,
    isPending: deleting,
    variables: deletingId,
  } = useDeletePeriod();

  const confirmDelete = (period: PeriodView) => {
    Alert.alert(
      'Delete period?',
      `Period ${period.order} (${period.startTime}–${period.endTime}) will be removed from ${stream}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            removePeriod(period.id, {
              onError: (err) =>
                Alert.alert(
                  'Could not delete period',
                  friendlyErrorMessage(err, 'Could not delete the period.'),
                ),
            }),
        },
      ],
    );
  };

  return (
    <>
      <View className="px-4 pt-4">
        <Text className="text-base font-semibold text-gray-900">Periods</Text>
        <Text className="text-xs text-gray-500 mt-1 leading-4">
          Each stream has its own period timings. Orders are unique across both
          streams, so the order ranges do not overlap.
        </Text>
      </View>

      <View className="mt-3">
        <PillTabs options={STREAM_OPTIONS} value={stream} onChange={setStream} />
      </View>

      <View className="mx-4 mt-4">
        <PrimaryButton
          label={`Add ${stream} period`}
          icon="plus"
          onPress={() => setForm({ mode: 'create' })}
        />
      </View>

      {isLoading ? (
        <View className="mx-4 mt-4">
          <SkeletonList count={5} lastWidth="45%" />
        </View>
      ) : isError ? (
        <AdminErrorState
          error={error}
          title="Couldn't load periods"
          onRetry={() => refetch()}
        />
      ) : !periods || periods.length === 0 ? (
        <EmptyState
          icon="clock"
          title={`No ${stream} periods yet`}
          subtitle="Add the period timings for this stream before building a section timetable."
        />
      ) : (
        <Card className="mt-4 overflow-hidden">
          {periods.map((period, idx) => {
            const isDeleting = deleting && deletingId === period.id;
            return (
              <View
                key={period.id}
                className="flex-row items-center px-4 py-3"
                style={{
                  borderBottomWidth: idx !== periods.length - 1 ? 1 : 0,
                  borderBottomColor: '#F3F4F6',
                }}
              >
                <View className="w-10 h-10 rounded-full bg-blue-50 items-center justify-center mr-3">
                  <Text className="text-xs font-bold text-blue-700">
                    {period.order}
                  </Text>
                </View>

                <View className="flex-1 pr-2">
                  <Text className="text-[15px] font-semibold text-gray-900">
                    {period.startTime} – {period.endTime}
                  </Text>
                  <View className="flex-row items-center flex-wrap mt-1" style={{ gap: 6 }}>
                    {period.isBreak ? (
                      <Pill label="Break" color="#D97706" />
                    ) : null}
                    {period.label ? (
                      <Text className="text-xs text-gray-500" numberOfLines={1}>
                        {period.label}
                      </Text>
                    ) : !period.isBreak ? (
                      <Text className="text-xs text-gray-400">Period</Text>
                    ) : null}
                  </View>
                </View>

                <View className="flex-row items-center" style={{ gap: 4 }}>
                  <Pressable
                    onPress={() => setForm({ mode: 'edit', period })}
                    disabled={deleting}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit period ${period.order}`}
                    style={({ pressed }) => ({
                      padding: 8,
                      borderRadius: 10,
                      backgroundColor: pressed ? '#EFF6FF' : 'transparent',
                      opacity: deleting ? 0.5 : 1,
                    })}
                  >
                    <Feather name="edit-2" size={16} color={colors.accent} />
                  </Pressable>
                  <Pressable
                    onPress={() => confirmDelete(period)}
                    disabled={deleting}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete period ${period.order}`}
                    style={({ pressed }) => ({
                      padding: 8,
                      borderRadius: 10,
                      backgroundColor: pressed ? '#FEF2F2' : 'transparent',
                      opacity: deleting ? 0.5 : 1,
                    })}
                  >
                    {isDeleting ? (
                      <ActivityIndicator size="small" color={colors.danger} />
                    ) : (
                      <Feather name="trash-2" size={16} color={colors.danger} />
                    )}
                  </Pressable>
                </View>
              </View>
            );
          })}
        </Card>
      )}

      {form ? (
        <PeriodFormSheet
          key={form.mode === 'edit' ? form.period.id : `new-${stream}`}
          stream={stream}
          initial={form.mode === 'edit' ? form.period : null}
          existingPeriods={periods ?? []}
          onClose={() => setForm(null)}
        />
      ) : null}
    </>
  );
};

export default PeriodsTab;
