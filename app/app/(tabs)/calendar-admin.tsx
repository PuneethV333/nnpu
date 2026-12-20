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
import { getSchoolToday } from '@/src/libs/schoolDate';
import { AdminGate } from '@/components/ui/AdminGate';
import YearCalendarView from '@/components/calendar-page/YearCalendarView';

const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

const CalendarAdminScreen = () => {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const today = getSchoolToday();
  const [year, setYear] = useState(today.year);
  const [monthIndex, setMonthIndex] = useState(today.month - 1);
  const [dirty, setDirty] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const dirtyRef = useRef(false);

  const handleDirtyChange = useCallback((next: boolean) => {
    dirtyRef.current = next;
    setDirty(next);
  }, []);

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }, [router]);

  const confirmLeave = useCallback((action: () => void) => {
    if (!dirtyRef.current) {
      action();
      return;
    }
    Alert.alert(
      'Unsaved changes',
      'Your calendar changes have not been saved.',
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

  const changeYear = (next: number) => {
    if (next === year || next < MIN_YEAR || next > MAX_YEAR) return;
    confirmLeave(() => setYear(next));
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
            Academic Calendar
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

      <View className="flex-row items-center justify-between mx-4 mt-1 mb-2">
        <Pressable
          onPress={() => changeYear(year - 1)}
          disabled={year <= MIN_YEAR}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Previous year"
          style={({ pressed }) => ({
            width: 36,
            height: 36,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: year <= MIN_YEAR ? '#F3F4F6' : '#E5E7EB',
            backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: year <= MIN_YEAR ? 0.4 : 1,
          })}
        >
          <Feather
            name="chevron-left"
            size={18}
            color={year <= MIN_YEAR ? '#D1D5DB' : '#374151'}
          />
        </Pressable>

        <View className="items-center">
          <Text className="text-lg font-bold text-gray-900">{year}</Text>
          {year === today.year ? (
            <Text className="text-[11px] text-blue-600">This year</Text>
          ) : (
            <Pressable
              onPress={() => changeYear(today.year)}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text className="text-[11px] font-semibold text-blue-600">
                Back to {today.year}
              </Text>
            </Pressable>
          )}
        </View>

        <Pressable
          onPress={() => changeYear(year + 1)}
          disabled={year >= MAX_YEAR}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Next year"
          style={({ pressed }) => ({
            width: 36,
            height: 36,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: year >= MAX_YEAR ? '#F3F4F6' : '#E5E7EB',
            backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: year >= MAX_YEAR ? 0.4 : 1,
          })}
        >
          <Feather
            name="chevron-right"
            size={18}
            color={year >= MAX_YEAR ? '#D1D5DB' : '#374151'}
          />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: tabBarClearance }}
      >
        <YearCalendarView
          key={year}
          year={year}
          monthIndex={monthIndex}
          onChangeMonth={setMonthIndex}
          resetSignal={resetSignal}
          onDirtyChange={handleDirtyChange}
        />
      </ScrollView>
    </SafeAreaView>
  );
};

export default function CalendarAdminRoute() {
  return (
    <AdminGate>
      <CalendarAdminScreen />
    </AdminGate>
  );
}
