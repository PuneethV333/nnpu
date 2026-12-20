import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  useGetYearCalendar,
  useUpdateYearCalendar,
} from '@/src/hooks/useCalendar';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import {
  apiDateToDayKey,
  daysInYear,
  getMonthDays,
  getSchoolToday,
  getYearDays,
} from '@/src/libs/schoolDate';
import { MONTH_LABELS } from '@/constants/months';
import { DAY_CHIP_COLOR } from '@/constants/dayTypeColor';
import { colors } from '@/constants/theme';
import { AdminErrorState } from '@/components/ui/AdminGate';
import { SkeletonList } from '@/components/ui/skeletons';
import {
  Banner,
  Card,
  Pill,
  PrimaryButton,
} from '@/components/ui/Primitives';
import type {
  CalendarDay,
  CalendarDayInput,
  DayType,
  UpdateYearCalendarResult,
} from '@/src/types/calendar';
import CalendarDaySheet, { DAY_TYPES } from './CalendarDaySheet';

type DayState = { type: DayType; label: string | null };
type DayStateMap = Record<string, DayState>;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const buildDays = (year: number, rows: CalendarDay[]): DayStateMap => {
  const rowsByKey = new Map<string, DayState>();
  rows.forEach((row) => {
    rowsByKey.set(apiDateToDayKey(row.date), {
      type: row.type,
      label: row.label,
    });
  });

  const result: DayStateMap = {};
  getYearDays(year).forEach((day) => {
    const row = rowsByKey.get(day.key);
    result[day.key] = row ?? {
      type: day.weekday === 0 ? 'Weekend' : 'Working',
      label: null,
    };
  });
  return result;
};

const formatDayKeyLabel = (key: string): string => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const YearCalendarView = ({
  year,
  monthIndex,
  onChangeMonth,
  resetSignal,
  onDirtyChange,
}: {
  year: number;
  monthIndex: number;
  onChangeMonth: (next: number) => void;
  resetSignal: number;
  onDirtyChange: (dirty: boolean) => void;
}) => {
  const query = useGetYearCalendar(year);
  const { mutate: updateYear, isPending: saving } = useUpdateYearCalendar();

  const [days, setDays] = useState<DayStateMap>({});
  const [baseline, setBaseline] = useState<DayStateMap>({});
  const [hadNoRows, setHadNoRows] = useState(false);
  const [sheetKey, setSheetKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSummary, setSaveSummary] =
    useState<UpdateYearCalendarResult | null>(null);
  const dirtyRef = useRef(false);
  const baselineRef = useRef<DayStateMap>({});

  useEffect(() => {
    baselineRef.current = baseline;
  }, [baseline]);

  const pendingKeys = useMemo(() => {
    const keys: string[] = [];
    Object.keys(days).forEach((key) => {
      const current = days[key];
      const saved = baseline[key];
      if (!saved) return;
      if (
        current.type !== saved.type ||
        (current.label ?? null) !== (saved.label ?? null)
      ) {
        keys.push(key);
      }
    });
    return keys.sort();
  }, [days, baseline]);

  const pendingSet = useMemo(() => new Set(pendingKeys), [pendingKeys]);
  const pendingCount = pendingKeys.length;

  useEffect(() => {
    dirtyRef.current = pendingCount > 0;
    onDirtyChange(pendingCount > 0);
  }, [pendingCount, onDirtyChange]);

  useEffect(() => {
    if (resetSignal === 0) return;
    setDays({ ...baselineRef.current });
    setSaveError(null);
    setSaveSummary(null);
    setSheetKey(null);
  }, [resetSignal]);

  useEffect(() => {
    if (!query.isSuccess) return;
    if (dirtyRef.current) return;
    const rows = query.data ?? [];
    const next = buildDays(year, rows);
    setDays(next);
    setBaseline(next);
    setHadNoRows(rows.length === 0);
  }, [query.isSuccess, query.data, year]);

  const month = useMemo(
    () => getMonthDays(year, monthIndex),
    [year, monthIndex],
  );
  const todayKey = useMemo(() => getSchoolToday().key, []);

  if (query.isLoading) {
    return (
      <View className="mx-4 mt-4">
        <SkeletonList count={6} lastWidth="40%" />
      </View>
    );
  }

  if (query.isError) {
    return (
      <AdminErrorState
        error={query.error}
        title="Couldn't load the calendar"
        onRetry={() => query.refetch()}
      />
    );
  }

  if (!query.isSuccess || Object.keys(days).length === 0) {
    return (
      <View className="mx-4 mt-4">
        <SkeletonList count={6} lastWidth="40%" />
      </View>
    );
  }

  const missingRows = Math.max(
    0,
    daysInYear(year) - (query.data?.length ?? 0),
  );
  const canSave = !saving && (hadNoRows || pendingCount > 0);

  const applyDay = (type: DayType, label: string | null) => {
    if (!sheetKey) return;
    setSaveError(null);
    setSaveSummary(null);
    setDays((prev) => ({ ...prev, [sheetKey]: { type, label } }));
    setSheetKey(null);
  };

  const discard = () => {
    setDays({ ...baseline });
    setSaveError(null);
    setSaveSummary(null);
  };

  const save = () => {
    if (!canSave) return;
    const keysToSend = hadNoRows ? Object.keys(days).sort() : pendingKeys;
    if (keysToSend.length === 0) return;

    setSaveError(null);
    setSaveSummary(null);

    const payload: CalendarDayInput[] = keysToSend.map((key) => ({
      date: key,
      type: days[key].type,
      label: days[key].label,
    }));
    const snapshot = { ...days };

    updateYear(
      { year, days: payload },
      {
        onSuccess: (result) => {
          setDays(snapshot);
          setBaseline(snapshot);
          setHadNoRows(false);
          setSaveError(null);
          setSaveSummary(result);
          setSheetKey(null);
        },
        onError: (err) => {
          // Keep the pending edits exactly as they are; the admin can fix the
          // reported dates (e.g. attendance already marked) and retry.
          setSaveError(
            friendlyErrorMessage(err, 'Could not save the calendar.'),
          );
        },
      },
    );
  };

  const sheetState = sheetKey ? days[sheetKey] : undefined;

  return (
    <>
      {hadNoRows ? (
        <View className="mx-4 mt-3">
          <Banner tone="warning" title="This year has not been saved yet">
            {`Sundays are pre-filled as Weekend and all other days as Working. Saving writes all ${daysInYear(year)} days of ${year}.`}
          </Banner>
        </View>
      ) : missingRows > 0 && !query.isFetching ? (
        <View className="mx-4 mt-3">
          <Banner tone="info" title="Some days have no calendar row yet">
            {`${missingRows} day${missingRows === 1 ? '' : 's'} in ${year} have no saved row. Attendance cannot be marked on those days until they are saved.`}
          </Banner>
        </View>
      ) : null}

      {saveError ? (
        <View className="mx-4 mt-3">
          <Banner tone="danger" title="Couldn't save calendar">
            {saveError}
          </Banner>
        </View>
      ) : null}

      {saveSummary ? (
        <View className="mx-4 mt-3" style={{ gap: 8 }}>
          <Banner
            tone="success"
            title={`Saved ${saveSummary.year} calendar`}
          >
            {`${saveSummary.created} created · ${saveSummary.updated} updated · ${saveSummary.unchanged} unchanged.`}
          </Banner>
          {saveSummary.daysWithoutRow > 0 ? (
            <Banner
              tone="warning"
              title="Some days still have no calendar row"
            >
              {`${saveSummary.daysWithoutRow} day${saveSummary.daysWithoutRow === 1 ? '' : 's'} in ${saveSummary.year} still have no saved row. Attendance cannot be marked on those days until they are saved.`}
            </Banner>
          ) : null}
        </View>
      ) : null}

      <Card className="mt-3 p-4">
        <View className="flex-row items-center justify-between mb-3">
          <View className="flex-1 pr-2">
            <Text className="text-sm font-semibold text-gray-900">
              {pendingCount} {pendingCount === 1 ? 'change' : 'changes'}
            </Text>
            <Text className="text-xs text-gray-400 mt-0.5">
              {hadNoRows
                ? 'Year not saved yet — saving writes every day.'
                : pendingCount > 0
                  ? 'Edits are held locally until you save.'
                  : 'No unsaved changes.'}
            </Text>
          </View>
          {hadNoRows ? (
            <Pill label="Not saved" color="#D97706" />
          ) : pendingCount > 0 ? (
            <Pill label="Unsaved" color={colors.accent} />
          ) : (
            <Pill label="Saved" color="#16A34A" />
          )}
        </View>

        <PrimaryButton
          label={hadNoRows ? 'Save full year' : 'Save changes'}
          icon="check"
          onPress={save}
          loading={saving}
          disabled={!canSave}
        />

        {pendingCount > 0 && !saving ? (
          <Pressable
            onPress={discard}
            accessibilityRole="button"
            style={({ pressed }) => ({
              marginTop: 12,
              alignItems: 'center',
              paddingVertical: 6,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text className="text-xs font-semibold text-blue-600">
              Discard changes
            </Text>
          </Pressable>
        ) : null}
      </Card>

      <View className="flex-row items-center justify-between mx-4 mt-4">
        <Pressable
          onPress={() => onChangeMonth(monthIndex - 1)}
          disabled={monthIndex === 0}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          style={({ pressed }) => ({
            width: 36,
            height: 36,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: monthIndex === 0 ? '#F3F4F6' : '#E5E7EB',
            backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: monthIndex === 0 ? 0.4 : 1,
          })}
        >
          <Feather
            name="chevron-left"
            size={18}
            color={monthIndex === 0 ? '#D1D5DB' : '#374151'}
          />
        </Pressable>

        <Text className="text-base font-semibold text-gray-900">
          {MONTH_LABELS[monthIndex]} {year}
        </Text>

        <Pressable
          onPress={() => onChangeMonth(monthIndex + 1)}
          disabled={monthIndex === 11}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Next month"
          style={({ pressed }) => ({
            width: 36,
            height: 36,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: monthIndex === 11 ? '#F3F4F6' : '#E5E7EB',
            backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: monthIndex === 11 ? 0.4 : 1,
          })}
        >
          <Feather
            name="chevron-right"
            size={18}
            color={monthIndex === 11 ? '#D1D5DB' : '#374151'}
          />
        </Pressable>
      </View>

      <View className="flex-row flex-wrap mx-4 mt-3" style={{ gap: 10 }}>
        {DAY_TYPES.map((type) => (
          <View
            key={type}
            className="flex-row items-center"
            style={{ gap: 5 }}
          >
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: DAY_CHIP_COLOR[type],
              }}
            />
            <Text className="text-[11px] text-gray-600">{type}</Text>
          </View>
        ))}
      </View>

      <Card className="mt-3 p-2">
        <View className="flex-row flex-wrap">
          {WEEKDAYS.map((label) => (
            <View
              key={label}
              style={{
                width: `${100 / 7}%`,
                alignItems: 'center',
                paddingVertical: 4,
              }}
            >
              <Text className="text-[10px] font-semibold text-gray-400">
                {label}
              </Text>
            </View>
          ))}

          {Array.from({ length: month.leadingBlanks }).map((_, index) => (
            <View
              key={`blank-${index}`}
              style={{ width: `${100 / 7}%`, padding: 3 }}
            >
              <View style={{ minHeight: 54 }} />
            </View>
          ))}

          {month.days.map((day) => {
            const state = days[day.key] ?? {
              type: day.weekday === 0 ? 'Weekend' : 'Working',
              label: null,
            };
            const color = DAY_CHIP_COLOR[state.type];
            const isToday = day.key === todayKey;
            const isChanged = pendingSet.has(day.key);

            return (
              <View
                key={day.key}
                style={{ width: `${100 / 7}%`, padding: 3 }}
              >
                <Pressable
                  onPress={() => setSheetKey(day.key)}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityLabel={`${day.day} ${MONTH_LABELS[monthIndex]} ${year}: ${state.type}${
                    state.label ? `, ${state.label}` : ''
                  }${isChanged ? ', unsaved change' : ''}`}
                  style={({ pressed }) => ({
                    minHeight: 54,
                    borderRadius: 10,
                    borderWidth: isChanged || isToday ? 1.5 : 1,
                    borderColor: isChanged
                      ? colors.accent
                      : isToday
                        ? color
                        : color + '33',
                    backgroundColor: color + '1A',
                    paddingVertical: 5,
                    paddingHorizontal: 2,
                    alignItems: 'center',
                    opacity: pressed ? 0.7 : saving ? 0.6 : 1,
                  })}
                >
                  <Text className="text-[13px] font-bold text-gray-900">
                    {day.day}
                  </Text>
                  {state.label ? (
                    <Text
                      className="text-[8px] text-gray-600 text-center"
                      numberOfLines={1}
                    >
                      {state.label}
                    </Text>
                  ) : null}
                  {isChanged || isToday ? (
                    <View
                      style={{
                        position: 'absolute',
                        top: 3,
                        right: 3,
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: isChanged ? colors.accent : color,
                      }}
                    />
                  ) : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      </Card>

      <Text className="mx-4 mt-3 text-xs text-gray-400 leading-4">
        Tap a day to change its type or label. A dot marks today; a blue dot
        marks an unsaved change.
      </Text>

      {sheetKey && sheetState ? (
        <CalendarDaySheet
          key={sheetKey}
          dateLabel={formatDayKeyLabel(sheetKey)}
          initialType={sheetState.type}
          initialLabel={sheetState.label}
          onApply={applyDay}
          onClose={() => setSheetKey(null)}
        />
      ) : null}
    </>
  );
};

export default YearCalendarView;
