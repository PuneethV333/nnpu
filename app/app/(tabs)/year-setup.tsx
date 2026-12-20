import React, { useCallback, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { useSetupYear } from '@/src/hooks/useYearSetup';
import { getSchoolToday } from '@/src/libs/schoolDate';
import { defaultFixedHolidays } from '@/src/libs/schoolHolidays';
import { AdminGate } from '@/components/ui/AdminGate';
import { colors } from '@/constants/theme';
import type { SetupHoliday, SetupYearResult } from '@/src/types/yearSetup';
import SetupConfigureStep from '@/components/year-setup/SetupConfigureStep';
import SetupCalendarSummaryStep from '@/components/year-setup/SetupCalendarSummaryStep';
import SetupTimetablesStep from '@/components/year-setup/SetupTimetablesStep';

type Step = 1 | 2 | 3;

const STEP_LABELS: { step: Step; label: string }[] = [
  { step: 1, label: 'Sections' },
  { step: 2, label: 'Calendar' },
  { step: 3, label: 'Timetables' },
];

const YearSetupScreen = () => {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const defaultYear = getSchoolToday().year + 1;

  const [step, setStep] = useState<Step>(1);
  const [year, setYear] = useState(defaultYear);
  const [scienceSections, setScienceSections] = useState(2);
  const [commerceSections, setCommerceSections] = useState(2);
  const [copyStaffing, setCopyStaffing] = useState(true);
  const [holidays, setHolidays] = useState<SetupHoliday[]>(() =>
    defaultFixedHolidays(defaultYear),
  );
  const [result, setResult] = useState<SetupYearResult | null>(null);
  const [slotCounts, setSlotCounts] = useState<Record<string, number>>({});
  const [dirty, setDirty] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const dirtyRef = useRef(false);

  const {
    mutate: runSetup,
    isPending: submitting,
    error: setupError,
    reset: resetMutation,
  } = useSetupYear();

  const handleDirtyChange = useCallback((next: boolean) => {
    dirtyRef.current = next;
    setDirty(next);
  }, []);

  const handleSlotCountChange = useCallback(
    (sectionId: string, count: number) => {
      setSlotCounts((prev) => ({ ...prev, [sectionId]: count }));
    },
    [],
  );

  const resetWizard = useCallback(() => {
    const freshYear = getSchoolToday().year + 1;
    resetMutation();
    setStep(1);
    setYear(freshYear);
    setScienceSections(2);
    setCommerceSections(2);
    setCopyStaffing(true);
    setHolidays(defaultFixedHolidays(freshYear));
    setResult(null);
    setSlotCounts({});
    dirtyRef.current = false;
    setDirty(false);
    setResetSignal((value) => value + 1);
  }, [resetMutation]);

  const leave = useCallback(() => {
    resetWizard();
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }, [resetWizard, router]);

  const confirmLeave = useCallback((action: () => void) => {
    if (!dirtyRef.current) {
      action();
      return;
    }
    Alert.alert(
      'Unsaved changes',
      'Your timetable changes have not been saved.',
      [
        { text: 'Stay', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            dirtyRef.current = false;
            setDirty(false);
            setResetSignal((value) => value + 1);
            action();
          },
        },
      ],
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          if (!dirtyRef.current) return false;
          confirmLeave(leave);
          return true;
        },
      );
      return () => subscription.remove();
    }, [confirmLeave, leave]),
  );

  const handleChangeYear = (next: number) => {
    if (next === year) return;
    resetMutation();
    setYear(next);
    setHolidays(defaultFixedHolidays(next));
  };

  const handleSubmit = () => {
    if (submitting) return;
    runSetup(
      {
        year,
        scienceSections,
        commerceSections,
        copyStaffing,
        holidays,
      },
      {
        onSuccess: (data) => {
          setResult(data);
          const counts: Record<string, number> = {};
          data.allSectionsForYear.forEach((s) => {
            counts[s.id] = s.slotCount;
          });
          setSlotCounts(counts);
          setStep(2);
        },
      },
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <View className="flex-row items-center px-4 pt-4 pb-3" style={{ gap: 10 }}>
        <Pressable
          onPress={() => confirmLeave(leave)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Feather name="chevron-left" size={24} color="#111827" />
        </Pressable>
        <View className="flex-1">
          <Text className="text-2xl font-bold text-gray-900">
            New Year Setup
          </Text>
          <Text className="text-xs text-gray-500">Admin</Text>
        </View>
        {dirty ? (
          <View className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1">
            <Text className="text-[11px] font-semibold text-amber-700">
              Unsaved
            </Text>
          </View>
        ) : null}
      </View>

      <View className="flex-row mx-4 mb-3" style={{ gap: 8 }}>
        {STEP_LABELS.map((item) => {
          const active = item.step === step;
          const completed = item.step < step;
          return (
            <View
              key={item.step}
              className="flex-1 rounded-full py-1.5 px-2 items-center"
              style={{
                backgroundColor: active
                  ? colors.accent
                  : completed
                    ? '#DCFCE7'
                    : '#E5E7EB',
              }}
            >
              <Text
                className="text-[11px] font-semibold"
                style={{
                  color: active
                    ? '#FFFFFF'
                    : completed
                      ? '#166534'
                      : '#4B5563',
                }}
              >
                {item.step}. {item.label}
              </Text>
            </View>
          );
        })}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
       contentContainerStyle={{ paddingBottom: tabBarClearance + 45 }}
      >
        {step === 1 ? (
          <SetupConfigureStep
            year={year}
            onChangeYear={handleChangeYear}
            scienceSections={scienceSections}
            onChangeScience={setScienceSections}
            commerceSections={commerceSections}
            onChangeCommerce={setCommerceSections}
            copyStaffing={copyStaffing}
            onChangeCopyStaffing={setCopyStaffing}
            holidays={holidays}
            onChangeHolidays={setHolidays}
            submitting={submitting}
            error={setupError}
            onSubmit={handleSubmit}
          />
        ) : null}

        {step === 2 && result ? (
          <SetupCalendarSummaryStep
            result={result}
            onContinue={() => setStep(3)}
          />
        ) : null}

        {step === 3 && result ? (
          <SetupTimetablesStep
            yearLabel={result.academicYear.label}
            sections={result.allSectionsForYear}
            slotCounts={slotCounts}
            onSlotCountChange={handleSlotCountChange}
            resetSignal={resetSignal}
            onDirtyChange={handleDirtyChange}
            onFinish={() => confirmLeave(leave)}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

export default function YearSetupRoute() {
  return (
    <AdminGate>
      <YearSetupScreen />
    </AdminGate>
  );
}
