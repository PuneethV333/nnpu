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
import { AdminGate } from '@/components/ui/AdminGate';
import { PillTabs } from '@/components/ui/Primitives';
import PeriodsTab from '@/components/timetable-page/PeriodsTab';
import SectionTimetableTab from '@/components/timetable-page/SectionTimetableTab';

type TimetableTab = 'periods' | 'sections';

const TABS: { value: TimetableTab; label: string }[] = [
  { value: 'periods', label: 'Periods' },
  { value: 'sections', label: 'Section timetable' },
];

const TimetableAdminScreen = () => {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const [tab, setTab] = useState<TimetableTab>('periods');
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

  const confirmLeave = useCallback(
    (action: () => void) => {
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
    },
    [],
  );

  const switchTab = (next: TimetableTab) => {
    if (next === tab) return;
    confirmLeave(() => setTab(next));
  };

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
          <Text className="text-2xl font-bold text-gray-900">Timetable</Text>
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

      <View className="mb-2">
        <PillTabs options={TABS} value={tab} onChange={switchTab} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: tabBarClearance + 45 }}
      >
        {tab === 'periods' ? <PeriodsTab /> : null}
        {tab === 'sections' ? (
          <SectionTimetableTab
            resetSignal={resetSignal}
            onDirtyChange={handleDirtyChange}
            onOpenPeriods={() => switchTab('periods')}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

export default function TimetableAdminRoute() {
  return (
    <AdminGate>
      <TimetableAdminScreen />
    </AdminGate>
  );
}
