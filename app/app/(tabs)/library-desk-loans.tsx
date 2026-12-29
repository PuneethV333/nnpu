import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import {
  useCopies,
  useLoans,
  useMarkLoanLost,
  useRenewLoan,
  useReturnLoan,
} from '@/src/hooks/useLibrary';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import {
  formatCalendarDate,
  formatIstDateTime,
  formatRupees,
  parseWholeRupees,
} from '@/src/libs/library';
import {
  Banner,
  BottomSheet,
  FieldLabel,
  Pill,
  PillTabs,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import RequireLibraryStaff from '@/components/library/RequireLibraryStaff';
import {
  LibraryHeader,
  useLibraryBack,
} from '@/components/library/LibraryHeader';
import type { BookLoan } from '@/src/types/library';

type LoanFilter = 'active' | 'overdue' | 'returned' | 'all';

const LABEL: Record<LoanFilter, string> = {
  active: 'Active',
  overdue: 'Overdue',
  returned: 'Returned',
  all: 'All',
};

const ActionButton = ({
  label,
  onPress,
  disabled,
  tone = 'neutral',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'neutral' | 'danger';
}) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityState={{ disabled: !!disabled }}
    style={({ pressed }) => ({
      borderRadius: 10,
      borderWidth: 1,
      borderColor: tone === 'danger' ? '#FECACA' : '#E5E7EB',
      backgroundColor: pressed
        ? '#E5E7EB'
        : tone === 'danger'
          ? '#FEF2F2'
          : '#FFFFFF',
      paddingHorizontal: 10,
      paddingVertical: 7,
      opacity: disabled ? 0.45 : 1,
    })}
  >
    <Text
      className="text-xs font-semibold"
      style={{ color: tone === 'danger' ? '#B91C1C' : '#374151' }}
    >
      {label}
    </Text>
  </Pressable>
);

export default function DeskLoansScreen() {
  const back = useLibraryBack();
  const tabBarClearance = useTabBarClearance();
  const params = useLocalSearchParams<{ loanId?: string }>();
  const highlightLoanId = typeof params.loanId === 'string' ? params.loanId : '';

  const [filter, setFilter] = useState<LoanFilter>('active');
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const queryParams = useMemo(() => {
    if (filter === 'active') return { active: true };
    if (filter === 'overdue') return { overdue: true };
    if (filter === 'returned') return { active: false };
    return {};
  }, [filter]);

  const query = useLoans(queryParams);
  const loans = query.data ?? [];

  const [returning, setReturning] = useState<BookLoan | null>(null);
  const [damageAmount, setDamageAmount] = useState('');
  const [damageNote, setDamageNote] = useState('');
  const [returnError, setReturnError] = useState<string | null>(null);

  const [lostLoan, setLostLoan] = useState<BookLoan | null>(null);
  const [lostAmount, setLostAmount] = useState('');
  const [lostNote, setLostNote] = useState('');
  const [lostError, setLostError] = useState<string | null>(null);

  const returnMutation = useReturnLoan();
  const renewMutation = useRenewLoan();
  const lostMutation = useMarkLoanLost();

  const copiesQuery = useCopies(lostLoan?.copy.book.id ?? '', !!lostLoan);
  const lostCopy = copiesQuery.data?.find(
    (copy) => copy.id === lostLoan?.copy.id,
  );
  const priceKnown = lostCopy?.price != null;

  const openReturn = (loan: BookLoan) => {
    setReturning(loan);
    setDamageAmount('');
    setDamageNote('');
    setReturnError(null);
  };

  const openLost = (loan: BookLoan) => {
    setLostLoan(loan);
    setLostAmount('');
    setLostNote('');
    setLostError(null);
  };

  const submitReturn = () => {
    if (!returning) return;
    setReturnError(null);
    let parsedDamage: number | undefined;
    if (damageAmount.trim()) {
      const parsed = parseWholeRupees(damageAmount, 1);
      if (parsed === null) {
        setReturnError(
          'Damage amount must be a whole rupee amount of at least ₹1.',
        );
        return;
      }
      parsedDamage = parsed;
    }
    returnMutation.mutate(
      {
        loanId: returning.id,
        damageAmount: parsedDamage,
        damageNote: damageNote.trim() || undefined,
      },
      {
        onSuccess: () => {
          setReturning(null);
          setNotice('Book returned.');
          setActionError(null);
        },
        onError: (err) => setReturnError(friendlyErrorMessage(err)),
      },
    );
  };

  const submitRenew = (loan: BookLoan) => {
    setActionError(null);
    setNotice(null);
    renewMutation.mutate(loan.id, {
      onSuccess: (updated) => {
        setNotice(
          `Loan renewed. New due date: ${formatCalendarDate(updated.dueDate)}.`,
        );
      },
      onError: (err) => setActionError(friendlyErrorMessage(err)),
    });
  };

  const confirmRenew = (loan: BookLoan) => {
    Alert.alert(
      'Renew loan',
      `Renew "${loan.copy.book.title}" for ${
        loan.borrower.details?.name ?? 'this borrower'
      }?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Renew', onPress: () => submitRenew(loan) },
      ],
    );
  };

  const submitLost = () => {
    if (!lostLoan) return;
    setLostError(null);
    if (copiesQuery.isLoading) return;
    if (copiesQuery.isError) {
      setLostError(
        'Could not read the copy price. Try again before marking it lost.',
      );
      return;
    }
    let parsedAmount: number | undefined;
    if (!priceKnown) {
      const parsed = parseWholeRupees(lostAmount, 1);
      if (parsed === null) {
        setLostError(
          'This copy has no recorded price; enter the lost amount in whole rupees (at least ₹1).',
        );
        return;
      }
      parsedAmount = parsed;
    }
    lostMutation.mutate(
      {
        loanId: lostLoan.id,
        amount: parsedAmount,
        note: lostNote.trim() || undefined,
      },
      {
        onSuccess: () => {
          setLostLoan(null);
          setNotice('Loan marked lost and a Lost fine was recorded.');
          setActionError(null);
        },
        onError: (err) => setLostError(friendlyErrorMessage(err)),
      },
    );
  };

  return (
    <RequireLibraryStaff>
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <LibraryHeader
          title="Loans"
          subtitle="Active and overdue loans: return, renew or mark lost."
          onBack={back}
        />
        <View className="mb-2">
          <PillTabs<LoanFilter>
            options={(['active', 'overdue', 'returned', 'all'] as LoanFilter[]).map(
              (value) => ({ value, label: LABEL[value] }),
            )}
            value={filter}
            onChange={setFilter}
          />
        </View>

        {notice ? (
          <View className="mx-4 mb-2">
            <Banner tone="success" title="Done">
              {notice}
            </Banner>
          </View>
        ) : null}
        {actionError ? (
          <View className="mx-4 mb-2">
            <Banner tone="danger" title="Action failed">
              {actionError}
            </Banner>
          </View>
        ) : null}

        {query.isLoading ? (
          <CenteredLoader label="Loading loans…" />
        ) : query.isError ? (
          <ErrorState
            title="Couldn't load loans"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
            refreshControl={
              <RefreshControl
                refreshing={query.isRefetching}
                onRefresh={() => void query.refetch()}
                tintColor="#2563EB"
              />
            }
          >
            {loans.length === 0 ? (
              <EmptyState
                icon="book-open"
                title={`No ${LABEL[filter].toLowerCase()} loans`}
                subtitle="Loans in this view will appear here."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {loans.map((loan) => {
                  const active = !loan.returnedAt;
                  const highlighted = highlightLoanId === loan.id;
                  return (
                    <View
                      key={loan.id}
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
                            {loan.copy.book.title}
                          </Text>
                          <Text className="text-xs text-gray-400 mt-0.5">
                            {loan.copy.accessionNumber}
                          </Text>
                          <Text className="text-sm text-gray-700 mt-2">
                            {loan.borrower.details?.name ?? 'Unnamed borrower'}
                          </Text>
                          <Text className="text-xs text-gray-500">
                            {loan.borrower.role}
                            {loan.borrower.details?.email
                              ? ` · ${loan.borrower.details.email}`
                              : ''}
                          </Text>
                        </View>
                        {loan.returnedAt ? (
                          <Pill label="Returned" color="#6B7280" />
                        ) : loan.isOverdue ? (
                          <Pill
                            label={`Overdue ${loan.daysOverdue}d`}
                            color="#DC2626"
                          />
                        ) : (
                          <Pill label="Issued" color="#2563EB" />
                        )}
                      </View>

                      <View className="flex-row flex-wrap mt-3" style={{ gap: 16 }}>
                        <View>
                          <Text className="text-[11px] text-gray-400">Due</Text>
                          <Text className="text-sm font-semibold text-gray-900 mt-0.5">
                            {formatCalendarDate(loan.dueDate)}
                          </Text>
                          {loan.renewCount > 0 ? (
                            <Text className="text-[11px] text-gray-400 mt-0.5">
                              Renewed {loan.renewCount}×
                            </Text>
                          ) : null}
                        </View>
                        <View>
                          <Text className="text-[11px] text-gray-400">
                            Issued
                          </Text>
                          <Text className="text-sm text-gray-700 mt-0.5">
                            {formatIstDateTime(loan.issuedAt)}
                          </Text>
                        </View>
                        {loan.returnedAt ? (
                          <View>
                            <Text className="text-[11px] text-gray-400">
                              Returned
                            </Text>
                            <Text className="text-sm text-gray-700 mt-0.5">
                              {formatIstDateTime(loan.returnedAt)}
                            </Text>
                          </View>
                        ) : (
                          <View>
                            <Text className="text-[11px] text-gray-400">
                              Accrued fine
                            </Text>
                            <Text
                              className="text-sm font-semibold mt-0.5"
                              style={{
                                color:
                                  loan.accruedFine > 0
                                    ? '#DC2626'
                                    : '#111827',
                              }}
                            >
                              {formatRupees(loan.accruedFine)}
                            </Text>
                          </View>
                        )}
                      </View>

                      {active ? (
                        <View className="flex-row flex-wrap mt-3" style={{ gap: 8 }}>
                          <ActionButton
                            label="Return"
                            onPress={() => openReturn(loan)}
                            disabled={
                              returnMutation.isPending ||
                              renewMutation.isPending ||
                              lostMutation.isPending
                            }
                          />
                          <ActionButton
                            label="Renew"
                            onPress={() => confirmRenew(loan)}
                            disabled={
                              loan.isOverdue ||
                              returnMutation.isPending ||
                              renewMutation.isPending ||
                              lostMutation.isPending
                            }
                          />
                          <ActionButton
                            label="Mark lost"
                            tone="danger"
                            onPress={() => openLost(loan)}
                            disabled={
                              returnMutation.isPending ||
                              renewMutation.isPending ||
                              lostMutation.isPending
                            }
                          />
                        </View>
                      ) : null}
                      {active && loan.isOverdue ? (
                        <Text className="text-[11px] text-gray-400 mt-2">
                          Overdue loans cannot be renewed.
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>
        )}

        {returning ? (
          <BottomSheet
            title="Return book"
            subtitle={`${returning.copy.book.title} · ${
              returning.borrower.details?.name ?? 'Borrower'
            }`}
            onClose={() => {
              if (!returnMutation.isPending) setReturning(null);
            }}
          >
            {returnError ? (
              <View className="mb-3">
                <Banner tone="danger" title="Couldn't return this book">
                  {returnError}
                </Banner>
              </View>
            ) : null}
            <Text className="text-sm text-gray-600 mb-3 leading-5">
              Due {formatCalendarDate(returning.dueDate)}. Any overdue fine is
              created automatically by the server. Add a damage amount only if
              the copy came back damaged.
            </Text>
            <FieldLabel>Damage amount (₹, optional)</FieldLabel>
            <TextInput
              value={damageAmount}
              onChangeText={setDamageAmount}
              placeholder="Whole rupees, e.g. 150"
              placeholderTextColor="#9CA3AF"
              keyboardType="number-pad"
              editable={!returnMutation.isPending}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[15px] text-gray-900 mb-4"
            />
            <FieldLabel>Damage note (optional)</FieldLabel>
            <TextInput
              value={damageNote}
              onChangeText={setDamageNote}
              placeholder="What was damaged?"
              placeholderTextColor="#9CA3AF"
              multiline
              editable={!returnMutation.isPending}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[15px] text-gray-900 mb-4"
              style={{ minHeight: 90, textAlignVertical: 'top' }}
            />
            <PrimaryButton
              label="Confirm return"
              onPress={submitReturn}
              loading={returnMutation.isPending}
              disabled={returnMutation.isPending}
            />
          </BottomSheet>
        ) : null}

        {lostLoan ? (
          <BottomSheet
            title="Mark book lost"
            subtitle={`${lostLoan.copy.book.title} · ${
              lostLoan.borrower.details?.name ?? 'Borrower'
            }`}
            onClose={() => {
              if (!lostMutation.isPending) setLostLoan(null);
            }}
          >
            {lostError ? (
              <View className="mb-3">
                <Banner tone="danger" title="Couldn't mark this lost">
                  {lostError}
                </Banner>
              </View>
            ) : null}
            <Text className="text-sm text-gray-600 mb-3 leading-5">
              This closes the loan, marks the copy lost and creates a Lost
              fine. Any overdue fine is also recorded.
            </Text>
            {copiesQuery.isLoading ? (
              <Text className="text-sm text-gray-500 mb-3">
                Checking copy price…
              </Text>
            ) : copiesQuery.isError ? (
              <View className="mb-3">
                <Banner tone="warning" title="Couldn't check the copy price">
                  {friendlyErrorMessage(copiesQuery.error)}
                </Banner>
                <Pressable
                  onPress={() => void copiesQuery.refetch()}
                  accessibilityRole="button"
                  className="mt-2 self-start"
                >
                  <Text className="text-xs font-semibold text-blue-600">
                    Tap to retry
                  </Text>
                </Pressable>
              </View>
            ) : priceKnown ? (
              <View className="mb-3">
                <Banner tone="info">
                  {`Recorded copy price: ${formatRupees(
                    lostCopy?.price ?? 0,
                  )}. The Lost fine will use this amount.`}
                </Banner>
              </View>
            ) : (
              <>
                <FieldLabel>
                  Lost amount (₹) — required, no price recorded
                </FieldLabel>
                <TextInput
                  value={lostAmount}
                  onChangeText={setLostAmount}
                  placeholder="Whole rupees"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="number-pad"
                  editable={!lostMutation.isPending}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[15px] text-gray-900 mb-4"
                />
              </>
            )}
            <FieldLabel>Note (optional)</FieldLabel>
            <TextInput
              value={lostNote}
              onChangeText={setLostNote}
              placeholder="Any note for the fine record"
              placeholderTextColor="#9CA3AF"
              multiline
              editable={!lostMutation.isPending}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[15px] text-gray-900 mb-4"
              style={{ minHeight: 80, textAlignVertical: 'top' }}
            />
            <PrimaryButton
              label="Confirm lost"
              tone="red"
              onPress={submitLost}
              loading={lostMutation.isPending}
              disabled={lostMutation.isPending || copiesQuery.isLoading}
            />
          </BottomSheet>
        ) : null}
      </SafeAreaView>
    </RequireLibraryStaff>
  );
}
