import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/src/hooks/useAuth';
import {
  useIsLibraryStaff,
  useSearchBooks,
} from '@/src/hooks/useLibrary';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import { Card, Pill } from '@/components/ui/Primitives';
import { CenteredLoader, EmptyState, ErrorState } from '@/components/ui/Feedback';
import { LibraryHeader } from '@/components/library/LibraryHeader';
import RequireLibraryAccess from '@/components/library/RequireLibraryAccess';

const PAGE_SIZE = 10;

const SHORTCUTS = [
  {
    label: 'My books',
    icon: 'book-open' as const,
    route: '/library-my-books' as const,
    color: '#2563EB',
  },
  {
    label: 'Reservations',
    icon: 'bookmark' as const,
    route: '/library-reservations' as const,
    color: '#16A34A',
  },
  {
    label: 'Fines',
    icon: 'credit-card' as const,
    route: '/library-fines' as const,
    color: '#D97706',
  },
];

export default function LibraryScreen() {
  return (
    <RequireLibraryAccess>
      <LibraryScreenContent />
    </RequireLibraryAccess>
  );
}

function LibraryScreenContent() {
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const { role } = useAuth();
  const isStaff = useIsLibraryStaff();
  const canBorrow = role === 'Student';

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const query = useSearchBooks({
    search: search || undefined,
    page,
    pageSize: PAGE_SIZE,
  });

  const books = useMemo(() => query.data?.items ?? [], [query.data]);
  const totalPages = query.data?.totalPages ?? 0;
  const total = query.data?.total ?? 0;

  return (
    <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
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
        <LibraryHeader
          title="Library"
          subtitle={
            canBorrow
              ? 'Search the catalogue, reserve a title, and track your books.'
              : 'Search the library catalogue.'
          }
        />

        <View className="mx-4 flex-row items-center rounded-xl border border-gray-200 bg-white px-3">
          <Feather name="search" size={16} color="#9CA3AF" />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search by title, author or ISBN"
            placeholderTextColor="#9CA3AF"
            className="flex-1 py-2.5 px-2 text-[15px] text-gray-900"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Search the library catalogue"
          />
          {searchInput ? (
            <Pressable
              onPress={() => setSearchInput('')}
              hitSlop={8}
              accessibilityLabel="Clear search"
            >
              <Feather name="x" size={16} color="#9CA3AF" />
            </Pressable>
          ) : null}
        </View>

        {canBorrow ? (
          <View className="flex-row flex-wrap px-4 mt-3" style={{ gap: 10 }}>
            {SHORTCUTS.map((item) => (
              <Pressable
                key={item.route}
                onPress={() => router.push(item.route)}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  flex: 1,
                  minWidth: 100,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#F3F4F6',
                  backgroundColor: pressed ? '#F3F4F6' : '#FFFFFF',
                  padding: 12,
                  alignItems: 'center',
                })}
              >
                <View
                  className="w-9 h-9 rounded-full items-center justify-center"
                  style={{ backgroundColor: item.color + '1A' }}
                >
                  <Feather name={item.icon} size={16} color={item.color} />
                </View>
                <Text className="text-xs font-semibold text-gray-800 mt-1.5 text-center">
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {isStaff ? (
          <Pressable
            onPress={() => router.push('/library-desk')}
            accessibilityRole="button"
            style={({ pressed }) => ({
              marginHorizontal: 16,
              marginTop: 10,
              borderRadius: 16,
              backgroundColor: pressed ? '#E5E7EB' : '#FFFFFF',
              borderWidth: 1,
              borderColor: '#BFDBFE',
              padding: 14,
              flexDirection: 'row',
              alignItems: 'center',
            })}
          >
            <View className="w-10 h-10 rounded-full bg-blue-50 items-center justify-center">
              <Feather name="briefcase" size={18} color="#2563EB" />
            </View>
            <View className="flex-1 ml-3">
              <Text className="text-[15px] font-semibold text-gray-900">
                Manage Library
              </Text>
              <Text className="text-xs text-gray-500 mt-0.5">
                Issue, return, fines desk, catalogue and policies
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color="#9CA3AF" />
          </Pressable>
        ) : null}

        <View className="flex-row items-center justify-between px-4 mt-5 mb-2">
          <Text className="text-base font-semibold text-gray-900">Catalogue</Text>
          {query.data ? (
            <Text className="text-xs text-gray-500">
              {total} {total === 1 ? 'title' : 'titles'}
            </Text>
          ) : null}
        </View>

        {query.isLoading ? (
          <CenteredLoader label="Loading catalogue…" />
        ) : query.isError ? (
          <ErrorState
            title="Couldn't load the catalogue"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : books.length === 0 ? (
          <EmptyState
            icon="book"
            title={search ? 'No matching books' : 'The catalogue is empty'}
            subtitle={
              search
                ? 'Try a different title, author or ISBN.'
                : 'Books added by the library will appear here.'
            }
          />
        ) : (
          <View style={{ gap: 10 }}>
            {books.map((book) => {
              const available = book.availableCopies ?? 0;
              return (
                <Pressable
                  key={book.id}
                  onPress={() =>
                    router.push({
                      pathname: '/library-book',
                      params: { bookId: book.id },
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
                    <Text className="flex-1 text-[15px] font-semibold text-gray-900 pr-2">
                      {book.title}
                    </Text>
                    <Pill
                      label={available > 0 ? `${available} available` : 'Unavailable'}
                      color={available > 0 ? '#16A34A' : '#6B7280'}
                    />
                  </View>
                  <Text className="text-sm text-gray-600 mt-1">
                    {book.authors.join(', ')}
                  </Text>
                  <View className="flex-row flex-wrap items-center mt-2" style={{ gap: 8 }}>
                    {book.category ? (
                      <Text className="text-[11px] text-gray-500 bg-gray-100 rounded-full px-2 py-0.5">
                        {book.category.name}
                      </Text>
                    ) : null}
                    {book.isbn ? (
                      <Text className="text-[11px] text-gray-400">
                        ISBN {book.isbn}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {totalPages > 1 ? (
          <View className="flex-row items-center justify-center mt-4 px-4" style={{ gap: 12 }}>
            <Pressable
              onPress={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              accessibilityRole="button"
              accessibilityState={{ disabled: page <= 1 }}
              className={`rounded-xl border border-gray-200 bg-white px-4 py-2 ${
                page <= 1 ? 'opacity-40' : ''
              }`}
            >
              <Text className="text-sm font-semibold text-gray-700">Previous</Text>
            </Pressable>
            <Text className="text-xs text-gray-500">
              Page {page} of {totalPages}
            </Text>
            <Pressable
              onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              accessibilityRole="button"
              accessibilityState={{ disabled: page >= totalPages }}
              className={`rounded-xl border border-gray-200 bg-white px-4 py-2 ${
                page >= totalPages ? 'opacity-40' : ''
              }`}
            >
              <Text className="text-sm font-semibold text-gray-700">Next</Text>
            </Pressable>
          </View>
        ) : null}

        {canBorrow ? (
          <Card className="mt-5 py-3">
            <Text className="text-xs text-gray-500 px-4">
              Books are issued at the library counter. Reserve a title only when
              every copy is currently out.
            </Text>
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
