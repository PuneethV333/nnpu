import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useGetAdminDashboard } from '@/src/hooks/useDashboard';
import { useGetAllSections } from '@/src/hooks/useSections';
import { formatMoney } from '@/src/libs/money';
import { DAY_CHIP_COLOR } from '@/constants/dayTypeColor';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { MetricCardSkeleton, SkeletonList } from '@/components/ui/skeletons';
import { Card, SectionTitle } from '@/components/ui/Primitives';
import {
  comparePuYears,
  compareStreams,
  sectionPuLabel,
  sectionStreamLabel,
} from '@/src/libs/sectionLabels';

const Metric = ({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) => (
  <View className="bg-white rounded-2xl border border-gray-100 p-4 mb-2">
    <Text className="text-xs font-semibold text-gray-400 tracking-wide">
      {label.toUpperCase()}
    </Text>
    <Text className="text-2xl font-bold text-gray-900 mt-1">{value}</Text>
    {sub ? <Text className="text-xs text-gray-400 mt-0.5">{sub}</Text> : null}
  </View>
);

const OverviewTab = () => {
  const router = useRouter();
  const { data: dashboard, isLoading, isError, refetch } = useGetAdminDashboard();
  const { data: sections, isLoading: sectionsLoading } = useGetAllSections();

  const events = useMemo(() => dashboard?.upcomingEvents ?? [], [dashboard]);

  // Grouped stream-first, then PU year. Grouping by class alone merged Science
  // "1-SCI-A" with Commerce "1-COM-A" into one "Class 1" row, so a two-stream
  // school could not see that the streams exist, let alone their sizes.
  const sectionGroups = useMemo(() => {
    const streams = new Map<string, Map<string, number>>();
    (sections ?? []).forEach((s) => {
      const stream = sectionStreamLabel(s.session);
      const years = streams.get(stream) ?? new Map<string, number>();
      years.set(s.className, (years.get(s.className) ?? 0) + 1);
      streams.set(stream, years);
    });

    return Array.from(streams.entries())
      .sort((a, b) => compareStreams(a[0], b[0]))
      .map(([stream, years]) => ({
        stream,
        years: Array.from(years.entries()).sort((a, b) => comparePuYears(a[0], b[0])),
      }));
  }, [sections]);

  if (isLoading) {
    return (
      <>
        <View style={{ marginTop: 20 }}>
          <MetricCardSkeleton count={3} />
        </View>
        <View style={{ marginTop: 8 }}>
          <SkeletonList count={2} />
        </View>
      </>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load college data"
        subtitle="Check your connection and try again."
        onRetry={() => refetch()}
      />
    );
  }

  const pending = dashboard?.fees.pendingInvoices ?? 0;

  return (
    <>
      <View className="px-4 mt-2">
        <Metric
          label="Attendance today"
          value={`${dashboard?.attendanceToday.percentage ?? 0}%`}
          sub={`${dashboard?.attendanceToday.marked ?? 0} of ${
            dashboard?.attendanceToday.totalStudents ?? 0
          } students marked`}
        />
        <Metric
          label="Outstanding fees"
          value={formatMoney(dashboard?.fees.amountPending ?? 0)}
          sub={`${pending} unpaid invoice${pending === 1 ? '' : 's'}`}
        />
        <Metric
          label="Teachers"
          value={String(dashboard?.totalTeachers ?? 0)}
          sub="active teacher accounts"
        />
      </View>

      <SectionTitle
        title="Sections"
        right={
          <Text className="text-xs font-semibold text-gray-500">
            {sectionsLoading ? '--' : sections?.length ?? 0}
          </Text>
        }
      />

      {sectionsLoading ? (
        <View className="mx-4">
          <SkeletonList count={3} lastWidth="40%" />
        </View>
      ) : !sections || sections.length === 0 ? (
        <View className="mx-4">
          <EmptyState
            icon="grid"
            title="No sections created yet"
            subtitle="Sections appear once the college creates them."
          />
        </View>
      ) : (
        <Card className="overflow-hidden">
          {sectionGroups.map(({ stream, years }, streamIdx) => (
            <View key={stream}>
              <View
                className={`px-4 py-2 bg-gray-50 ${
                  streamIdx > 0 ? 'border-t border-gray-100' : ''
                }`}
              >
                <Text className="text-xs font-semibold text-gray-500 tracking-wide">
                  {stream.toUpperCase()}
                </Text>
              </View>
              {years.map(([className, count], yearIdx) => (
                <View
                  key={className}
                  className={`flex-row items-center justify-between px-4 py-3 ${
                    yearIdx !== years.length - 1 ? 'border-b border-gray-100' : ''
                  }`}
                >
                  <Text className="text-[15px] font-medium text-gray-900">
                    {sectionPuLabel(className)}
                  </Text>
                  <Text className="text-sm text-gray-500">
                    {count} section{count > 1 ? 's' : ''}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </Card>
      )}

      <SectionTitle title="Shortcuts" />
      <Card className="overflow-hidden">
        <Pressable
          onPress={() => router.push('/announcements')}
          accessibilityRole="button"
          // No `className`, and that is the fix: NativeWind drops a
          // function-valued `style` on a className'd Pressable, so the
          // `#F9FAFB` press fill was computed on every tap and discarded (and
          // `#F9FAFB` is the page background, so it would have been invisible
          // anyway). Geometry from the old class list lives in the style
          // instead. Same treatment as PrimaryButton and SettingsSection.
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 16,
            paddingVertical: 16,
            backgroundColor: pressed ? '#E5E7EB' : 'transparent',
          })}
        >
          <Feather name="volume-2" size={18} color="#374151" />
          <Text className="ml-3 text-[15px] font-medium text-gray-800 flex-1">
            Post or manage announcements
          </Text>
          <Feather name="chevron-right" size={18} color="#9CA3AF" />
        </Pressable>
      </Card>

      {events.length > 0 && (
        <>
          <SectionTitle title="Upcoming Events" />
          <Card className="overflow-hidden">
            {events.map((event, idx) => (
              <View
                key={`${event.date.toISOString()}-${idx}`}
                className={`flex-row items-center justify-between px-4 py-3 ${
                  idx !== events.length - 1 ? 'border-b border-gray-100' : ''
                }`}
              >
                <Text className="text-[15px] font-medium text-gray-900 flex-1 mr-2">
                  {event.label ?? event.type}
                </Text>
                <Text className="text-xs text-gray-400 mr-3">
                  {event.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </Text>
                <View
                  className="rounded-full px-2 py-0.5"
                  style={{ backgroundColor: DAY_CHIP_COLOR[event.type] + '1A' }}
                >
                  <Text
                    className="text-[11px] font-semibold"
                    style={{ color: DAY_CHIP_COLOR[event.type] }}
                  >
                    {event.type}
                  </Text>
                </View>
              </View>
            ))}
          </Card>
        </>
      )}
    </>
  );
};

export default OverviewTab;
