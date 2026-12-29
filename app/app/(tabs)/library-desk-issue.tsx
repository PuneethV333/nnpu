import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '@/src/hooks/useAuth';
import { useIssueLoan, useSearchBorrowers } from '@/src/hooks/useLibrary';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { formatCalendarDate } from '@/src/libs/library';
import {
  Banner,
  BottomSheet,
  FieldLabel,
  PrimaryButton,
} from '@/components/ui/Primitives';
import RequireLibraryStaff from '@/components/library/RequireLibraryStaff';
import {
  LibraryHeader,
  useLibraryBack,
} from '@/components/library/LibraryHeader';
import type { BookLoan, Borrower } from '@/src/types/library';

const borrowerMeta = (borrower: Borrower): string => {
  const parts: string[] = [borrower.role];
  if (borrower.section) {
    parts.push(
      `${borrower.section.name} (${borrower.section.academicYearLabel})`,
    );
  }
  if (borrower.authId) parts.push(borrower.authId);
  return parts.join(' · ');
};

const PagerButton = ({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityState={{ disabled: !!disabled }}
    style={({ pressed }) => ({
      borderRadius: 10,
      borderWidth: 1,
      borderColor: '#E5E7EB',
      backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
      paddingHorizontal: 12,
      paddingVertical: 7,
      opacity: disabled ? 0.45 : 1,
    })}
  >
    <Text className="text-xs font-semibold text-gray-700">{label}</Text>
  </Pressable>
);

export default function DeskIssueScreen() {
  const back = useLibraryBack();
  const { user, role } = useAuth();
  const isAdmin = role === 'Admin';

  const issue = useIssueLoan();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedBorrower, setSelectedBorrower] = useState<Borrower | null>(
    null,
  );
  const [accessionNumber, setAccessionNumber] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<BookLoan | null>(null);
  const accessionRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const borrowerParams = useMemo(
    () => ({
      search: search || undefined,
      page,
    }),
    [search, page],
  );
  const borrowersQuery = useSearchBorrowers(borrowerParams, pickerOpen);
  const borrowers = useMemo(
    () => borrowersQuery.data?.items ?? [],
    [borrowersQuery.data],
  );
  const totalPages = borrowersQuery.data?.totalPages ?? 0;

  const selfSelected =
    !!user && selectedBorrower?.userId === user.id && !isAdmin;

  const handleSubmit = () => {
    setError(null);
    const accession = accessionNumber.trim();
    if (!selectedBorrower) {
      setError('Choose a borrower first.');
      return;
    }
    if (selfSelected) {
      setError('Librarians cannot issue books to themselves.');
      return;
    }
    if (!accession) {
      setError('Enter the accession number printed on the copy.');
      return;
    }
    issue.mutate(
      { accessionNumber: accession, borrowerId: selectedBorrower.userId },
      {
        onSuccess: (loan) => {
          setIssued(loan);
          setAccessionNumber('');
          setError(null);
          accessionRef.current?.focus();
        },
        onError: (err) => {
          setError(friendlyErrorMessage(err));
          accessionRef.current?.focus();
        },
      },
    );
  };

  return (
    <RequireLibraryStaff>
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <LibraryHeader
          title="Issue a book"
          subtitle="Select a borrower, then type the accession number and confirm."
          onBack={back}
        />
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 32 }}
        >
          {issued ? (
            <View className="mx-4 mb-3">
              <Banner tone="success" title="Book issued">
                {`${issued.copy.book.title} (accession ${
                  issued.copy.accessionNumber
                }) to ${
                  issued.borrower.details?.name ?? 'borrower'
                } — due ${formatCalendarDate(issued.dueDate)}.`}
              </Banner>
            </View>
          ) : null}

          {error ? (
            <View className="mx-4 mb-3">
              <Banner tone="danger" title="Couldn't issue this book">
                {error}
              </Banner>
            </View>
          ) : null}

          <View className="mx-4 bg-white rounded-2xl border border-gray-100 p-4">
            <Text className="text-base font-semibold text-gray-900 mb-3">
              Issue form
            </Text>

            <FieldLabel>Borrower</FieldLabel>
            <Pressable
              onPress={() => setPickerOpen(true)}
              disabled={issue.isPending}
              accessibilityRole="button"
              className="rounded-xl border border-gray-200 bg-white px-3 py-3 mb-3 flex-row items-center justify-between"
            >
              <View className="flex-1 pr-2">
                <Text
                  className={`text-[15px] ${
                    selectedBorrower ? 'text-gray-900' : 'text-gray-400'
                  }`}
                >
                  {selectedBorrower
                    ? selectedBorrower.name ?? 'Unnamed borrower'
                    : 'Search and select a borrower…'}
                </Text>
                {selectedBorrower ? (
                  <Text className="text-xs text-gray-500 mt-0.5">
                    {borrowerMeta(selectedBorrower)}
                  </Text>
                ) : null}
              </View>
              <Feather name="chevron-down" size={18} color="#9CA3AF" />
            </Pressable>
            {selectedBorrower ? (
              <Pressable
                onPress={() => setSelectedBorrower(null)}
                disabled={issue.isPending}
                className="mb-4 self-start"
              >
                <Text className="text-xs font-semibold text-blue-600">
                  Clear borrower
                </Text>
              </Pressable>
            ) : (
              <View className="mb-4" />
            )}

            <FieldLabel>Accession number</FieldLabel>
            <TextInput
              ref={accessionRef}
              value={accessionNumber}
              onChangeText={setAccessionNumber}
              placeholder="e.g. ACC-0001"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={handleSubmit}
              editable={!issue.isPending}
              accessibilityLabel="Accession number"
              className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[15px] text-gray-900 mb-1"
            />
            <Text className="text-xs text-gray-400 mb-4">
              Type the accession number printed on the copy (no barcode scanner
              needed).
            </Text>

            {selfSelected ? (
              <View className="mb-3">
                <Banner tone="warning" title="Self-issue is not allowed">
                  Librarians cannot issue books to themselves. Choose another
                  borrower or ask an Admin.
                </Banner>
              </View>
            ) : null}

            <PrimaryButton
              label={issue.isPending ? 'Issuing…' : 'Confirm issue'}
              icon="check"
              onPress={handleSubmit}
              loading={issue.isPending}
              disabled={
                issue.isPending ||
                !selectedBorrower ||
                selfSelected ||
                !accessionNumber.trim()
              }
            />
          </View>

          {issued ? (
            <View className="mx-4 mt-4 rounded-2xl border border-gray-100 bg-white p-3">
              <Text className="text-xs text-gray-500">
                Last issue: {issued.copy.book.title} · borrower{' '}
                {issued.borrower.details?.name ?? '—'} · due{' '}
                {formatCalendarDate(issued.dueDate)}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        {pickerOpen ? (
          <BottomSheet
            title="Choose borrower"
            subtitle="Active students and teachers from all sections"
            onClose={() => setPickerOpen(false)}
          >
            <TextInput
              value={searchInput}
              onChangeText={setSearchInput}
              placeholder="Search by name or auth ID"
              placeholderTextColor="#9CA3AF"
              autoCorrect={false}
              autoCapitalize="none"
              accessibilityLabel="Search borrowers"
              className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[15px] text-gray-900 mb-3"
            />

            {borrowersQuery.isLoading ? (
              <Text className="text-xs text-gray-400 mb-2">
                Loading borrowers…
              </Text>
            ) : borrowersQuery.isError ? (
              <Pressable
                onPress={() => void borrowersQuery.refetch()}
                className="mb-2"
              >
                <Text className="text-xs text-red-600">
                  {friendlyErrorMessage(borrowersQuery.error)} Tap to retry.
                </Text>
              </Pressable>
            ) : borrowers.length === 0 ? (
              <Text className="text-sm text-gray-500 py-4">
                {search
                  ? 'No active students or teachers match this search.'
                  : 'No active borrowers found.'}
              </Text>
            ) : (
              <View style={{ gap: 8 }}>
                {borrowers.map((borrower) => {
                  const blocked = borrower.userId === user?.id && !isAdmin;
                  const selected =
                    borrower.userId === selectedBorrower?.userId;
                  return (
                    <Pressable
                      key={borrower.userId}
                      disabled={blocked}
                      onPress={() => {
                        setSelectedBorrower(borrower);
                        setPickerOpen(false);
                        setError(null);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: blocked, selected }}
                      style={({ pressed }) => ({
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: selected ? '#2563EB' : '#E5E7EB',
                        backgroundColor: pressed ? '#F3F4F6' : '#FFFFFF',
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        opacity: blocked ? 0.5 : 1,
                      })}
                    >
                      <Text className="text-[15px] font-medium text-gray-900">
                        {borrower.name ?? 'Unnamed borrower'}
                        {blocked ? ' (you — cannot issue to yourself)' : ''}
                      </Text>
                      <Text className="text-xs text-gray-500 mt-0.5">
                        {borrowerMeta(borrower)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {totalPages > 1 ? (
              <View className="flex-row items-center justify-between mt-3">
                <PagerButton
                  label="Previous"
                  disabled={page <= 1 || borrowersQuery.isFetching}
                  onPress={() => setPage((prev) => Math.max(1, prev - 1))}
                />
                <Text className="text-xs text-gray-500">
                  Page {page} of {totalPages}
                </Text>
                <PagerButton
                  label="Next"
                  disabled={page >= totalPages || borrowersQuery.isFetching}
                  onPress={() => setPage((prev) => prev + 1)}
                />
              </View>
            ) : null}
          </BottomSheet>
        ) : null}
      </SafeAreaView>
    </RequireLibraryStaff>
  );
}
