import React, { useMemo, useRef, useState } from 'react';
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
import { useIssueLoan } from '@/src/hooks/useLibrary';
import { useGetAllSections } from '@/src/hooks/useSections';
import { useGetStudents } from '@/src/hooks/useStudents';
import { useGetTeachers } from '@/src/hooks/useUsers';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { formatCalendarDate } from '@/src/libs/library';
import {
  Banner,
  BottomSheet,
  FieldLabel,
  PrimaryButton,
} from '@/components/ui/Primitives';
import SectionChips from '@/components/ui/SectionChips';
import RequireLibraryStaff from '@/components/library/RequireLibraryStaff';
import {
  LibraryHeader,
  useLibraryBack,
} from '@/components/library/LibraryHeader';
import type { BookLoan } from '@/src/types/library';

type BorrowerOption = {
  id: string;
  name: string;
  kind: 'Student' | 'Teacher';
};

export default function DeskIssueScreen() {
  const back = useLibraryBack();
  const { user, role } = useAuth();
  const isAdmin = role === 'Admin';

  const sectionsQuery = useGetAllSections();
  const teachersQuery = useGetTeachers();
  const issue = useIssueLoan();

  const [sectionId, setSectionId] = useState('');
  const [borrowerId, setBorrowerId] = useState('');
  const [accessionNumber, setAccessionNumber] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<BookLoan | null>(null);
  const accessionRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const studentsQuery = useGetStudents(sectionId);
  const sections = useMemo(() => sectionsQuery.data ?? [], [sectionsQuery.data]);

  const borrowers = useMemo<BorrowerOption[]>(() => {
    const list: BorrowerOption[] = [];
    for (const student of studentsQuery.data ?? []) {
      list.push({
        id: student.id,
        name: student.name ?? 'Unnamed student',
        kind: 'Student',
      });
    }
    if (isAdmin) {
      for (const teacher of teachersQuery.data ?? []) {
        list.push({
          id: teacher.id,
          name: teacher.name,
          kind: 'Teacher',
        });
      }
    }
    return list;
  }, [studentsQuery.data, teachersQuery.data, isAdmin]);

  const selectedBorrower = borrowers.find((b) => b.id === borrowerId);
  const selfSelected = !!user && borrowerId === user.id && !isAdmin;
  const selectedSection = sections.find((s) => s.id === sectionId);

  const handleSubmit = () => {
    setError(null);
    const accession = accessionNumber.trim();
    if (!borrowerId) {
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
      { accessionNumber: accession, borrowerId },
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

            <FieldLabel>Section (students)</FieldLabel>
            {sectionsQuery.isLoading ? (
              <Text className="text-xs text-gray-400 mb-4">
                Loading sections…
              </Text>
            ) : sectionsQuery.isError ? (
              <Pressable
                onPress={() => void sectionsQuery.refetch()}
                className="mb-4"
              >
                <Text className="text-xs text-red-600">
                  {friendlyErrorMessage(sectionsQuery.error)} Tap to retry.
                </Text>
              </Pressable>
            ) : sections.length === 0 ? (
              <Text className="text-xs text-gray-400 mb-4">
                No sections available.
              </Text>
            ) : (
              <View className="mb-4">
                <SectionChips
                  sections={sections}
                  selectedIds={sectionId ? [sectionId] : []}
                  onToggle={(id) => {
                    setSectionId((prev) => (prev === id ? '' : id));
                    setBorrowerId('');
                  }}
                />
              </View>
            )}

            <FieldLabel>Borrower</FieldLabel>
            <Pressable
              onPress={() => setPickerOpen(true)}
              disabled={issue.isPending}
              accessibilityRole="button"
              className="rounded-xl border border-gray-200 bg-white px-3 py-3 mb-2 flex-row items-center justify-between"
            >
              <Text
                className={`text-[15px] ${
                  selectedBorrower ? 'text-gray-900' : 'text-gray-400'
                }`}
              >
                {selectedBorrower
                  ? `${selectedBorrower.name} (${selectedBorrower.kind})`
                  : 'Select a borrower…'}
              </Text>
              <Feather name="chevron-down" size={18} color="#9CA3AF" />
            </Pressable>
            {selectedSection && studentsQuery.isLoading ? (
              <Text className="text-xs text-gray-400 mb-2">
                Loading students…
              </Text>
            ) : null}
            {studentsQuery.isError ? (
              <Pressable
                onPress={() => void studentsQuery.refetch()}
                className="mb-2"
              >
                <Text className="text-xs text-red-600">
                  {friendlyErrorMessage(studentsQuery.error)} Tap to retry.
                </Text>
              </Pressable>
            ) : null}
            {!isAdmin ? (
              <Text className="text-xs text-gray-400 mb-4 leading-5">
                Librarians cannot list all teachers from this endpoint; an Admin
                can issue to teacher borrowers. You cannot issue a book to
                yourself.
              </Text>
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
                !borrowerId ||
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
            subtitle={
              selectedSection
                ? `Students in ${selectedSection.name} (${selectedSection.academicYearLabel})`
                : 'Pick a section to list its students'
            }
            onClose={() => setPickerOpen(false)}
          >
            {!isAdmin ? (
              <View className="mb-3">
                <Banner tone="info">
                  Teacher borrowers can only be picked by an Admin.
                </Banner>
              </View>
            ) : null}
            {studentsQuery.isLoading && sectionId ? (
              <Text className="text-xs text-gray-400 mb-2">
                Loading students…
              </Text>
            ) : null}
            {studentsQuery.isError ? (
              <Pressable
                onPress={() => void studentsQuery.refetch()}
                className="mb-2"
              >
                <Text className="text-xs text-red-600">
                  {friendlyErrorMessage(studentsQuery.error)} Tap to retry.
                </Text>
              </Pressable>
            ) : null}
            {teachersQuery.isError && isAdmin ? (
              <Pressable
                onPress={() => void teachersQuery.refetch()}
                className="mb-2"
              >
                <Text className="text-xs text-red-600">
                  {friendlyErrorMessage(teachersQuery.error)} Tap to retry.
                </Text>
              </Pressable>
            ) : null}
            {borrowers.length === 0 ? (
              <Text className="text-sm text-gray-500 py-4">
                {sectionId
                  ? studentsQuery.isError
                    ? 'Could not load students for this section.'
                    : 'No borrowers found for this selection.'
                  : 'Pick a section first to load students.'}
              </Text>
            ) : (
              <View style={{ gap: 8 }}>
                {borrowers.map((borrower) => {
                  const blocked =
                    borrower.id === user?.id &&
                    !isAdmin;
                  const selected = borrower.id === borrowerId;
                  return (
                    <Pressable
                      key={`${borrower.kind}-${borrower.id}`}
                      disabled={blocked}
                      onPress={() => {
                        setBorrowerId(borrower.id);
                        setPickerOpen(false);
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
                        {borrower.name}
                      </Text>
                      <Text className="text-xs text-gray-500 mt-0.5">
                        {borrower.kind}
                        {blocked ? ' · you (cannot issue to yourself)' : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </BottomSheet>
        ) : null}
      </SafeAreaView>
    </RequireLibraryStaff>
  );
}
