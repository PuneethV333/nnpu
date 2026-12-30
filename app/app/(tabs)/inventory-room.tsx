import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import RequireInventoryAccess from '@/components/inventory/RequireInventoryAccess';
import {
  InventoryHeader,
  useInventoryBack,
} from '@/components/inventory/InventoryHeader';
import {
  InventoryLocationFormSheet,
  InventoryRoomActionSheet,
  type RoomActionMode,
} from '@/components/inventory/InventoryRoomSheets';
import {
  Banner,
  Card,
  Pill,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  CenteredLoader,
  ErrorState,
} from '@/components/ui/Feedback';
import {
  useDeactivateInventoryLocation,
  useInventoryLocation,
  useInventoryLocations,
  useReactivateInventoryLocation,
} from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import type { InventoryLocationItem } from '@/src/types/inventory';

export default function InventoryRoomScreen() {
  return (
    <RequireInventoryAccess>
      <InventoryRoomContent />
    </RequireInventoryAccess>
  );
}

function InventoryRoomContent() {
  const back = useInventoryBack();
  const tabBarClearance = useTabBarClearance();
  const params = useLocalSearchParams<{ locationId?: string }>();
  const locationId = typeof params.locationId === 'string' ? params.locationId : '';

  const query = useInventoryLocation(locationId);
  const locationsQuery = useInventoryLocations(true);
  const location = query.data;
  const locations = useMemo(
    () => locationsQuery.data ?? [],
    [locationsQuery.data],
  );

  const deactivate = useDeactivateInventoryLocation();
  const reactivate = useReactivateInventoryLocation();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roomAction, setRoomAction] = useState<{
    mode: RoomActionMode;
    item?: InventoryLocationItem;
  } | null>(null);

  const confirmToggleActive = () => {
    if (!location) return;
    setError(null);
    if (location.isActive) {
      Alert.alert(
        'Deactivate room',
        `Deactivate ${location.name}? A room still holding items or with pending write-off requests cannot be deactivated.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Deactivate',
            style: 'destructive',
            onPress: () => {
              deactivate.mutate(location.id, {
                onSuccess: () => setNotice(`${location.name} deactivated.`),
                onError: (err) => setError(friendlyErrorMessage(err)),
              });
            },
          },
        ],
      );
    } else {
      Alert.alert(
        'Reactivate room',
        `Reactivate ${location.name}? Items can be placed or moved into it again.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Reactivate',
            onPress: () => {
              reactivate.mutate(location.id, {
                onSuccess: () => setNotice(`${location.name} reactivated.`),
                onError: (err) => setError(friendlyErrorMessage(err)),
              });
            },
          },
        ],
      );
    }
  };

  if (query.isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <InventoryHeader title="Room" onBack={back} />
        <CenteredLoader label="Loading room…" />
      </SafeAreaView>
    );
  }

  if (query.isError || !location) {
    return (
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <InventoryHeader title="Room" onBack={back} />
        <ErrorState
          title="Couldn't load this room"
          subtitle={friendlyErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      </SafeAreaView>
    );
  }

  const toggling = deactivate.isPending || reactivate.isPending;

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <InventoryHeader
        title={location.name}
        subtitle={`${location.type} · ${location.isActive ? 'Active' : 'Inactive'}`}
        onBack={back}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching || locationsQuery.isRefetching}
            onRefresh={() => {
              void query.refetch();
              void locationsQuery.refetch();
            }}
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
        {error ? (
          <View className="mx-4 mb-3">
            <Banner tone="danger" title="Action failed">
              {error}
            </Banner>
          </View>
        ) : null}
        {!location.isActive ? (
          <View className="mx-4 mb-3">
            <Banner tone="info" title="Inactive room">
              Items cannot be placed or moved into this room while it is
              inactive. Reactivate it to use it again.
            </Banner>
          </View>
        ) : null}

        <Card className="mx-4 p-4">
          <View className="flex-row flex-wrap mb-2" style={{ gap: 6 }}>
            <Pill
              label={location.isActive ? 'Active' : 'Inactive'}
              color={location.isActive ? '#16A34A' : '#6B7280'}
            />
            <Pill label={location.type} color="#2563EB" />
          </View>
          <Text className="text-3xl font-bold text-gray-900">
            {location.totalUnits}{' '}
            <Text className="text-base font-medium text-gray-500">
              unit{location.totalUnits === 1 ? '' : 's'} held
            </Text>
          </Text>
          <Text className="text-xs text-gray-500 mt-1">
            Across {location.itemCount} different item
            {location.itemCount === 1 ? '' : 's'} · In charge:{' '}
            {location.inCharge?.name ?? 'Unassigned'}
          </Text>
        </Card>

        <View className="mx-4 mt-3" style={{ gap: 8 }}>
          <View className="flex-row" style={{ gap: 8 }}>
            <View className="flex-1">
              <PrimaryButton
                label="Edit room"
                icon="edit-2"
                tone="neutral"
                onPress={() => setEditing(true)}
              />
            </View>
            <View className="flex-1">
              <PrimaryButton
                label={location.isActive ? 'Deactivate' : 'Reactivate'}
                icon={location.isActive ? 'archive' : 'rotate-ccw'}
                tone="neutral"
                loading={toggling}
                disabled={toggling}
                onPress={confirmToggleActive}
              />
            </View>
          </View>
          <PrimaryButton
            label="Place item in this room"
            icon="plus"
            disabled={!location.isActive}
            onPress={() => setRoomAction({ mode: 'place' })}
          />
        </View>

        <View className="px-4 mt-5 mb-2 flex-row items-center justify-between">
          <Text className="text-base font-semibold text-gray-900">
            Items in this room
          </Text>
          <Text className="text-xs text-gray-500">
            {location.items.length} line
            {location.items.length === 1 ? '' : 's'}
          </Text>
        </View>

        {location.items.length === 0 ? (
          <Card className="mx-4 p-4">
            <Text className="text-sm text-gray-500">
              Nothing is currently held in this room.
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {location.items.map((item) => (
              <View
                key={item.itemId}
                style={{
                  marginHorizontal: 16,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#F3F4F6',
                  backgroundColor: '#FFFFFF',
                  padding: 14,
                }}
              >
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-2">
                    <Text className="text-[15px] font-semibold text-gray-900">
                      {item.name}
                    </Text>
                    <Text className="text-xs text-gray-500 mt-0.5">
                      {item.category?.name ?? 'Uncategorised'}
                    </Text>
                  </View>
                  <Text className="text-sm font-semibold text-gray-900 tabular-nums">
                    {item.quantity} {item.unit}
                  </Text>
                </View>
                <View className="flex-row flex-wrap mt-3" style={{ gap: 8 }}>
                  <Pressable
                    onPress={() => setRoomAction({ mode: 'send-back', item })}
                    accessibilityRole="button"
                    style={{
                      flex: 1,
                      minWidth: 90,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: '#E5E7EB',
                      paddingVertical: 8,
                      paddingHorizontal: 8,
                    }}
                  >
                    <Feather name="corner-up-left" size={13} color="#374151" />
                    <Text className="text-xs font-semibold text-gray-700">
                      Send back
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setRoomAction({ mode: 'move', item })}
                    accessibilityRole="button"
                    style={{
                      flex: 1,
                      minWidth: 90,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: '#E5E7EB',
                      paddingVertical: 8,
                      paddingHorizontal: 8,
                    }}
                  >
                    <Feather name="repeat" size={13} color="#374151" />
                    <Text className="text-xs font-semibold text-gray-700">
                      Move
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setRoomAction({ mode: 'write-off', item })}
                    accessibilityRole="button"
                    style={{
                      flex: 1,
                      minWidth: 90,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: '#FECACA',
                      backgroundColor: '#FEF2F2',
                      paddingVertical: 8,
                      paddingHorizontal: 8,
                    }}
                  >
                    <Feather name="trash-2" size={13} color="#B91C1C" />
                    <Text className="text-xs font-semibold text-red-700">
                      Write off
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {editing ? (
        <InventoryLocationFormSheet
          location={location}
          onClose={() => setEditing(false)}
          onSaved={(message) => setNotice(message)}
        />
      ) : null}
      {roomAction ? (
        <InventoryRoomActionSheet
          mode={roomAction.mode}
          location={location}
          item={
            roomAction.item
              ? {
                  id: roomAction.item.itemId,
                  name: roomAction.item.name,
                  unit: roomAction.item.unit,
                }
              : undefined
          }
          destinations={locations}
          onClose={() => setRoomAction(null)}
          onSuccess={(message) => setNotice(message)}
        />
      ) : null}
    </SafeAreaView>
  );
}
