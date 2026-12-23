import React, { useEffect } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useGetNotification, useMarkNotificationRead } from '@/src/hooks/useNotifications';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { CenteredLoader, ErrorState } from '@/components/ui/Feedback';
import { NOTIFICATION_TYPE_META } from '@/components/notifications/notificationMeta';

const formatFullTimestamp = (d: Date) =>
  `${d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })} · ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;

const NotificationDetailPage = () => {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';

  const { data, isLoading, isError, refetch } = useGetNotification(id);
  const { mutate: markRead } = useMarkNotificationRead();

  // Opening the detail screen is an explicit read even if the user arrived
  // here without going through the list row's press handler.
  useEffect(() => {
    if (data && !data.isRead) {
      markRead(data.id);
    }
  }, [data, markRead]);

  const meta = data ? NOTIFICATION_TYPE_META[data.type] : null;

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <View className="flex-row items-center px-4 pt-4 pb-3" style={{ gap: 10 }}>
        <Pressable
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace('/notification')
          }
          hitSlop={10}
          accessibilityLabel="Back"
        >
          <Feather name="chevron-left" size={24} color="#111827" />
        </Pressable>
        <Text className="text-2xl font-bold text-gray-900">Notification</Text>
      </View>

      {isLoading ? (
        <CenteredLoader label="Loading notification…" />
      ) : isError || !id || !data || !meta ? (
        <ErrorState
          title="Couldn't load this notification"
          subtitle="It may have been removed."
          onRetry={() => refetch()}
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: tabBarClearance }}
        >
          <View className="mx-4 mt-2 bg-white rounded-2xl border border-gray-100 p-5">
            <View className="flex-row items-center" style={{ gap: 10 }}>
              <View className="w-10 h-10 rounded-full bg-gray-100 items-center justify-center">
                <Feather name={meta.icon} size={18} color="#374151" />
              </View>
              <View
                className="rounded-full px-2.5 py-1"
                style={{ backgroundColor: meta.color + '1A' }}
              >
                <Text
                  className="text-[11px] font-semibold"
                  style={{ color: meta.color }}
                >
                  {meta.label}
                </Text>
              </View>
            </View>

            <Text className="text-xl font-bold text-gray-900 mt-4">
              {data.title}
            </Text>
            <Text className="text-xs text-gray-400 mt-2">
              {formatFullTimestamp(data.createdAt)}
            </Text>

            <View className="h-px bg-gray-100 my-4" />

            <Text className="text-[15px] text-gray-700 leading-6">
              {data.body}
            </Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

export default NotificationDetailPage;
