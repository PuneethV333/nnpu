import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Banner,
  Card,
  FieldLabel,
  Pill,
  PrimaryButton,
} from '@/components/ui/Primitives';
import { colors } from '@/constants/theme';
import type { SetupYearResult } from '@/src/types/yearSetup';

const SetupCalendarSummaryStep = ({
  result,
  onContinue,
}: {
  result: SetupYearResult;
  onContinue: () => void;
}) => {
  const router = useRouter();
  const { academicYear, calendar, createdSections, existingSections } = result;
  const calendarEnd =
    academicYear.endDate > `${calendar.year}-12-31`
      ? academicYear.endDate
      : `${calendar.year}-12-31`;
  const holidayCount = calendar.holidaysApplied.length;

  return (
    <>
      <View className="px-4 pt-2">
        <Text className="text-base font-semibold text-gray-900">
          2. {academicYear.label} is ready
        </Text>
        <Text className="text-xs text-gray-500 mt-1 leading-4">
          Review the calendar summary below, then move on to build timetables
          for your sections.
        </Text>
      </View>

      <View className="mx-4 mt-4">
        <Banner
          tone="success"
          title={
            academicYear.created
              ? `Created academic year ${academicYear.label}`
              : `Updated academic year ${academicYear.label}`
          }
        >
          {`Calendar days from 1 Jan ${calendar.year} through ${calendarEnd} were checked: ${calendar.created} created, ${calendar.existing} already existed and were kept unchanged. Sundays are Weekend and ${holidayCount} government holiday${holidayCount === 1 ? '' : 's'} applied.`}
        </Banner>
      </View>

      <Card className="mt-3 p-4">
        <FieldLabel>Government holidays applied</FieldLabel>
        {calendar.holidaysApplied.length === 0 ? (
          <Text className="text-xs text-gray-500">
            No holidays were marked in this run.
          </Text>
        ) : (
          <View style={{ gap: 8 }}>
            {calendar.holidaysApplied.map((holiday) => (
              <View
                key={holiday.date}
                className="flex-row items-center justify-between"
              >
                <View className="flex-1 pr-2">
                  <Text className="text-sm font-medium text-gray-900">
                    {holiday.label}
                  </Text>
                  <Text className="text-xs text-gray-500">{holiday.date}</Text>
                </View>
                <Pill label="Holiday" color="#D97706" />
              </View>
            ))}
          </View>
        )}
        <View className="mt-4">
          <PrimaryButton
            label="Review or edit calendar"
            tone="neutral"
            icon="calendar"
            onPress={() => router.push('/(tabs)/calendar-admin')}
          />
        </View>
      </Card>

      <Card className="mt-3 p-4">
        <FieldLabel>
          {`Sections created (${createdSections.length})`}
        </FieldLabel>
        {createdSections.length === 0 ? (
          <Text className="text-xs text-gray-500">
            No new sections were added (matching sections already existed).
          </Text>
        ) : (
          <View style={{ gap: 8 }}>
            {createdSections.map((section) => (
              <View
                key={section.id}
                className="flex-row items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-3 py-2.5"
              >
                <View className="flex-1 pr-2">
                  <Text className="text-sm font-semibold text-gray-900">
                    {section.name}
                  </Text>
                  <Text className="text-xs text-gray-500 mt-0.5">
                    {section.copiedSubjects !== undefined
                      ? `Copied ${section.copiedSubjects} subject${section.copiedSubjects === 1 ? '' : 's'}, ${section.copiedTeachers ?? 0} teacher link${(section.copiedTeachers ?? 0) === 1 ? '' : 's'}`
                      : section.subjectCount > 0
                        ? `${section.subjectCount} subject${section.subjectCount === 1 ? '' : 's'} assigned`
                        : 'No subjects assigned yet'}
                  </Text>
                </View>
                {section.stream ? (
                  <Pill
                    label={section.stream}
                    color={
                      section.stream === 'Science' ? colors.accent : '#7C3AED'
                    }
                  />
                ) : null}
              </View>
            ))}
          </View>
        )}
        {existingSections.length > 0 ? (
          <Text className="text-xs text-gray-400 mt-3">
            {existingSections.length} existing section
            {existingSections.length === 1 ? '' : 's'} in {academicYear.label}{' '}
            will also be shown in the timetable step.
          </Text>
        ) : null}
      </Card>

      <View className="mx-4 mt-5">
        <PrimaryButton
          label="Next: Create timetables"
          icon="arrow-right"
          onPress={onContinue}
        />
      </View>
    </>
  );
};

export default SetupCalendarSummaryStep;
