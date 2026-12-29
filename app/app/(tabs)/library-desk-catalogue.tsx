import React, { useEffect, useMemo, useState } from 'react';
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
import { Feather } from '@expo/vector-icons';
import {
  useCategories,
  useCopies,
  useCreateBook,
  useCreateCategory,
  useCreateCopy,
  useDeleteBook,
  useDeleteCategory,
  useDeleteCopy,
  useSearchBooks,
  useUpdateBook,
  useUpdateCategory,
  useUpdateCopy,
} from '@/src/hooks/useLibrary';
import { useTabBarClearance } from '@/src/hooks/useTabBarClearance';
import { friendlyErrorMessage } from '@/src/libs/errorMessage';
import {
  copyStatusTone,
  formatCalendarDate,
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
import type {
  Book,
  BookCategory,
  BookCopy,
  BookCopyStatus,
} from '@/src/types/library';

type Tab = 'books' | 'categories';
const PAGE_SIZE = 20;

type BookForm = {
  id: string | null;
  title: string;
  authors: string;
  isbn: string;
  publisher: string;
  edition: string;
  language: string;
  categoryId: string;
};

const EMPTY_BOOK_FORM: BookForm = {
  id: null,
  title: '',
  authors: '',
  isbn: '',
  publisher: '',
  edition: '',
  language: '',
  categoryId: '',
};

type CopyForm = {
  id: string | null;
  accessionNumber: string;
  shelf: string;
  price: string;
  acquiredAt: string;
  status: BookCopyStatus;
  originalStatus: BookCopyStatus | null;
};

const EMPTY_COPY_FORM: CopyForm = {
  id: null,
  accessionNumber: '',
  shelf: '',
  price: '',
  acquiredAt: '',
  status: 'Available',
  originalStatus: null,
};

const COPY_STATUS_OPTIONS: Exclude<BookCopyStatus, 'Issued' | 'OnHold'>[] = [
  'Available',
  'Damaged',
  'Withdrawn',
  'Lost',
];

const trimToDate = (value: string | null | undefined): string => {
  if (!value) return '';
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  return match ? match[1] : '';
};

const isDateOnly = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

const SmallButton = ({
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

const TextField = ({
  label,
  value,
  onChangeText,
  placeholder,
  editable = true,
  keyboardType,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  editable?: boolean;
  keyboardType?: 'default' | 'numeric' | 'number-pad';
  autoCapitalize?: 'none' | 'sentences' | 'characters';
}) => (
  <View className="mb-4">
    <FieldLabel>{label}</FieldLabel>
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#9CA3AF"
      editable={editable}
      keyboardType={keyboardType}
      autoCapitalize={autoCapitalize}
      className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[15px] text-gray-900"
    />
  </View>
);

export default function DeskCatalogueScreen() {
  const back = useLibraryBack();
  const tabBarClearance = useTabBarClearance();
  const [tab, setTab] = useState<Tab>('books');

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageError, setPageError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const categoriesQuery = useCategories(true);
  const booksQuery = useSearchBooks({
    search: search || undefined,
    page,
    pageSize: PAGE_SIZE,
  });
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const books = booksQuery.data?.items ?? [];
  const totalPages = booksQuery.data?.totalPages ?? 0;

  const createBook = useCreateBook();
  const updateBook = useUpdateBook();
  const deleteBook = useDeleteBook();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();
  const createCopy = useCreateCopy();
  const updateCopy = useUpdateCopy();
  const deleteCopy = useDeleteCopy();

  // ── book form ──
  const [bookForm, setBookForm] = useState<BookForm | null>(null);
  const [bookFormError, setBookFormError] = useState<string | null>(null);

  // ── category form ──
  const [categoryForm, setCategoryForm] = useState<{
    id: string | null;
    name: string;
  } | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // ── copies sheet ──
  const [copiesBook, setCopiesBook] = useState<Book | null>(null);
  const copiesQuery = useCopies(copiesBook?.id ?? '', !!copiesBook);
  const copies = copiesQuery.data ?? [];
  const [copyForm, setCopyForm] = useState<CopyForm | null>(null);
  const [copyFormError, setCopyFormError] = useState<string | null>(null);
  const [copiesError, setCopiesError] = useState<string | null>(null);

  const openBookCreate = () => {
    setBookFormError(null);
    setBookForm({ ...EMPTY_BOOK_FORM });
  };

  const openBookEdit = (book: Book) => {
    setBookFormError(null);
    setBookForm({
      id: book.id,
      title: book.title,
      authors: book.authors.join(', '),
      isbn: book.isbn ?? '',
      publisher: book.publisher ?? '',
      edition: book.edition ?? '',
      language: book.language ?? '',
      categoryId: book.categoryId ?? '',
    });
  };

  const submitBook = () => {
    if (!bookForm) return;
    setBookFormError(null);
    const title = bookForm.title.trim();
    const authors = bookForm.authors
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (!title) {
      setBookFormError('Title is required.');
      return;
    }
    if (authors.length === 0) {
      setBookFormError('At least one author is required (comma-separated).');
      return;
    }

    if (bookForm.id) {
      updateBook.mutate(
        {
          id: bookForm.id,
          body: {
            title,
            authors,
            isbn: bookForm.isbn.trim() || null,
            publisher: bookForm.publisher.trim() || null,
            edition: bookForm.edition.trim() || null,
            language: bookForm.language.trim() || null,
            categoryId: bookForm.categoryId || null,
          },
        },
        {
          onSuccess: () => setBookForm(null),
          onError: (err) => setBookFormError(friendlyErrorMessage(err)),
        },
      );
    } else {
      createBook.mutate(
        {
          title,
          authors,
          ...(bookForm.isbn.trim() ? { isbn: bookForm.isbn.trim() } : {}),
          ...(bookForm.publisher.trim()
            ? { publisher: bookForm.publisher.trim() }
            : {}),
          ...(bookForm.edition.trim()
            ? { edition: bookForm.edition.trim() }
            : {}),
          ...(bookForm.language.trim()
            ? { language: bookForm.language.trim() }
            : {}),
          ...(bookForm.categoryId ? { categoryId: bookForm.categoryId } : {}),
        },
        {
          onSuccess: () => setBookForm(null),
          onError: (err) => setBookFormError(friendlyErrorMessage(err)),
        },
      );
    }
  };

  const submitCategory = () => {
    if (!categoryForm) return;
    setCategoryError(null);
    const name = categoryForm.name.trim();
    if (!name) {
      setCategoryError('Category name is required.');
      return;
    }
    if (categoryForm.id) {
      updateCategory.mutate(
        { id: categoryForm.id, body: { name } },
        {
          onSuccess: () => setCategoryForm(null),
          onError: (err) => setCategoryError(friendlyErrorMessage(err)),
        },
      );
    } else {
      createCategory.mutate(
        { name },
        {
          onSuccess: () => setCategoryForm(null),
          onError: (err) => setCategoryError(friendlyErrorMessage(err)),
        },
      );
    }
  };

  const confirmDeleteBook = (book: Book) => {
    setPageError(null);
    Alert.alert(
      'Delete book',
      `Delete "${book.title}"? This only works when it has no copies or reservations.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete book',
          style: 'destructive',
          onPress: () =>
            deleteBook.mutate(book.id, {
              onError: (err) => setPageError(friendlyErrorMessage(err)),
            }),
        },
      ],
    );
  };

  const confirmDeleteCategory = (category: BookCategory) => {
    setPageError(null);
    Alert.alert(
      'Delete category',
      `Delete "${category.name}"? It must have no books assigned.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete category',
          style: 'destructive',
          onPress: () =>
            deleteCategory.mutate(category.id, {
              onError: (err) => setPageError(friendlyErrorMessage(err)),
            }),
        },
      ],
    );
  };

  const openCopyCreate = () => {
    setCopyFormError(null);
    setCopyForm({ ...EMPTY_COPY_FORM });
  };

  const openCopyEdit = (copy: BookCopy) => {
    setCopyFormError(null);
    setCopyForm({
      id: copy.id,
      accessionNumber: copy.accessionNumber,
      shelf: copy.shelf ?? '',
      price: copy.price != null ? String(copy.price) : '',
      acquiredAt: trimToDate(copy.acquiredAt),
      status: copy.status,
      originalStatus: copy.status,
    });
  };

  const submitCopy = () => {
    if (!copyForm || !copiesBook) return;
    setCopyFormError(null);
    const accessionNumber = copyForm.accessionNumber.trim();
    if (!accessionNumber) {
      setCopyFormError('Accession number is required.');
      return;
    }
    let price: number | null = null;
    if (copyForm.price.trim()) {
      const parsed = parseWholeRupees(copyForm.price, 0);
      if (parsed === null) {
        setCopyFormError('Price must be a whole rupee amount (0 or more).');
        return;
      }
      price = parsed;
    }
    const acquiredAt = copyForm.acquiredAt.trim();
    if (acquiredAt && !isDateOnly(acquiredAt)) {
      setCopyFormError('Acquired date must be in YYYY-MM-DD format.');
      return;
    }

    if (copyForm.id) {
      const lockedStatus =
        copyForm.originalStatus === 'Issued' ||
        copyForm.originalStatus === 'OnHold';
      updateCopy.mutate(
        {
          bookId: copiesBook.id,
          copyId: copyForm.id,
          body: {
            accessionNumber,
            shelf: copyForm.shelf.trim() || null,
            price,
            acquiredAt: acquiredAt || null,
            ...(lockedStatus
              ? {}
              : {
                  status: copyForm.status as Exclude<
                    BookCopyStatus,
                    'Issued' | 'OnHold'
                  >,
                }),
          },
        },
        {
          onSuccess: () => setCopyForm(null),
          onError: (err) => setCopyFormError(friendlyErrorMessage(err)),
        },
      );
    } else {
      createCopy.mutate(
        {
          bookId: copiesBook.id,
          body: {
            accessionNumber,
            ...(copyForm.shelf.trim() ? { shelf: copyForm.shelf.trim() } : {}),
            ...(price != null ? { price } : {}),
            ...(acquiredAt ? { acquiredAt } : {}),
          },
        },
        {
          onSuccess: () => setCopyForm(null),
          onError: (err) => setCopyFormError(friendlyErrorMessage(err)),
        },
      );
    }
  };

  const confirmDeleteCopy = (copy: BookCopy) => {
    if (!copiesBook) return;
    setCopiesError(null);
    Alert.alert(
      'Delete copy',
      `Delete copy ${copy.accessionNumber}? Copies with loan history must be withdrawn instead.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete copy',
          style: 'destructive',
          onPress: () =>
            deleteCopy.mutate(
              { bookId: copiesBook.id, copyId: copy.id },
              {
                onError: (err) =>
                  setCopiesError(friendlyErrorMessage(err)),
              },
            ),
        },
      ],
    );
  };

  const savingBook = createBook.isPending || updateBook.isPending;
  const savingCategory = createCategory.isPending || updateCategory.isPending;
  const savingCopy = createCopy.isPending || updateCopy.isPending;

  return (
    <RequireLibraryStaff>
      <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
        <LibraryHeader
          title="Catalogue management"
          subtitle="Maintain categories, book titles and physical copies."
          onBack={back}
        />
        <View className="mb-2">
          <PillTabs<Tab>
            options={[
              { value: 'books', label: 'Books' },
              { value: 'categories', label: 'Categories' },
            ]}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setPageError(null);
            }}
          />
        </View>

        {pageError ? (
          <View className="mx-4 mb-2">
            <Banner tone="danger" title="Action failed">
              {pageError}
            </Banner>
          </View>
        ) : null}

        {tab === 'books' ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
            refreshControl={
              <RefreshControl
                refreshing={booksQuery.isRefetching}
                onRefresh={() => void booksQuery.refetch()}
                tintColor="#2563EB"
              />
            }
          >
            <View className="mx-4 mb-3 flex-row items-center" style={{ gap: 8 }}>
              <View className="flex-1 flex-row items-center rounded-xl border border-gray-200 bg-white px-3">
                <Feather name="search" size={16} color="#9CA3AF" />
                <TextInput
                  value={searchInput}
                  onChangeText={setSearchInput}
                  placeholder="Search books…"
                  placeholderTextColor="#9CA3AF"
                  autoCapitalize="none"
                  autoCorrect={false}
                  className="flex-1 py-2.5 px-2 text-[15px] text-gray-900"
                />
              </View>
              <PrimaryButton
                label="Add book"
                icon="plus"
                onPress={openBookCreate}
              />
            </View>

            {booksQuery.isLoading ? (
              <CenteredLoader label="Loading books…" />
            ) : booksQuery.isError ? (
              <ErrorState
                title="Couldn't load books"
                subtitle={friendlyErrorMessage(booksQuery.error)}
                onRetry={() => void booksQuery.refetch()}
              />
            ) : books.length === 0 ? (
              <EmptyState
                icon="book"
                title={search ? 'No matching books' : 'No books yet'}
                subtitle={
                  search
                    ? 'Try a different search.'
                    : 'Add the first title to start the catalogue.'
                }
              />
            ) : (
              <View style={{ gap: 10 }}>
                {books.map((book) => (
                  <View
                    key={book.id}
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
                          {book.title}
                        </Text>
                        <Text className="text-sm text-gray-600 mt-0.5">
                          {book.authors.join(', ')}
                        </Text>
                        <Text className="text-xs text-gray-500 mt-1">
                          {book.category?.name ?? 'Uncategorised'}
                          {book.isbn ? ` · ISBN ${book.isbn}` : ''}
                        </Text>
                      </View>
                      <Pill
                        label={`${book.availableCopies ?? 0} available`}
                        color={
                          (book.availableCopies ?? 0) > 0
                            ? '#16A34A'
                            : '#6B7280'
                        }
                      />
                    </View>
                    <View className="flex-row flex-wrap mt-3" style={{ gap: 8 }}>
                      <SmallButton
                        label="Copies"
                        onPress={() => {
                          setCopiesError(null);
                          setCopyForm(null);
                          setCopiesBook(book);
                        }}
                      />
                      <SmallButton
                        label="Edit"
                        onPress={() => openBookEdit(book)}
                      />
                      <SmallButton
                        label="Delete"
                        tone="danger"
                        onPress={() => confirmDeleteBook(book)}
                      />
                    </View>
                  </View>
                ))}
              </View>
            )}

            {totalPages > 1 ? (
              <View
                className="flex-row items-center justify-center mt-4 px-4"
                style={{ gap: 12 }}
              >
                <SmallButton
                  label="Previous"
                  disabled={page <= 1}
                  onPress={() => setPage((p) => Math.max(1, p - 1))}
                />
                <Text className="text-xs text-gray-500">
                  Page {page} of {totalPages}
                </Text>
                <SmallButton
                  label="Next"
                  disabled={page >= totalPages}
                  onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                />
              </View>
            ) : null}
          </ScrollView>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: tabBarClearance + 24 }}
            refreshControl={
              <RefreshControl
                refreshing={categoriesQuery.isRefetching}
                onRefresh={() => void categoriesQuery.refetch()}
                tintColor="#2563EB"
              />
            }
          >
            <View className="mx-4 mb-3 flex-row justify-end">
              <PrimaryButton
                label="Add category"
                icon="plus"
                onPress={() => {
                  setCategoryError(null);
                  setCategoryForm({ id: null, name: '' });
                }}
              />
            </View>
            {categoriesQuery.isLoading ? (
              <CenteredLoader label="Loading categories…" />
            ) : categoriesQuery.isError ? (
              <ErrorState
                title="Couldn't load categories"
                subtitle={friendlyErrorMessage(categoriesQuery.error)}
                onRetry={() => void categoriesQuery.refetch()}
              />
            ) : categories.length === 0 ? (
              <EmptyState
                icon="folder"
                title="No categories yet"
                subtitle="Create categories to organise the catalogue."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {categories.map((category) => (
                  <View
                    key={category.id}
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
                      <View className="flex-1 pr-2">
                        <Text className="text-[15px] font-semibold text-gray-900">
                          {category.name}
                        </Text>
                        <Text className="text-xs text-gray-500 mt-0.5">
                          {category._count?.books ?? 0}{' '}
                          {(category._count?.books ?? 0) === 1
                            ? 'book'
                            : 'books'}
                        </Text>
                      </View>
                      <View className="flex-row" style={{ gap: 8 }}>
                        <SmallButton
                          label="Rename"
                          onPress={() => {
                            setCategoryError(null);
                            setCategoryForm({
                              id: category.id,
                              name: category.name,
                            });
                          }}
                        />
                        <SmallButton
                          label="Delete"
                          tone="danger"
                          onPress={() => confirmDeleteCategory(category)}
                        />
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        )}

        {bookForm ? (
          <BottomSheet
            title={bookForm.id ? 'Edit book' : 'Add book'}
            onClose={() => {
              if (!savingBook) setBookForm(null);
            }}
          >
            {bookFormError ? (
              <View className="mb-3">
                <Banner tone="danger" title="Couldn't save this book">
                  {bookFormError}
                </Banner>
              </View>
            ) : null}
            <TextField
              label="Title"
              value={bookForm.title}
              onChangeText={(title) => setBookForm({ ...bookForm, title })}
              editable={!savingBook}
            />
            <TextField
              label="Authors (comma-separated)"
              value={bookForm.authors}
              onChangeText={(authors) => setBookForm({ ...bookForm, authors })}
              editable={!savingBook}
            />
            <TextField
              label="ISBN"
              value={bookForm.isbn}
              onChangeText={(isbn) => setBookForm({ ...bookForm, isbn })}
              editable={!savingBook}
              keyboardType="number-pad"
            />
            <TextField
              label="Publisher"
              value={bookForm.publisher}
              onChangeText={(publisher) =>
                setBookForm({ ...bookForm, publisher })
              }
              editable={!savingBook}
            />
            <TextField
              label="Edition"
              value={bookForm.edition}
              onChangeText={(edition) => setBookForm({ ...bookForm, edition })}
              editable={!savingBook}
            />
            <TextField
              label="Language"
              value={bookForm.language}
              onChangeText={(language) =>
                setBookForm({ ...bookForm, language })
              }
              editable={!savingBook}
            />
            <FieldLabel>Category</FieldLabel>
            <View className="flex-row flex-wrap mb-5" style={{ gap: 8 }}>
              <Pressable
                onPress={() => setBookForm({ ...bookForm, categoryId: '' })}
                style={({ pressed }) => ({
                  borderRadius: 9999,
                  borderWidth: 1,
                  borderColor:
                    bookForm.categoryId === '' ? '#2563EB' : '#E5E7EB',
                  backgroundColor:
                    bookForm.categoryId === ''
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
                  style={{
                    color: bookForm.categoryId === '' ? '#FFFFFF' : '#374151',
                  }}
                >
                  Uncategorised
                </Text>
              </Pressable>
              {categories.map((category) => {
                const active = bookForm.categoryId === category.id;
                return (
                  <Pressable
                    key={category.id}
                    onPress={() =>
                      setBookForm({ ...bookForm, categoryId: category.id })
                    }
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
                      {category.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <PrimaryButton
              label={bookForm.id ? 'Save changes' : 'Add book'}
              onPress={submitBook}
              loading={savingBook}
              disabled={savingBook}
            />
          </BottomSheet>
        ) : null}

        {categoryForm ? (
          <BottomSheet
            title={categoryForm.id ? 'Rename category' : 'Add category'}
            onClose={() => {
              if (!savingCategory) setCategoryForm(null);
            }}
          >
            {categoryError ? (
              <View className="mb-3">
                <Banner tone="danger" title="Couldn't save this category">
                  {categoryError}
                </Banner>
              </View>
            ) : null}
            <TextField
              label="Category name"
              value={categoryForm.name}
              onChangeText={(name) => setCategoryForm({ ...categoryForm, name })}
              editable={!savingCategory}
            />
            <PrimaryButton
              label={categoryForm.id ? 'Save changes' : 'Add category'}
              onPress={submitCategory}
              loading={savingCategory}
              disabled={savingCategory}
            />
          </BottomSheet>
        ) : null}

        {copiesBook ? (
          <BottomSheet
            title={
              copyForm
                ? copyForm.id
                  ? 'Edit copy'
                  : 'Add copy'
                : `Copies — ${copiesBook.title}`
            }
            subtitle={
              copyForm
                ? undefined
                : `${copies.length} ${copies.length === 1 ? 'copy' : 'copies'} on record`
            }
            onClose={() => {
              if (savingCopy) return;
              if (copyForm) {
                setCopyForm(null);
                setCopyFormError(null);
              } else {
                setCopiesBook(null);
              }
            }}
          >
            {copyForm ? (
              <>
                {copyFormError ? (
                  <View className="mb-3">
                    <Banner tone="danger" title="Couldn't save this copy">
                      {copyFormError}
                    </Banner>
                  </View>
                ) : null}
                <TextField
                  label="Accession number"
                  value={copyForm.accessionNumber}
                  onChangeText={(accessionNumber) =>
                    setCopyForm({ ...copyForm, accessionNumber })
                  }
                  editable={!savingCopy}
                  autoCapitalize="characters"
                />
                <TextField
                  label="Shelf"
                  value={copyForm.shelf}
                  onChangeText={(shelf) => setCopyForm({ ...copyForm, shelf })}
                  editable={!savingCopy}
                />
                <TextField
                  label="Price (₹, optional)"
                  value={copyForm.price}
                  onChangeText={(price) => setCopyForm({ ...copyForm, price })}
                  editable={!savingCopy}
                  keyboardType="number-pad"
                />
                <TextField
                  label="Acquired date (YYYY-MM-DD, optional)"
                  value={copyForm.acquiredAt}
                  onChangeText={(acquiredAt) =>
                    setCopyForm({ ...copyForm, acquiredAt })
                  }
                  editable={!savingCopy}
                />
                {copyForm.id &&
                copyForm.originalStatus !== 'Issued' &&
                copyForm.originalStatus !== 'OnHold' ? (
                  <>
                    <FieldLabel>Status</FieldLabel>
                    <View className="flex-row flex-wrap mb-5" style={{ gap: 8 }}>
                      {COPY_STATUS_OPTIONS.map((option) => {
                        const active = copyForm.status === option;
                        return (
                          <Pressable
                            key={option}
                            onPress={() =>
                              setCopyForm({ ...copyForm, status: option })
                            }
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
                              style={{
                                color: active ? '#FFFFFF' : '#374151',
                              }}
                            >
                              {option}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                ) : null}
                {copyForm.id &&
                (copyForm.originalStatus === 'Issued' ||
                  copyForm.originalStatus === 'OnHold') ? (
                  <View className="mb-4">
                    <Banner tone="info">
                      Status cannot be changed while the copy is issued or on
                      hold.
                    </Banner>
                  </View>
                ) : null}
                <View className="flex-row" style={{ gap: 8 }}>
                  <View className="flex-1">
                    <SmallButton
                      label="Back to copies"
                      onPress={() => {
                        setCopyForm(null);
                        setCopyFormError(null);
                      }}
                      disabled={savingCopy}
                    />
                  </View>
                  <View className="flex-1">
                    <PrimaryButton
                      label={copyForm.id ? 'Save copy' : 'Add copy'}
                      onPress={submitCopy}
                      loading={savingCopy}
                      disabled={savingCopy}
                    />
                  </View>
                </View>
              </>
            ) : (
              <>
                {copiesError ? (
                  <View className="mb-3">
                    <Banner tone="danger" title="Action failed">
                      {copiesError}
                    </Banner>
                  </View>
                ) : null}
                <View className="mb-3">
                  <PrimaryButton
                    label="Add copy"
                    icon="plus"
                    onPress={openCopyCreate}
                  />
                </View>
                {copiesQuery.isLoading ? (
                  <CenteredLoader label="Loading copies…" />
                ) : copiesQuery.isError ? (
                  <View className="py-4">
                    <ErrorState
                      title="Couldn't load copies"
                      subtitle={friendlyErrorMessage(copiesQuery.error)}
                      onRetry={() => void copiesQuery.refetch()}
                    />
                  </View>
                ) : copies.length === 0 ? (
                  <Text className="text-sm text-gray-500 py-4 text-center">
                    No copies recorded yet.
                  </Text>
                ) : (
                  <View style={{ gap: 10 }}>
                    {copies.map((copy) => (
                      <View
                        key={copy.id}
                        style={{
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: '#E5E7EB',
                          padding: 12,
                          backgroundColor: '#FFFFFF',
                        }}
                      >
                        <View className="flex-row items-start justify-between">
                          <View className="flex-1 pr-2">
                            <Text className="text-[15px] font-semibold text-gray-900">
                              {copy.accessionNumber}
                            </Text>
                            <Text className="text-xs text-gray-500 mt-0.5">
                              {copy.shelf ? `Shelf ${copy.shelf} · ` : ''}
                              {copy.price != null
                                ? formatRupees(copy.price)
                                : 'No price'}
                              {copy.acquiredAt
                                ? ` · acquired ${formatCalendarDate(
                                    copy.acquiredAt,
                                  )}`
                                : ''}
                            </Text>
                          </View>
                          <Pill
                            label={copy.status}
                            color={copyStatusTone(copy.status)}
                          />
                        </View>
                        <View
                          className="flex-row flex-wrap mt-3"
                          style={{ gap: 8 }}
                        >
                          <SmallButton
                            label="Edit"
                            onPress={() => openCopyEdit(copy)}
                          />
                          <SmallButton
                            label="Delete"
                            tone="danger"
                            onPress={() => confirmDeleteCopy(copy)}
                          />
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </>
            )}
          </BottomSheet>
        ) : null}
      </SafeAreaView>
    </RequireLibraryStaff>
  );
}
