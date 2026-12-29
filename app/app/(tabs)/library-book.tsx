import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/src/hooks/useAuth';
import {
  useBook,
  useCreateReservation,
  useMyLoans,
  useMyReservations,
} from '@/src/hooks/useLibrary';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { formatCalendarDate, formatIstDateTime } from '@/src/libs/library';
import {
  Banner,
  Card,
  PrimaryButton,
} from '@/components/ui/Primitives';
import { CenteredLoader, ErrorState } from '@/components/ui/Feedback';
import { LibraryHeader } from '@/components/library/LibraryHeader';
import RequireLibraryAccess from '@/components/library/RequireLibraryAccess';

const FieldRow = ({ label, value }: { label: string; value: string }) => (
  <View className="flex-row justify-between py-2.5 border-b border-gray-100 last:border-b-0">
    <Text className="text-xs font-semibold text-gray-400 tracking-wide">
      {label.toUpperCase()}
    </Text>
    <Text className="text-sm text-gray-900 flex-1 text-right ml-3">
      {value}
    </Text>
  </View>
);

export default function LibraryBookScreen() {
  return (
    <RequireLibraryAccess>
      <LibraryBookScreenContent />
    </RequireLibraryAccess>
  );
}

function LibraryBookScreenContent() {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const params = useLocalSearchParams<{ bookId?: string }>();
  const bookId = typeof params.bookId === 'string' ? params.bookId : '';
  const { role } = useAuth();
  const canBorrow = role === 'Student';

  const query = useBook(bookId);
  const myLoans = useMyLoans({ active: true }, canBorrow);
  const myReservations = useMyReservations(canBorrow);
  const reserve = useCreateReservation();
  const [error, setError] = useState<string | null>(null);
  const [reserved, setReserved] = useState(false);

  const activeLoan = useMemo(
    () =>
      canBorrow
        ? (myLoans.data ?? []).find((loan) => loan.copy.book.id === bookId)
        : undefined,
    [canBorrow, myLoans.data, bookId],
  );
  const openReservation = useMemo(
    () =>
      canBorrow
        ? (myReservations.data ?? []).find(
            (reservation) =>
              reservation.bookId === bookId &&
              (reservation.status === 'Waiting' ||
                reservation.status === 'Ready'),
          )
        : undefined,
    [canBorrow, myReservations.data, bookId],
  );

  const book = query.data;

  const handleReserve = () => {
    setError(null);
    reserve.mutate(bookId, {
      onSuccess: () => setReserved(true),
      onError: (err) => setError(friendlyErrorMessage(err)),
    });
  };

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/library');
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
      <LibraryHeader title="Book details" onBack={back} />
      {query.isLoading ? (
        <CenteredLoader label="Loading book…" />
      ) : query.isError || !book ? (
        <ErrorState
          title="Couldn't load this book"
          subtitle={friendlyErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
        >
          <View className="mx-4 bg-white rounded-2xl border border-gray-100 p-4">
            <Text className="text-xl font-bold text-gray-900">{book.title}</Text>
            <Text className="text-sm text-gray-600 mt-1">
              {book.authors.join(', ')}
            </Text>
            <View className="flex-row mt-3">
              <View
                className="rounded-full px-3 py-1"
                style={{
                  backgroundColor:
                    (book.availableCopies ?? 0) > 0 ? '#16A34A1A' : '#6B72801A',
                }}
              >
                <Text
                  className="text-xs font-semibold"
                  style={{
                    color: (book.availableCopies ?? 0) > 0 ? '#16A34A' : '#6B7280',
                  }}
                >
                  {book.availableCopies ?? 0} of {book.totalCopies ?? 0} available
                </Text>
              </View>
            </View>
          </View>

          <Card className="mt-3 p-4">
            <FieldRow label="Category" value={book.category?.name ?? 'Uncategorised'} />
            <FieldRow label="ISBN" value={book.isbn ?? '—'} />
            <FieldRow label="Publisher" value={book.publisher ?? '—'} />
            <FieldRow label="Edition" value={book.edition ?? '—'} />
            <FieldRow label="Language" value={book.language ?? '—'} />
          </Card>

          <View className="mx-4 mt-4" style={{ gap: 10 }}>
            {activeLoan ? (
              <Banner tone="info" title="This book is with you">
                {`Due ${formatCalendarDate(activeLoan.dueDate)}.${
                  activeLoan.isOverdue
                    ? ` Overdue by ${activeLoan.daysOverdue} ${
                        activeLoan.daysOverdue === 1 ? 'day' : 'days'
                      }.`
                    : ''
                }`}
              </Banner>
            ) : openReservation ? (
              <Banner
                tone={openReservation.status === 'Ready' ? 'success' : 'info'}
                title={
                  openReservation.status === 'Ready'
                    ? 'Ready for pickup'
                    : 'Reservation waiting'
                }
              >
                {openReservation.status === 'Ready'
                  ? `Collect it before ${formatIstDateTime(
                      openReservation.expiresAt ?? null,
                    )}.`
                  : 'You already have a reservation for this title.'}
              </Banner>
            ) : canBorrow && (book.availableCopies ?? 0) > 0 ? (
              <Banner tone="info" title="Copies available">
                Reserve is only needed when no copy is available. Visit the
                library counter to borrow a copy.
              </Banner>
            ) : null}

            {reserved ? (
              <Banner tone="success" title="Reservation placed">
                You are on the waiting list. The library will hold a copy for
                you when one is returned.
              </Banner>
            ) : null}
            {error ? (
              <Banner tone="danger" title="Couldn't reserve this book">
                {error}
              </Banner>
            ) : null}

            {canBorrow &&
            !reserved &&
            !activeLoan &&
            !openReservation &&
            (book.availableCopies ?? 0) === 0 ? (
              <PrimaryButton
                label="Reserve this title"
                icon="bookmark"
                onPress={handleReserve}
                loading={reserve.isPending}
                disabled={reserve.isPending}
              />
            ) : null}

            {canBorrow && reserved ? (
              <PrimaryButton
                label="View my reservations"
                icon="bookmark"
                onPress={() => router.push('/library-reservations')}
              />
            ) : null}

            {canBorrow ? (
              <Pressable
                onPress={() => router.push('/library-my-books')}
                accessibilityRole="button"
                className="flex-row items-center justify-center py-2"
              >
                <Feather name="book-open" size={15} color="#2563EB" />
                <Text className="text-sm font-semibold text-blue-600 ml-2">
                  View my books
                </Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
