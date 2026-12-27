import React, { useCallback, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  Banner,
  Card,
  Pill,
  PrimaryButton,
} from '@/components/ui/Primitives';
import { EmptyState } from '@/components/ui/Feedback';
import { SectionTimetableEditorView } from '@/components/timetable-page/SectionTimetableTab';
import { colors } from '@/constants/theme';
import type { SetupSectionSummary } from '@/src/types/yearSetup';

const SetupTimetablesStep = ({
  yearLabel,
  sections,
  slotCounts,
  onSlotCountChange,
  resetSignal,
  onDirtyChange,
  onFinish,
}: {
  yearLabel: string;
  sections: SetupSectionSummary[];
  slotCounts: Record<string, number>;
  onSlotCountChange: (sectionId: string, count: number) => void;
  resetSignal: number;
  onDirtyChange: (dirty: boolean) => void;
  onFinish: () => void;
}) => {
  const router = useRouter();
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [editorDirty, setEditorDirty] = useState(false);

  const handleDirtyChange = useCallback(
    (next: boolean) => {
      setEditorDirty(next);
      onDirtyChange(next);
    },
    [onDirtyChange],
  );

  const confirmLeaveEditor = (action: () => void) => {
    if (!editorDirty) {
      action();
      return;
    }
    Alert.alert(
      'Unsaved changes',
      'Your timetable changes for this section have not been saved.',
      [
        { text: 'Stay', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            handleDirtyChange(false);
            action();
          },
        },
      ],
    );
  };

  if (sections.length === 0) {
    return (
      <EmptyState
        icon="grid"
        title={`No sections in ${yearLabel}`}
        subtitle="Go back to add at least one Science or Commerce section before building timetables."
        onRetry={onFinish}
        retryLabel="Done"
      />
    );
  }

  if (activeSectionId) {
    return (
      <>
        <View className="px-4 pt-2 flex-row items-center" style={{ gap: 8 }}>
          <Pressable
            onPress={() => confirmLeaveEditor(() => setActiveSectionId(null))}
            hitSlop={8}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
              borderWidth: 1,
              borderColor: '#E5E7EB',
            })}
          >
            <Feather name="chevron-left" size={14} color="#374151" />
            <Text className="text-xs font-semibold text-gray-700">
              All sections
            </Text>
          </Pressable>
          <Text className="text-xs text-gray-500 flex-1" numberOfLines={1}>
            Overlapping cells &amp; teacher clashes are checked automatically.
          </Text>
        </View>

        <SectionTimetableEditorView
          key={activeSectionId}
          sectionId={activeSectionId}
          resetSignal={resetSignal}
          onDirtyChange={handleDirtyChange}
          onOpenPeriods={() => router.push('/(tabs)/timetable-admin')}
          onSaved={(count) => onSlotCountChange(activeSectionId, count)}
        />
      </>
    );
  }

  const completedCount = sections.filter(
    (s) => (slotCounts[s.id] ?? s.slotCount) > 0,
  ).length;
  const unstaffedCount = sections.filter((s) => s.subjectCount === 0).length;

  return (
    <>
      <View className="px-4 pt-2">
        <Text className="text-base font-semibold text-gray-900">
          3. Create timetables ({completedCount}/{sections.length})
        </Text>
        <Text className="text-xs text-gray-500 mt-1 leading-4">
          Tap each section to fill its weekly grid. Duplicate options inside a
          cell are blocked instantly, and teacher clashes across sections are
          caught when saving.
        </Text>
      </View>

      {unstaffedCount > 0 ? (
        <View className="mx-4 mt-3">
          <Banner tone="warning" title="Some sections have no subjects yet">
            {`${unstaffedCount} section${unstaffedCount === 1 ? '' : 's'} have no subjects assigned. Assign subjects and teachers in Manage College → Staffing before building their timetable.`}
          </Banner>
        </View>
      ) : null}

      <Card className="mt-4 overflow-hidden">
        {sections.map((section, idx) => {
          const slots = slotCounts[section.id] ?? section.slotCount;
          const isDone = slots > 0;
          const unstaffed = section.subjectCount === 0;

          return (
            <Pressable
              key={section.id}
              onPress={() => setActiveSectionId(section.id)}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 16,
                paddingVertical: 14,
                borderBottomWidth: idx !== sections.length - 1 ? 1 : 0,
                borderBottomColor: '#F3F4F6',
                backgroundColor: pressed ? '#F9FAFB' : '#FFFFFF',
              })}
            >
              <View className="flex-1 pr-2">
                <View
                  className="flex-row items-center flex-wrap"
                  style={{ gap: 6 }}
                >
                  <Text className="text-[15px] font-semibold text-gray-900">
                    {section.name}
                  </Text>
                  {section.stream ? (
                    <Pill
                      label={section.stream}
                      color={
                        section.stream === 'Science' ? colors.accent : '#7C3AED'
                      }
                    />
                  ) : null}
                </View>
                <Text className="text-xs text-gray-500 mt-1">
                  {unstaffed
                    ? 'No subjects assigned'
                    : `${section.subjectCount} subject${section.subjectCount === 1 ? '' : 's'}`}
                  {` · ${slots} slot${slots === 1 ? '' : 's'}`}
                </Text>
              </View>
              <View className="flex-row items-center" style={{ gap: 8 }}>
                {isDone ? (
                  <Pill label="Saved" color="#16A34A" />
                ) : unstaffed ? (
                  <Pill label="Needs staffing" color="#D97706" />
                ) : (
                  <Pill label="Pending" color="#6B7280" />
                )}
                <Feather name="chevron-right" size={18} color="#9CA3AF" />
              </View>
            </Pressable>
          );
        })}
      </Card>

      <View className="mx-4 mt-5" style={{ gap: 10 }}>
        {unstaffedCount > 0 ? (
          <PrimaryButton
            label="Open Manage College → Staffing"
            tone="neutral"
            icon="users"
            onPress={() => router.push('/(tabs)/school')}
          />
        ) : null}
        <PrimaryButton
          label={
            completedCount === sections.length
              ? 'Finish setup'
              : 'Finish for now'
          }
          icon="check"
          onPress={onFinish}
        />
      </View>
    </>
  );
};

export default SetupTimetablesStep;
