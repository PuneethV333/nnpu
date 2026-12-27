import React, { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  Banner,
  BottomSheet,
  Card,
  Field,
  FieldLabel,
  Pill,
  PrimaryButton,
} from '@/components/ui/Primitives';
import { DateField } from '@/components/ui/DateField';
import { colors } from '@/constants/theme';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import type { SetupHoliday } from '@/src/types/yearSetup';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;
const MAX_SECTIONS = 26;

const previewNames = (prefix: 'SCI' | 'COM', count: number): string => {
  if (count <= 0) return 'None';
  const names = Array.from(
    { length: Math.min(count, 4) },
    (_, i) => `1-${prefix}-${LETTERS[i]}`,
  );
  return count > 4
    ? `${names.join(', ')} … 1-${prefix}-${LETTERS[count - 1]}`
    : names.join(', ');
};

const CountStepper = ({
  label,
  value,
  onChange,
  preview,
  accent,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  preview: string;
  accent: string;
}) => (
  <View className="flex-row items-center justify-between py-3">
    <View className="flex-1 pr-3">
      <Text className="text-[15px] font-semibold text-gray-900">{label}</Text>
      <Text className="text-xs text-gray-500 mt-0.5">{preview}</Text>
    </View>
    <View className="flex-row items-center" style={{ gap: 10 }}>
      <Pressable
        onPress={() => onChange(Math.max(0, value - 1))}
        disabled={value <= 0}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`Decrease ${label}`}
        style={({ pressed }) => ({
          width: 34,
          height: 34,
          borderRadius: 17,
          borderWidth: 1,
          borderColor: '#E5E7EB',
          backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: value <= 0 ? 0.35 : 1,
        })}
      >
        <Feather name="minus" size={16} color="#374151" />
      </Pressable>
      <Text
        className="text-lg font-bold text-center"
        style={{ minWidth: 26, color: accent }}
      >
        {value}
      </Text>
      <Pressable
        onPress={() => onChange(Math.min(MAX_SECTIONS, value + 1))}
        disabled={value >= MAX_SECTIONS}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`Increase ${label}`}
        style={({ pressed }) => ({
          width: 34,
          height: 34,
          borderRadius: 17,
          borderWidth: 1,
          borderColor: accent,
          backgroundColor: pressed ? '#1D4ED8' : accent,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: value >= MAX_SECTIONS ? 0.35 : 1,
        })}
      >
        <Feather name="plus" size={16} color="#FFFFFF" />
      </Pressable>
    </View>
  </View>
);

const AddHolidaySheet = ({
  year,
  existingDates,
  onAdd,
  onClose,
}: {
  year: number;
  existingDates: Set<string>;
  onAdd: (holiday: SetupHoliday) => void;
  onClose: () => void;
}) => {
  const [date, setDate] = useState(`${year}-01-01`);
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const trimmed = label.trim();
    if (!date || !date.startsWith(`${year}-`)) {
      setError(`Pick a date inside ${year}.`);
      return;
    }
    if (existingDates.has(date)) {
      setError(`${date} is already in the holiday list.`);
      return;
    }
    if (!trimmed) {
      setError('Enter a name for this holiday.');
      return;
    }
    onAdd({ date, label: trimmed });
  };

  return (
    <BottomSheet
      title="Add government holiday"
      subtitle={`Year ${year}`}
      onClose={onClose}
    >
      <DateField
        label="Date"
        value={date}
        onChange={(next) => {
          setDate(next);
          setError(null);
        }}
        clearable={false}
      />
      <Field
        label="Holiday name"
        value={label}
        onChangeText={(next) => {
          setLabel(next);
          setError(null);
        }}
        placeholder="e.g. Karnataka Rajyotsava"
        maxLength={100}
      />
      {error ? (
        <Text className="text-xs text-red-600 mb-3 leading-4">{error}</Text>
      ) : null}
      <PrimaryButton label="Add holiday" icon="plus" onPress={submit} />
      <View className="h-2" />
      <PrimaryButton label="Cancel" tone="neutral" onPress={onClose} />
    </BottomSheet>
  );
};

const SetupConfigureStep = ({
  year,
  onChangeYear,
  scienceSections,
  onChangeScience,
  commerceSections,
  onChangeCommerce,
  copyStaffing,
  onChangeCopyStaffing,
  holidays,
  onChangeHolidays,
  submitting,
  error,
  onSubmit,
}: {
  year: number;
  onChangeYear: (next: number) => void;
  scienceSections: number;
  onChangeScience: (next: number) => void;
  commerceSections: number;
  onChangeCommerce: (next: number) => void;
  copyStaffing: boolean;
  onChangeCopyStaffing: (next: boolean) => void;
  holidays: SetupHoliday[];
  onChangeHolidays: (next: SetupHoliday[]) => void;
  submitting: boolean;
  error: unknown;
  onSubmit: () => void;
}) => {
  const [addingHoliday, setAddingHoliday] = useState(false);
  const existingDates = new Set(holidays.map((h) => h.date));
  const yearLabel = `${year}-${String(year + 1).slice(-2)}`;

  const removeHoliday = (date: string) => {
    onChangeHolidays(holidays.filter((h) => h.date !== date));
  };

  const addHoliday = (holiday: SetupHoliday) => {
    onChangeHolidays(
      [...holidays, holiday].sort((a, b) => a.date.localeCompare(b.date)),
    );
    setAddingHoliday(false);
  };

  return (
    <>
      <View className="px-4 pt-2">
        <Text className="text-base font-semibold text-gray-900">
          1. Configure {yearLabel}
        </Text>
        <Text className="text-xs text-gray-500 mt-1 leading-4">
          Set up the new academic year, 1st PUC sections, and calendar in one
          step. You can review the calendar and build timetables right after.
        </Text>
      </View>

      <Card className="mt-4 p-4">
        <FieldLabel>Academic year</FieldLabel>
        <View className="flex-row items-center justify-between">
          <Pressable
            onPress={() => onChangeYear(Math.max(MIN_YEAR, year - 1))}
            disabled={year <= MIN_YEAR || submitting}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Previous year"
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: '#E5E7EB',
              backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: year <= MIN_YEAR ? 0.35 : 1,
            })}
          >
            <Feather name="chevron-left" size={18} color="#374151" />
          </Pressable>

          <View className="items-center">
            <Text className="text-xl font-bold text-gray-900">{year}</Text>
            <Text className="text-xs text-gray-500">
              Academic session {yearLabel}
            </Text>
          </View>

          <Pressable
            onPress={() => onChangeYear(Math.min(MAX_YEAR, year + 1))}
            disabled={year >= MAX_YEAR || submitting}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Next year"
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: '#E5E7EB',
              backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: year >= MAX_YEAR ? 0.35 : 1,
            })}
          >
            <Feather name="chevron-right" size={18} color="#374151" />
          </Pressable>
        </View>
      </Card>

      <Card className="mt-3 px-4 py-2">
        <FieldLabel>1st PUC sections</FieldLabel>
        <CountStepper
          label="Science sections"
          value={scienceSections}
          onChange={onChangeScience}
          preview={previewNames('SCI', scienceSections)}
          accent={colors.accent}
        />
        <View className="border-t border-gray-100" />
        <CountStepper
          label="Commerce sections"
          value={commerceSections}
          onChange={onChangeCommerce}
          preview={previewNames('COM', commerceSections)}
          accent="#7C3AED"
        />
        <Text className="text-[11px] text-gray-400 leading-4 pb-2 pt-1">
          2nd PUC sections are created automatically when you promote students
          in Manage College → Year-end.
        </Text>
      </Card>

      <Card className="mt-3 p-4">
        <View className="flex-row items-center justify-between">
          <View className="flex-1 pr-3">
            <Text className="text-sm font-semibold text-gray-900">
              Copy subjects &amp; teachers
            </Text>
            <Text className="text-xs text-gray-500 mt-0.5 leading-4">
              For newly created sections, copy staffing from last year&apos;s
              matching section so you can build timetables right away. Class
              teachers are not copied.
            </Text>
          </View>
          <Switch
            value={copyStaffing}
            onValueChange={onChangeCopyStaffing}
            disabled={submitting}
            trackColor={{ false: '#E5E7EB', true: '#BFDBFE' }}
            thumbColor={copyStaffing ? colors.accent : '#FFFFFF'}
          />
        </View>
      </Card>

      <Card className="mt-3 p-4">
        <View className="flex-row items-center justify-between mb-2">
          <View className="flex-1 pr-2">
            <FieldLabel>Government holidays</FieldLabel>
          </View>
          <Pressable
            onPress={() => setAddingHoliday(true)}
            disabled={submitting}
            hitSlop={8}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: pressed ? '#DBEAFE' : '#EFF6FF',
            })}
          >
            <Feather name="plus" size={13} color={colors.accent} />
            <Text className="text-xs font-semibold text-blue-700">Add</Text>
          </Pressable>
        </View>
        <Text className="text-xs text-gray-500 leading-4 mb-3">
          Calendar days from 1 Jan {year} through the new academic year&apos;s end
          (or 31 Dec {year}, whichever is later) are marked Working except
          Sundays (Weekend) and the holidays below. Existing calendar days are
          never overwritten.
        </Text>

        {holidays.length === 0 ? (
          <Text className="text-xs italic text-gray-400 py-2">
            No holidays selected. You can still add them later on the Calendar
            screen.
          </Text>
        ) : (
          <View style={{ gap: 8 }}>
            {holidays.map((holiday) => (
              <View
                key={holiday.date}
                className="flex-row items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-3 py-2.5"
              >
                <View className="flex-1 pr-2">
                  <Text className="text-sm font-semibold text-gray-900">
                    {holiday.label}
                  </Text>
                  <Text className="text-xs text-gray-500 mt-0.5">
                    {holiday.date}
                  </Text>
                </View>
                <View className="flex-row items-center" style={{ gap: 8 }}>
                  <Pill label="Holiday" color="#D97706" />
                  <Pressable
                    onPress={() => removeHoliday(holiday.date)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${holiday.label}`}
                  >
                    <Feather name="x" size={16} color="#9CA3AF" />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </Card>

      {error ? (
        <View className="mx-4 mt-3">
          <Banner tone="danger" title="Couldn't create year">
            {friendlyErrorMessage(error, 'Please check the details and retry.')}
          </Banner>
        </View>
      ) : null}

      <View className="mx-4 mt-5">
        <PrimaryButton
          label={`Create ${year} & generate calendar`}
          icon="check"
          onPress={onSubmit}
          loading={submitting}
        />
      </View>

      {addingHoliday ? (
        <AddHolidaySheet
          year={year}
          existingDates={existingDates}
          onAdd={addHoliday}
          onClose={() => setAddingHoliday(false)}
        />
      ) : null}
    </>
  );
};

export default SetupConfigureStep;
