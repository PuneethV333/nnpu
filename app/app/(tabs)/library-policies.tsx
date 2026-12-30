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
import { useGetTeachers } from '@/src/hooks/useUsers';
import {
  useCreatePolicy,
  useDeletePolicy,
  usePolicies,
  useSetLibrarian,
  useUpdatePolicy,
} from '@/src/hooks/useLibrary';
import { useSetAccountant } from '@/src/hooks/useInventory';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { formatRupees, parseWholeRupees } from '@/src/libs/library';
import {
  Banner,
  BottomSheet,
  FieldLabel,
  Pill,
  PrimaryButton,
} from '@/components/ui/Primitives';
import {
  CenteredLoader,
  EmptyState,
  ErrorState,
} from '@/components/ui/Feedback';
import { AdminGate } from '@/components/ui/AdminGate';
import {
  LibraryHeader,
  useLibraryBack,
} from '@/components/library/LibraryHeader';
import type { LibraryPolicy } from '@/src/types/library';

type Role = 'Student' | 'Teacher' | 'Admin';
const ROLES: Role[] = ['Student', 'Teacher', 'Admin'];

type PolicyForm = {
  id: string | null;
  role: Role;
  maxBooks: string;
  loanDays: string;
  maxRenewals: string;
  finePerDay: string;
  holdDays: string;
};

const EMPTY_POLICY_FORM: PolicyForm = {
  id: null,
  role: 'Student',
  maxBooks: '3',
  loanDays: '14',
  maxRenewals: '1',
  finePerDay: '0',
  holdDays: '2',
};

const parseNonNegInt = (text: string): number | null => {
  const cleaned = text.trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isSafeInteger(value) ? value : null;
};

const TextField = ({
  label,
  value,
  onChangeText,
  editable = true,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  editable?: boolean;
  keyboardType?: 'default' | 'number-pad';
}) => (
  <View className="mb-4">
    <FieldLabel>{label}</FieldLabel>
    <TextInput
      value={value}
      onChangeText={onChangeText}
      editable={editable}
      keyboardType={keyboardType}
      placeholderTextColor="#9CA3AF"
      className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[15px] text-gray-900"
    />
  </View>
);

const SmallButton = ({
  label,
  onPress,
  disabled,
  tone = 'neutral',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'neutral' | 'danger' | 'green';
}) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityState={{ disabled: !!disabled }}
    style={({ pressed }) => ({
      borderRadius: 10,
      borderWidth: 1,
      borderColor:
        tone === 'danger'
          ? '#FECACA'
          : tone === 'green'
            ? '#BBF7D0'
            : '#E5E7EB',
      backgroundColor: pressed
        ? '#E5E7EB'
        : tone === 'danger'
          ? '#FEF2F2'
          : tone === 'green'
            ? '#F0FDF4'
            : '#FFFFFF',
      paddingHorizontal: 10,
      paddingVertical: 7,
      opacity: disabled ? 0.45 : 1,
    })}
  >
    <Text
      className="text-xs font-semibold"
      style={{
        color:
          tone === 'danger'
            ? '#B91C1C'
            : tone === 'green'
              ? '#166534'
              : '#374151',
      }}
    >
      {label}
    </Text>
  </Pressable>
);

export default function LibraryPoliciesScreen() {
  const back = useLibraryBack();
  const tabBarClearance = useTabBarClearance();

  const policiesQuery = usePolicies(true);
  const policies = useMemo(
    () => policiesQuery.data ?? [],
    [policiesQuery.data],
  );
  const createPolicy = useCreatePolicy();
  const updatePolicy = useUpdatePolicy();
  const deletePolicy = useDeletePolicy();

  const [form, setForm] = useState<PolicyForm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setFormError(null);
    const used = new Set(policies.map((policy) => policy.role));
    const nextRole = ROLES.find((candidate) => !used.has(candidate));
    if (!nextRole) {
      setNotice('A policy already exists for every role.');
      return;
    }
    const defaults: Record<Role, string> = {
      Student: '3',
      Teacher: '5',
      Admin: '10',
    };
    setForm({ ...EMPTY_POLICY_FORM, role: nextRole, maxBooks: defaults[nextRole] });
  };

  const openEdit = (policy: LibraryPolicy) => {
    setFormError(null);
    setForm({
      id: policy.id,
      role: policy.role,
      maxBooks: String(policy.maxBooks),
      loanDays: String(policy.loanDays),
      maxRenewals: String(policy.maxRenewals),
      finePerDay: String(policy.finePerDay),
      holdDays: String(policy.holdDays),
    });
  };

  const submitPolicy = () => {
    if (!form) return;
    setFormError(null);
    const maxBooks = parseNonNegInt(form.maxBooks);
    const loanDays = parseNonNegInt(form.loanDays);
    const maxRenewals = parseNonNegInt(form.maxRenewals);
    const finePerDay = parseWholeRupees(form.finePerDay, 0);
    const holdDays = parseNonNegInt(form.holdDays);

    if (maxBooks === null) {
      setFormError('Max books must be a whole number, 0 or more.');
      return;
    }
    if (loanDays === null || loanDays < 1) {
      setFormError('Loan days must be a whole number, at least 1.');
      return;
    }
    if (maxRenewals === null) {
      setFormError('Max renewals must be a whole number, 0 or more.');
      return;
    }
    if (finePerDay === null) {
      setFormError('Fine per day must be whole rupees, 0 or more.');
      return;
    }
    if (holdDays === null || holdDays < 1) {
      setFormError('Hold days must be a whole number, at least 1.');
      return;
    }

    setError(null);
    const onSuccess = () => {
      setNotice(
        form.id ? 'Policy updated.' : `Policy created for ${form.role}.`,
      );
      setForm(null);
    };
    const onError = (err: unknown) => setFormError(friendlyErrorMessage(err));

    if (form.id) {
      updatePolicy.mutate(
        {
          id: form.id,
          body: {
            role: form.role,
            maxBooks,
            loanDays,
            maxRenewals,
            finePerDay,
            holdDays,
          },
        },
        { onSuccess, onError },
      );
    } else {
      createPolicy.mutate(
        {
          role: form.role,
          maxBooks,
          loanDays,
          maxRenewals,
          finePerDay,
          holdDays,
        },
        { onSuccess, onError },
      );
    }
  };

  const confirmDelete = (policy: LibraryPolicy) => {
    setError(null);
    Alert.alert(
      'Delete policy',
      `Delete the ${policy.role} borrowing policy? Borrowers with that role will not be able to borrow until another policy exists.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete policy',
          style: 'destructive',
          onPress: () => {
            deletePolicy.mutate(policy.id, {
              onSuccess: () => setNotice('Policy deleted.'),
              onError: (err) => setError(friendlyErrorMessage(err)),
            });
          },
        },
      ],
    );
  };

  const saving = createPolicy.isPending || updatePolicy.isPending;

  return (
    <AdminGate>
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <LibraryHeader
          title="Library policies & access"
          subtitle="Borrowing rules per role and which teachers can work the library desk."
          onBack={back}
        />
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
          refreshControl={
            <RefreshControl
              refreshing={policiesQuery.isRefetching}
              onRefresh={() => void policiesQuery.refetch()}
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
          <View className="px-4 flex-row items-center justify-between mb-2">
            <Text className="text-base font-semibold text-gray-900">
              Borrowing policies
            </Text>
            <SmallButton label="Add policy" onPress={openCreate} />
          </View>

          {policiesQuery.isLoading ? (
            <CenteredLoader label="Loading policies…" />
          ) : policiesQuery.isError ? (
            <ErrorState
              title="Couldn't load policies"
              subtitle={friendlyErrorMessage(policiesQuery.error)}
              onRetry={() => void policiesQuery.refetch()}
            />
          ) : policies.length === 0 ? (
            <EmptyState
              icon="file-text"
              title="No borrowing policies configured"
              subtitle="Add a policy for each role so loans and renewals can be issued."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {policies.map((policy) => (
                <View
                  key={policy.id}
                  style={{
                    marginHorizontal: 16,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: '#F3F4F6',
                    backgroundColor: '#FFFFFF',
                    padding: 14,
                  }}
                >
                  <View className="flex-row items-center justify-between">
                    <Pill label={policy.role} color="#2563EB" />
                    <View className="flex-row" style={{ gap: 8 }}>
                      <SmallButton
                        label="Edit"
                        onPress={() => openEdit(policy)}
                      />
                      <SmallButton
                        label="Delete"
                        tone="danger"
                        onPress={() => confirmDelete(policy)}
                      />
                    </View>
                  </View>
                  <View className="flex-row flex-wrap mt-3" style={{ gap: 16 }}>
                    {[
                      ['Max books', String(policy.maxBooks)],
                      ['Loan days', String(policy.loanDays)],
                      ['Max renewals', String(policy.maxRenewals)],
                      ['Fine / day', formatRupees(policy.finePerDay)],
                      ['Hold days', String(policy.holdDays)],
                    ].map(([label, value]) => (
                      <View key={label}>
                        <Text className="text-[11px] text-gray-400">
                          {label}
                        </Text>
                        <Text className="text-sm font-semibold text-gray-900 mt-0.5">
                          {value}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          )}

          <LibrarianAccessSection />
          <AccountantAccessSection />
        </ScrollView>

        {form ? (
          <BottomSheet
            title={form.id ? 'Edit policy' : 'Add policy'}
            onClose={() => {
              if (!saving) setForm(null);
            }}
          >
            {formError ? (
              <View className="mb-3">
                <Banner tone="danger" title="Couldn't save this policy">
                  {formError}
                </Banner>
              </View>
            ) : null}
            <FieldLabel>Role</FieldLabel>
            <View className="flex-row flex-wrap mb-4" style={{ gap: 8 }}>
              {ROLES.map((roleOption) => {
                const active = form.role === roleOption;
                return (
                  <Pressable
                    key={roleOption}
                    disabled={saving}
                    onPress={() => setForm({ ...form, role: roleOption })}
                    style={({ pressed }) => ({
                      borderRadius: 9999,
                      borderWidth: 1,
                      borderColor: active ? '#2563EB' : '#E5E7EB',
                      backgroundColor: active
                        ? '#2563EB'
                        : pressed
                          ? '#E5E7EB'
                          : '#FFFFFF',
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                    })}
                  >
                    <Text
                      className="text-xs font-semibold"
                      style={{ color: active ? '#FFFFFF' : '#374151' }}
                    >
                      {roleOption}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextField
              label="Max books"
              value={form.maxBooks}
              onChangeText={(maxBooks) => setForm({ ...form, maxBooks })}
              editable={!saving}
              keyboardType="number-pad"
            />
            <TextField
              label="Loan days"
              value={form.loanDays}
              onChangeText={(loanDays) => setForm({ ...form, loanDays })}
              editable={!saving}
              keyboardType="number-pad"
            />
            <TextField
              label="Max renewals"
              value={form.maxRenewals}
              onChangeText={(maxRenewals) => setForm({ ...form, maxRenewals })}
              editable={!saving}
              keyboardType="number-pad"
            />
            <TextField
              label="Fine per day (₹)"
              value={form.finePerDay}
              onChangeText={(finePerDay) => setForm({ ...form, finePerDay })}
              editable={!saving}
              keyboardType="number-pad"
            />
            <TextField
              label="Hold days"
              value={form.holdDays}
              onChangeText={(holdDays) => setForm({ ...form, holdDays })}
              editable={!saving}
              keyboardType="number-pad"
            />
            <Text className="text-xs text-gray-400 -mt-2 mb-4">
              Days a ready reservation is held for pickup.
            </Text>
            <PrimaryButton
              label={form.id ? 'Save changes' : 'Add policy'}
              onPress={submitPolicy}
              loading={saving}
              disabled={saving}
            />
          </BottomSheet>
        ) : null}
      </SafeAreaView>
    </AdminGate>
  );
}

function LibrarianAccessSection() {
  const teachersQuery = useGetTeachers();
  const setLibrarian = useSetLibrarian();
  const teachers = useMemo(
    () => teachersQuery.data ?? [],
    [teachersQuery.data],
  );
  const [pendingTeacherId, setPendingTeacherId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const confirmChange = (teacherId: string, name: string, grant: boolean) => {
    setError(null);
    Alert.alert(
      grant ? 'Grant library access' : 'Revoke library access',
      grant
        ? `Allow ${name} to work the library desk? They will be able to issue books, record returns, and mark cash fines paid or waived (except their own).`
        : `Remove library desk access from ${name}? They keep their normal teacher screens and will no longer see the desk.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: grant ? 'Grant access' : 'Revoke access',
          style: grant ? 'default' : 'destructive',
          onPress: () => {
            setPendingTeacherId(teacherId);
            setLibrarian.mutate(
              { userId: teacherId, isLibrarian: grant },
              {
                onSuccess: () => {
                  setNotice(
                    grant
                      ? `${name} can now work the library desk.`
                      : `Library desk access removed from ${name}.`,
                  );
                },
                onError: (err) => setError(friendlyErrorMessage(err)),
                onSettled: () => setPendingTeacherId(null),
              },
            );
          },
        },
      ],
    );
  };

  return (
    <View className="mt-6">
      <View className="px-4 mb-2">
        <Text className="text-base font-semibold text-gray-900">
          Librarian access
        </Text>
        <Text className="text-xs text-gray-500 mt-1 leading-5">
          Grant active teachers the library desk. Only an Admin can change
          this.
        </Text>
      </View>

      {notice ? (
        <View className="mx-4 mb-3">
          <Banner tone="success" title="Done">
            {notice}
          </Banner>
        </View>
      ) : null}
      {error ? (
        <View className="mx-4 mb-3">
          <Banner tone="danger" title="Couldn't update librarian access">
            {error}
          </Banner>
        </View>
      ) : null}

      {teachersQuery.isLoading ? (
        <CenteredLoader label="Loading teachers…" />
      ) : teachersQuery.isError ? (
        <ErrorState
          title="Couldn't load teachers"
          subtitle={friendlyErrorMessage(teachersQuery.error)}
          onRetry={() => void teachersQuery.refetch()}
        />
      ) : teachers.length === 0 ? (
        <EmptyState
          icon="users"
          title="No active teachers"
          subtitle="Add an active teacher before granting library desk access."
        />
      ) : (
        <View style={{ gap: 10 }}>
          {teachers.map((teacher) => {
            const status = teacher.isLibrarian;
            const pending = pendingTeacherId === teacher.id;
            return (
              <View
                key={teacher.id}
                style={{
                  marginHorizontal: 16,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#F3F4F6',
                  backgroundColor: '#FFFFFF',
                  padding: 14,
                }}
              >
                <View className="flex-row items-center justify-between">
                  <Text className="text-[15px] font-semibold text-gray-900 flex-1 pr-2">
                    {teacher.name}
                  </Text>
                  <Pill
                    label={status ? 'Librarian' : 'Not librarian'}
                    color={status ? '#16A34A' : '#6B7280'}
                  />
                </View>
                <View className="flex-row flex-wrap mt-3" style={{ gap: 8 }}>
                  {status ? (
                    <SmallButton
                      label="Revoke access"
                      tone="danger"
                      disabled={pending}
                      onPress={() =>
                        confirmChange(teacher.id, teacher.name, false)
                      }
                    />
                  ) : (
                    <SmallButton
                      label="Grant access"
                      tone="green"
                      disabled={pending}
                      onPress={() =>
                        confirmChange(teacher.id, teacher.name, true)
                      }
                    />
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}

      <View className="mx-4 mt-4 rounded-2xl border border-gray-100 bg-white p-4">
        <Text className="text-sm font-semibold text-gray-900">
          How access works
        </Text>
        <Text className="text-xs text-gray-500 mt-1 leading-5">
          Librarians cannot issue books to themselves and cannot settle their
          own fines — another librarian must do either. Access is derived from
          the teacher&apos;s account, so revoking it takes effect as soon as
          their next request is checked.
        </Text>
      </View>
    </View>
  );
}

function AccountantAccessSection() {
  const teachersQuery = useGetTeachers();
  const setAccountant = useSetAccountant();
  const teachers = useMemo(
    () => teachersQuery.data ?? [],
    [teachersQuery.data],
  );
  const [pendingTeacherId, setPendingTeacherId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const confirmChange = (teacherId: string, name: string, grant: boolean) => {
    setError(null);
    Alert.alert(
      grant ? 'Grant inventory access' : 'Revoke inventory access',
      grant
        ? `Allow ${name} to manage inventory? They will be able to add items, record purchases, issues, returns, write-offs and stock adjustments.`
        : `Remove inventory access from ${name}? They keep their normal teacher screens and lose access to inventory.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: grant ? 'Grant access' : 'Revoke access',
          style: grant ? 'default' : 'destructive',
          onPress: () => {
            setPendingTeacherId(teacherId);
            setAccountant.mutate(
              { userId: teacherId, isAccountant: grant },
              {
                onSuccess: () => {
                  setNotice(
                    grant
                      ? `${name} can now manage inventory.`
                      : `Inventory access removed from ${name}.`,
                  );
                },
                onError: (err) => setError(friendlyErrorMessage(err)),
                onSettled: () => setPendingTeacherId(null),
              },
            );
          },
        },
      ],
    );
  };

  return (
    <View className="mt-6">
      <View className="px-4 mb-2">
        <Text className="text-base font-semibold text-gray-900">
          Accountant / inventory access
        </Text>
        <Text className="text-xs text-gray-500 mt-1 leading-5">
          Grant active teachers access to the inventory module. This does not
          grant fee access. Only an Admin can change this.
        </Text>
      </View>

      {notice ? (
        <View className="mx-4 mb-3">
          <Banner tone="success" title="Done">
            {notice}
          </Banner>
        </View>
      ) : null}
      {error ? (
        <View className="mx-4 mb-3">
          <Banner tone="danger" title="Couldn't update inventory access">
            {error}
          </Banner>
        </View>
      ) : null}

      {teachersQuery.isLoading ? (
        <CenteredLoader label="Loading teachers…" />
      ) : teachersQuery.isError ? (
        <ErrorState
          title="Couldn't load teachers"
          subtitle={friendlyErrorMessage(teachersQuery.error)}
          onRetry={() => void teachersQuery.refetch()}
        />
      ) : teachers.length === 0 ? (
        <EmptyState
          icon="users"
          title="No active teachers"
          subtitle="Add an active teacher before granting inventory access."
        />
      ) : (
        <View style={{ gap: 10 }}>
          {teachers.map((teacher) => {
            const status = teacher.isAccountant;
            const pending = pendingTeacherId === teacher.id;
            return (
              <View
                key={teacher.id}
                style={{
                  marginHorizontal: 16,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#F3F4F6',
                  backgroundColor: '#FFFFFF',
                  padding: 14,
                }}
              >
                <View className="flex-row items-center justify-between">
                  <Text className="text-[15px] font-semibold text-gray-900 flex-1 pr-2">
                    {teacher.name}
                  </Text>
                  <Pill
                    label={status ? 'Accountant' : 'Not accountant'}
                    color={status ? '#16A34A' : '#6B7280'}
                  />
                </View>
                <View className="flex-row flex-wrap mt-3" style={{ gap: 8 }}>
                  {status ? (
                    <SmallButton
                      label="Revoke access"
                      tone="danger"
                      disabled={pending}
                      onPress={() =>
                        confirmChange(teacher.id, teacher.name, false)
                      }
                    />
                  ) : (
                    <SmallButton
                      label="Grant access"
                      tone="green"
                      disabled={pending}
                      onPress={() =>
                        confirmChange(teacher.id, teacher.name, true)
                      }
                    />
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}

      <View className="mx-4 mt-4 rounded-2xl border border-gray-100 bg-white p-4">
        <Text className="text-sm font-semibold text-gray-900">
          How access works
        </Text>
        <Text className="text-xs text-gray-500 mt-1 leading-5">
          Inventory access applies to every inventory route and does not change
          fee permissions. Access is derived from the teacher&apos;s account, so
          revoking it takes effect on their next request.
        </Text>
      </View>
    </View>
  );
}
