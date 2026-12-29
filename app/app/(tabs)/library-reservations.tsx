import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCancelReservation, useMyReservations } from '@/src/hooks/useLibrary';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { formatIstDateTime, reservationStatusTone } from '@/src/libs/library';
import { Banner, Pill } from '@/components/ui/Primitives';
import { CenteredLoader, EmptyState, ErrorState } from '@/components/ui/Feedback';
import { LibraryHeader } from '@/components/library/LibraryHeader';
import RequireLibraryAccess from '@/components/library/RequireLibraryAccess';
import type { BookReservation } from '@/src/types/library';

export default function ReservationsScreen() {
  return (
    <RequireLibraryAccess>
      <ReservationsScreenContent />
    </RequireLibraryAccess>
  );
}

function ReservationsScreenContent() {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const params = useLocalSearchParams<{ reservationId?: string }>();
  const highlightId =
    typeof params.reservationId === 'string' ? params.reservationId : '';

  const query = useMyReservations();
  const cancel = useCancelReservation();
  const [error, setError] = useState<string | null>(null);

  const reservations = query.data ?? [];

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/library');
  };

  const confirmCancel = (reservation: BookReservation) => {
    setError(null);
    Alert.alert(
      'Cancel reservation',
      `Cancel your reservation for "${reservation.book.title}"?`,
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Cancel reservation',
          style: 'destructive',
          onPress: () =>
            cancel.mutate(reservation.id, {
              onError: (err) => setError(friendlyErrorMessage(err)),
            }),
        },
      ],
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <LibraryHeader
        title="Reservations"
        subtitle="Titles you are waiting for and copies ready to collect."
        onBack={back}
      />
      {error ? (
        <View className="mx-4 mb-2">
          <Banner tone="danger" title="Couldn't cancel reservation">
            {error}
          </Banner>
        </View>
      ) : null}

      {query.isLoading ? (
        <CenteredLoader label="Loading reservations…" />
      ) : query.isError ? (
        <ErrorState
          title="Couldn't load your reservations"
          subtitle={friendlyErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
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
          {reservations.length === 0 ? (
            <EmptyState
              icon="bookmark"
              title="No reservations"
              subtitle="Reserve a title from the catalogue when every copy is out."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {reservations.map((reservation) => {
                const open =
                  reservation.status === 'Waiting' ||
                  reservation.status === 'Ready';
                const highlighted = highlightId === reservation.id;
                return (
                  <View
                    key={reservation.id}
                    style={{
                      marginHorizontal: 16,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: highlighted ? '#2563EB' : '#F3F4F6',
                      backgroundColor: '#FFFFFF',
                      padding: 14,
                    }}
                  >
                    <View className="flex-row items-start justify-between">
                      <View className="flex-1 pr-2">
                        <Text className="text-[15px] font-semibold text-gray-900">
                          {reservation.book.title}
                        </Text>
                        <Text className="text-sm text-gray-600 mt-0.5">
                          {reservation.book.authors.join(', ')}
                        </Text>
                        {reservation.book.isbn ? (
                          <Text className="text-xs text-gray-400 mt-0.5">
                            ISBN {reservation.book.isbn}
                          </Text>
                        ) : null}
                      </View>
                      <Pill
                        label={reservation.status}
                        color={reservationStatusTone(reservation.status)}
                      />
                    </View>

                    {reservation.status === 'Ready' ? (
                      <View className="mt-3 rounded-xl bg-green-50 border border-green-100 p-3">
                        <Text className="text-sm font-semibold text-green-800">
                          Ready for pickup
                        </Text>
                        <Text className="text-xs text-green-800 mt-1 leading-5">
                          Collect your copy
                          {reservation.copy
                            ? ` (accession ${reservation.copy.accessionNumber})`
                            : ''}{' '}
                          before {formatIstDateTime(reservation.expiresAt ?? null)}.
                        </Text>
                      </View>
                    ) : reservation.status === 'Waiting' ? (
                      <Text className="text-sm text-gray-600 mt-3 leading-5">
                        Waiting for a copy to be returned. Reserved{' '}
                        {formatIstDateTime(reservation.createdAt)}.
                      </Text>
                    ) : (
                      <Text className="text-sm text-gray-600 mt-3">
                        {reservation.status} · reserved{' '}
                        {formatIstDateTime(reservation.createdAt)}
                      </Text>
                    )}

                    {open ? (
                      <Pressable
                        onPress={() => confirmCancel(reservation)}
                        disabled={cancel.isPending}
                        accessibilityRole="button"
                        accessibilityState={{
                          disabled: cancel.isPending,
                        }}
                        style={({ pressed }) => ({
                          marginTop: 12,
                          alignSelf: 'flex-start',
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: '#E5E7EB',
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          backgroundColor: pressed ? '#F3F4F6' : '#FFFFFF',
                          opacity: cancel.isPending ? 0.5 : 1,
                        })}
                      >
                        <Text className="text-xs font-semibold text-gray-700">
                          Cancel reservation
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
