import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import RequireInventoryAccess from '@/components/inventory/RequireInventoryAccess';
import {
  InventoryHeader,
  useInventoryBack,
} from '@/components/inventory/InventoryHeader';
import { InventoryLocationFormSheet } from '@/components/inventory/InventoryRoomSheets';
import {
  Banner,
  Pill,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import { useInventoryLocations } from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';

export default function InventoryRoomsScreen() {
  return (
    <RequireInventoryAccess>
      <InventoryRoomsContent />
    </RequireInventoryAccess>
  );
}

function InventoryRoomsContent() {
  const router = useRouter();
  const back = useInventoryBack();
  const tabBarClearance = useTabBarClearance();
  const query = useInventoryLocations(true);
  const locations = query.data ?? [];
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title="Rooms & labs"
        subtitle="Items placed in classrooms, labs and offices."
        onBack={back}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor="#2563EB"
          />
        }
      >
        {notice ? (
          <View className="mx-4 mb-3">
            <Banner tone="success" title="Done">
              {notice}
            </Banner>
          </View>
        ) : null}

        <View className="mx-4 mb-3">
          <PrimaryButton
            label="Add room"
            icon="plus"
            onPress={() => setCreating(true)}
          />
        </View>

        {query.isLoading ? (
          <CenteredLoader label="Loading rooms…" />
        ) : query.isError ? (
          <ErrorState
            title="Couldn't load rooms"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : locations.length === 0 ? (
          <EmptyState
            icon="map-pin"
            title="No rooms yet"
            subtitle="Add a classroom, lab or office to start placing items."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {locations.map((location) => (
              <Pressable
                key={location.id}
                onPress={() =>
                  router.push({
                    pathname: '/inventory-room',
                    params: { locationId: location.id },
                  })
                }
                accessibilityRole="button"
                style={({ pressed }) => ({
                  marginHorizontal: 16,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#F3F4F6',
                  backgroundColor: pressed ? '#F9FAFB' : '#FFFFFF',
                  padding: 14,
                })}
              >
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-2">
                    <Text className="text-[15px] font-semibold text-gray-900">
                      {location.name}
                    </Text>
                    <Text className="text-xs text-gray-500 mt-0.5">
                      {location.type} · {location.itemCount} item
                      {location.itemCount === 1 ? '' : 's'} ·{' '}
                      {location.totalUnits} unit
                      {location.totalUnits === 1 ? '' : 's'}
                    </Text>
                    <Text className="text-xs text-gray-400 mt-0.5">
                      In charge: {location.inCharge?.name ?? 'Unassigned'}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={18} color="#9CA3AF" />
                </View>
                <View className="flex-row mt-2" style={{ gap: 6 }}>
                  <Pill
                    label={location.isActive ? 'Active' : 'Inactive'}
                    color={location.isActive ? '#16A34A' : '#6B7280'}
                  />
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      {creating ? (
        <InventoryLocationFormSheet
          onClose={() => setCreating(false)}
          onSaved={(message) => setNotice(message)}
        />
      ) : null}
    </SafeAreaView>
  );
}
