import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Banner, Field } from '@/components/ui/Primitives';
import { useSearchInventoryStudents } from '@/src/hooks/useInventory';
import { formatStudentSection } from '@/src/libs/inventory';
import { formatRupees } from '@/src/libs/library';
import type { InventoryStudentSearchResult } from '@/src/types/inventory';

export type FineDraft = {
  student: InventoryStudentSearchResult | null;
  amount: string;
};

const studentLabel = (student: InventoryStudentSearchResult): string =>
  student.name ?? 'Unnamed student';

const studentMeta = (student: InventoryStudentSearchResult): string =>
  [student.authId, formatStudentSection(student.section)]
    .filter(Boolean)
    .join(' · ');

export const FineStudentSelector = ({
  draft,
  onChange,
  disabled = false,
}: {
  draft: FineDraft;
  onChange: (next: FineDraft) => void;
  disabled?: boolean;
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const enabled = search.length >= 2;
  const query = useSearchInventoryStudents({ search }, enabled);
  const results = query.data ?? [];

  return (
    <View
      className="rounded-2xl border border-gray-100 bg-gray-50 p-3 mb-4"
      style={{ gap: 12 }}
    >
      <View>
        <Field
          label="Find active student"
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder="Name or admission ID"
          autoCapitalize="none"
          editable={!disabled}
        />
        <Text className="text-xs text-gray-500 -mt-2 mb-1">
          Type at least 2 characters. Only active students are listed.
        </Text>
      </View>

      {draft.student ? (
        <View className="flex-row items-start justify-between rounded-xl border border-blue-200 bg-blue-50 p-3">
          <View className="flex-1 pr-2">
            <Text className="text-sm font-semibold text-gray-900">
              {studentLabel(draft.student)}
            </Text>
            <Text className="text-xs text-gray-500 mt-0.5">
              {studentMeta(draft.student)}
            </Text>
          </View>
          <Pressable
            onPress={() => onChange({ ...draft, student: null })}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel="Clear selected student"
            hitSlop={8}
            className="flex-row items-center"
            style={{ opacity: disabled ? 0.4 : 1 }}
          >
            <Feather name="x" size={14} color="#374151" />
            <Text className="text-xs font-semibold text-gray-700 ml-1">
              Clear
            </Text>
          </Pressable>
        </View>
      ) : null}

      {!draft.student && enabled ? (
        <View className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          {query.isLoading ? (
            <Text className="text-sm text-gray-500 p-3">
              Searching students…
            </Text>
          ) : query.isError ? (
            <View className="p-3">
              <Banner tone="danger" title="Couldn't search students">
                Check the connection and try again.
              </Banner>
            </View>
          ) : results.length === 0 ? (
            <Text className="text-sm text-gray-500 p-3">
              No active student matched “{search}”.
            </Text>
          ) : (
            <>
              {results.slice(0, 6).map((student, index) => (
                <Pressable
                  key={student.userId}
                  onPress={() => onChange({ ...draft, student })}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityState={{ disabled }}
                  style={({ pressed }) => ({
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderTopWidth: index === 0 ? 0 : 1,
                    borderTopColor: '#F3F4F6',
                    backgroundColor: pressed ? '#F3F4F6' : '#FFFFFF',
                    opacity: disabled ? 0.5 : 1,
                  })}
                >
                  <Text className="text-sm font-semibold text-gray-900">
                    {studentLabel(student)}
                  </Text>
                  <Text className="text-xs text-gray-500 mt-0.5">
                    {studentMeta(student)}
                  </Text>
                </Pressable>
              ))}
              {results.length > 6 ? (
                <Text className="text-xs text-gray-400 px-3 py-2 border-t border-gray-100">
                  Showing first 6 matches — refine the search to narrow it down.
                </Text>
              ) : null}
            </>
          )}
        </View>
      ) : null}

      <Field
        label="Fine amount (whole rupees)"
        value={draft.amount}
        onChangeText={(amount) => onChange({ ...draft, amount })}
        placeholder="250"
        keyboardType="number-pad"
        editable={!disabled}
      />
    </View>
  );
};

export const FineConfirmSummary = ({
  student,
  amount,
  note,
}: {
  student: InventoryStudentSearchResult;
  amount: number;
  note?: string | null;
}) => (
  <View
    className="rounded-2xl border border-blue-200 bg-blue-50 p-4 mb-3"
    style={{ gap: 10 }}
  >
    <Text className="text-sm font-semibold text-gray-900">
      Confirm the student fine before creating it
    </Text>
    <View className="flex-row items-start justify-between" style={{ gap: 12 }}>
      <Text className="text-sm text-gray-500">Student</Text>
      <View className="flex-1 items-end">
        <Text className="text-sm font-semibold text-gray-900 text-right">
          {studentLabel(student)}
        </Text>
        {student.authId ? (
          <Text className="text-xs text-gray-500 mt-0.5">
            {student.authId}
          </Text>
        ) : null}
      </View>
    </View>
    <View className="flex-row items-start justify-between" style={{ gap: 12 }}>
      <Text className="text-sm text-gray-500">Class / section</Text>
      <Text className="flex-1 text-sm font-semibold text-gray-900 text-right">
        {formatStudentSection(student.section)}
      </Text>
    </View>
    <View className="flex-row items-start justify-between" style={{ gap: 12 }}>
      <Text className="text-sm text-gray-500">Amount</Text>
      <Text className="text-base font-bold text-gray-900">
        {formatRupees(amount)}
      </Text>
    </View>
    {note ? (
      <View className="flex-row items-start justify-between" style={{ gap: 12 }}>
        <Text className="text-sm text-gray-500">Note</Text>
        <Text className="flex-1 text-sm text-gray-900 text-right">{note}</Text>
      </View>
    ) : null}
  </View>
);
