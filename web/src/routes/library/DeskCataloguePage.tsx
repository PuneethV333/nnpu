import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  FolderPlus,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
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
} from '@/hooks/useLibrary';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  Pill,
  PillTabs,
  Select,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  copyStatusTone,
  formatCalendarDate,
  formatRupees,
  parseWholeRupees,
} from '@/lib/library';
import type { Book, BookCopy, BookCopyStatus, BookCategory } from '@/types/library';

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

export default function DeskCataloguePage() {
  usePageTitle('Catalogue management');
  const [tab, setTab] = useState<Tab>('books');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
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
  const [deleteBookTarget, setDeleteBookTarget] = useState<Book | null>(null);
  const [deleteBookError, setDeleteBookError] = useState<string | null>(null);

  // ── category form ──
  const [categoryForm, setCategoryForm] = useState<{
    id: string | null;
    name: string;
  } | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [deleteCategoryTarget, setDeleteCategoryTarget] =
    useState<BookCategory | null>(null);
  const [deleteCategoryError, setDeleteCategoryError] = useState<string | null>(
    null,
  );

  // ── copies sheet ──
  const [copiesBook, setCopiesBook] = useState<Book | null>(null);
  const copiesQuery = useCopies(copiesBook?.id ?? '', !!copiesBook);
  const copies = copiesQuery.data ?? [];
  const [copyForm, setCopyForm] = useState<CopyForm | null>(null);
  const [copyFormError, setCopyFormError] = useState<string | null>(null);
  const [deleteCopyTarget, setDeleteCopyTarget] = useState<BookCopy | null>(
    null,
  );
  const [deleteCopyError, setDeleteCopyError] = useState<string | null>(null);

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
            ...(copyForm.shelf.trim()
              ? { shelf: copyForm.shelf.trim() }
              : {}),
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

  return (
    <div className="space-y-5">
      <PageHeader
        title="Catalogue management"
        subtitle="Maintain categories, book titles and the physical copies on the shelf."
      />

      <PillTabs<Tab>
        options={[
          { value: 'books', label: 'Books' },
          { value: 'categories', label: 'Categories' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'books' ? (
        <>
          <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-md">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle"
                aria-hidden="true"
              />
              <Input
                aria-label="Search books"
                placeholder="Search by title, author or ISBN…"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                className="pl-10"
              />
            </div>
            <Button icon={Plus} onClick={openBookCreate}>
              Add book
            </Button>
          </Card>

          {booksQuery.isLoading ? (
            <SkeletonRows count={6} />
          ) : booksQuery.isError ? (
            <Card>
              <ErrorState
                title="Couldn't load books"
                subtitle={friendlyErrorMessage(booksQuery.error)}
                onRetry={() => void booksQuery.refetch()}
              />
            </Card>
          ) : books.length === 0 ? (
            <Card>
              <EmptyState
                icon={BookOpen}
                title={search ? 'No matching books' : 'No books yet'}
                subtitle={
                  search
                    ? 'Try a different search.'
                    : 'Add the first title to start the catalogue.'
                }
                action={
                  !search ? (
                    <Button icon={Plus} onClick={openBookCreate}>
                      Add book
                    </Button>
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <>
              <Card className="overflow-hidden p-0">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                      <tr>
                        <th className="px-4 py-3">Title</th>
                        <th className="px-4 py-3">Authors</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">ISBN</th>
                        <th className="px-4 py-3">Available</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {books.map((book) => (
                        <tr
                          key={book.id}
                          className="border-b border-muted last:border-b-0"
                        >
                          <td className="px-4 py-3 font-semibold text-primary">
                            {book.title}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {book.authors.join(', ')}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {book.category?.name ?? '—'}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {book.isbn ?? '—'}
                          </td>
                          <td className="px-4 py-3">
                            <Pill
                              label={String(book.availableCopies ?? 0)}
                              color={
                                (book.availableCopies ?? 0) > 0
                                  ? '#16A34A'
                                  : '#6B7280'
                              }
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={Copy}
                                onClick={() => setCopiesBook(book)}
                              >
                                Copies
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={Edit3}
                                onClick={() => openBookEdit(book)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={Trash2}
                                onClick={() => {
                                  setDeleteBookError(null);
                                  setDeleteBookTarget(book);
                                }}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {totalPages > 1 ? (
                <div className="flex items-center justify-center gap-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={ChevronLeft}
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </>
      ) : (
        <>
          <div className="flex justify-end">
            <Button
              icon={FolderPlus}
              onClick={() => {
                setCategoryError(null);
                setCategoryForm({ id: null, name: '' });
              }}
            >
              Add category
            </Button>
          </div>
          {categoriesQuery.isLoading ? (
            <SkeletonRows count={4} />
          ) : categoriesQuery.isError ? (
            <Card>
              <ErrorState
                title="Couldn't load categories"
                subtitle={friendlyErrorMessage(categoriesQuery.error)}
                onRetry={() => void categoriesQuery.refetch()}
              />
            </Card>
          ) : categories.length === 0 ? (
            <Card>
              <EmptyState
                icon={FolderPlus}
                title="No categories yet"
                subtitle="Create categories to organise the catalogue."
              />
            </Card>
          ) : (
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Books</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((category) => (
                      <tr
                        key={category.id}
                        className="border-b border-muted last:border-b-0"
                      >
                        <td className="px-4 py-3 font-semibold text-primary">
                          {category.name}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {category._count?.books ?? 0}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={Edit3}
                              onClick={() => {
                                setCategoryError(null);
                                setCategoryForm({
                                  id: category.id,
                                  name: category.name,
                                });
                              }}
                            >
                              Rename
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={Trash2}
                              onClick={() => {
                                setDeleteCategoryError(null);
                                setDeleteCategoryTarget(category);
                              }}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Book create/edit */}
      <Modal
        open={!!bookForm}
        onClose={() => !createBook.isPending && !updateBook.isPending && setBookForm(null)}
        title={bookForm?.id ? 'Edit book' : 'Add book'}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setBookForm(null)}
              disabled={createBook.isPending || updateBook.isPending}
            >
              Cancel
            </Button>
            <Button
              loading={createBook.isPending || updateBook.isPending}
              onClick={submitBook}
            >
              {bookForm?.id ? 'Save changes' : 'Add book'}
            </Button>
          </div>
        }
      >
        {bookForm ? (
          <div className="space-y-3">
            {bookFormError ? (
              <Banner tone="danger" title="Couldn't save this book">
                {bookFormError}
              </Banner>
            ) : null}
            <div>
              <FieldLabel htmlFor="book-title">Title</FieldLabel>
              <Input
                id="book-title"
                value={bookForm.title}
                onChange={(event) =>
                  setBookForm({ ...bookForm, title: event.target.value })
                }
                disabled={createBook.isPending || updateBook.isPending}
              />
            </div>
            <div>
              <FieldLabel htmlFor="book-authors">
                Authors (comma-separated)
              </FieldLabel>
              <Input
                id="book-authors"
                value={bookForm.authors}
                onChange={(event) =>
                  setBookForm({ ...bookForm, authors: event.target.value })
                }
                disabled={createBook.isPending || updateBook.isPending}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="book-isbn">ISBN</FieldLabel>
                <Input
                  id="book-isbn"
                  value={bookForm.isbn}
                  onChange={(event) =>
                    setBookForm({ ...bookForm, isbn: event.target.value })
                  }
                  disabled={createBook.isPending || updateBook.isPending}
                />
              </div>
              <div>
                <FieldLabel htmlFor="book-category">Category</FieldLabel>
                <Select
                  id="book-category"
                  value={bookForm.categoryId}
                  onChange={(event) =>
                    setBookForm({ ...bookForm, categoryId: event.target.value })
                  }
                  disabled={createBook.isPending || updateBook.isPending}
                >
                  <option value="">Uncategorised</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="book-publisher">Publisher</FieldLabel>
                <Input
                  id="book-publisher"
                  value={bookForm.publisher}
                  onChange={(event) =>
                    setBookForm({ ...bookForm, publisher: event.target.value })
                  }
                  disabled={createBook.isPending || updateBook.isPending}
                />
              </div>
              <div>
                <FieldLabel htmlFor="book-edition">Edition</FieldLabel>
                <Input
                  id="book-edition"
                  value={bookForm.edition}
                  onChange={(event) =>
                    setBookForm({ ...bookForm, edition: event.target.value })
                  }
                  disabled={createBook.isPending || updateBook.isPending}
                />
              </div>
              <div>
                <FieldLabel htmlFor="book-language">Language</FieldLabel>
                <Input
                  id="book-language"
                  value={bookForm.language}
                  onChange={(event) =>
                    setBookForm({ ...bookForm, language: event.target.value })
                  }
                  disabled={createBook.isPending || updateBook.isPending}
                />
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!deleteBookTarget}
        title="Delete book"
        message={
          deleteBookTarget
            ? `Delete “${deleteBookTarget.title}”? This only works when it has no copies or reservations.`
            : undefined
        }
        confirmLabel="Delete book"
        danger
        loading={deleteBook.isPending}
        onConfirm={() => {
          if (!deleteBookTarget) return;
          setDeleteBookError(null);
          deleteBook.mutate(deleteBookTarget.id, {
            onSuccess: () => setDeleteBookTarget(null),
            onError: (err) => setDeleteBookError(friendlyErrorMessage(err)),
          });
        }}
        onClose={() => !deleteBook.isPending && setDeleteBookTarget(null)}
      >
        {deleteBookError ? (
          <Banner tone="danger" title="Couldn't delete this book" className="mt-3">
            {deleteBookError}
          </Banner>
        ) : null}
      </ConfirmDialog>

      {/* Category create/rename */}
      <Modal
        open={!!categoryForm}
        onClose={() =>
          !createCategory.isPending && !updateCategory.isPending && setCategoryForm(null)
        }
        title={categoryForm?.id ? 'Rename category' : 'Add category'}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setCategoryForm(null)}
              disabled={createCategory.isPending || updateCategory.isPending}
            >
              Cancel
            </Button>
            <Button
              loading={createCategory.isPending || updateCategory.isPending}
              onClick={submitCategory}
            >
              Save
            </Button>
          </div>
        }
      >
        {categoryForm ? (
          <div className="space-y-3">
            {categoryError ? (
              <Banner tone="danger" title="Couldn't save category">
                {categoryError}
              </Banner>
            ) : null}
            <div>
              <FieldLabel htmlFor="category-name">Name</FieldLabel>
              <Input
                id="category-name"
                value={categoryForm.name}
                onChange={(event) =>
                  setCategoryForm({
                    ...categoryForm,
                    name: event.target.value,
                  })
                }
                disabled={createCategory.isPending || updateCategory.isPending}
                autoFocus
              />
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!deleteCategoryTarget}
        title="Delete category"
        message={
          deleteCategoryTarget
            ? `Delete “${deleteCategoryTarget.name}”? Books in it will become uncategorised.`
            : undefined
        }
        confirmLabel="Delete category"
        danger
        loading={deleteCategory.isPending}
        onConfirm={() => {
          if (!deleteCategoryTarget) return;
          setDeleteCategoryError(null);
          deleteCategory.mutate(deleteCategoryTarget.id, {
            onSuccess: () => setDeleteCategoryTarget(null),
            onError: (err) =>
              setDeleteCategoryError(friendlyErrorMessage(err)),
          });
        }}
        onClose={() =>
          !deleteCategory.isPending && setDeleteCategoryTarget(null)
        }
      >
        {deleteCategoryError ? (
          <Banner
            tone="danger"
            title="Couldn't delete this category"
            className="mt-3"
          >
            {deleteCategoryError}
          </Banner>
        ) : null}
      </ConfirmDialog>

      {/* Copies management */}
      <Modal
        open={!!copiesBook}
        onClose={() => {
          if (createCopy.isPending || updateCopy.isPending) return;
          setCopiesBook(null);
          setCopyForm(null);
        }}
        title={copiesBook ? `Copies — ${copiesBook.title}` : 'Copies'}
        size="lg"
        footer={
          <div className="flex justify-between gap-2">
            <Button
              icon={Plus}
              onClick={openCopyCreate}
              disabled={!!copyForm}
            >
              Add copy
            </Button>
            <Button variant="secondary" onClick={() => setCopiesBook(null)}>
              Done
            </Button>
          </div>
        }
      >
        {copiesQuery.isLoading ? (
          <p className="py-4 text-sm text-muted-foreground">Loading copies…</p>
        ) : copiesQuery.isError ? (
          <ErrorState
            title="Couldn't load copies"
            subtitle={friendlyErrorMessage(copiesQuery.error)}
            onRetry={() => void copiesQuery.refetch()}
          />
        ) : copies.length === 0 ? (
          <EmptyState
            icon={Copy}
            title="No copies yet"
            subtitle="Add a physical copy with its accession number."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-muted text-xs font-semibold tracking-wide text-subtle uppercase">
                <tr>
                  <th className="py-2 pr-3">Accession</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Shelf</th>
                  <th className="py-2 pr-3">Price</th>
                  <th className="py-2 pr-3">Acquired</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {copies.map((copy) => (
                  <tr
                    key={copy.id}
                    className="border-b border-muted last:border-b-0"
                  >
                    <td className="py-2.5 pr-3 font-semibold text-primary">
                      {copy.accessionNumber}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Pill
                        label={copy.status}
                        color={copyStatusTone(copy.status)}
                      />
                    </td>
                    <td className="py-2.5 pr-3 text-muted-foreground">
                      {copy.shelf ?? '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-muted-foreground">
                      {copy.price != null ? formatRupees(copy.price) : '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-muted-foreground">
                      {formatCalendarDate(copy.acquiredAt)}
                    </td>
                    <td className="py-2.5">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => openCopyEdit(copy)}
                          disabled={!!copyForm}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setDeleteCopyError(null);
                            setDeleteCopyTarget(copy);
                          }}
                          disabled={!!copyForm}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {copyForm && copiesBook ? (
          <div className="mt-4 space-y-3 rounded-2xl border border-border bg-surface p-4">
            <p className="text-sm font-semibold text-primary">
              {copyForm.id ? 'Edit copy' : 'Add copy'}
            </p>
            {copyFormError ? (
              <Banner tone="danger" title="Couldn't save this copy">
                {copyFormError}
              </Banner>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="copy-accession">Accession number</FieldLabel>
                <Input
                  id="copy-accession"
                  value={copyForm.accessionNumber}
                  onChange={(event) =>
                    setCopyForm({
                      ...copyForm,
                      accessionNumber: event.target.value,
                    })
                  }
                  disabled={createCopy.isPending || updateCopy.isPending}
                  autoFocus
                />
              </div>
              <div>
                <FieldLabel htmlFor="copy-shelf">Shelf</FieldLabel>
                <Input
                  id="copy-shelf"
                  value={copyForm.shelf}
                  onChange={(event) =>
                    setCopyForm({ ...copyForm, shelf: event.target.value })
                  }
                  disabled={createCopy.isPending || updateCopy.isPending}
                />
              </div>
              <div>
                <FieldLabel htmlFor="copy-price">Price (₹)</FieldLabel>
                <Input
                  id="copy-price"
                  inputMode="numeric"
                  placeholder="Whole rupees"
                  value={copyForm.price}
                  onChange={(event) =>
                    setCopyForm({ ...copyForm, price: event.target.value })
                  }
                  disabled={createCopy.isPending || updateCopy.isPending}
                />
              </div>
              <div>
                <FieldLabel htmlFor="copy-acquired">Acquired date</FieldLabel>
                <Input
                  id="copy-acquired"
                  type="date"
                  value={copyForm.acquiredAt}
                  onChange={(event) =>
                    setCopyForm({ ...copyForm, acquiredAt: event.target.value })
                  }
                  disabled={createCopy.isPending || updateCopy.isPending}
                />
              </div>
              {copyForm.id ? (
                <div>
                  <FieldLabel htmlFor="copy-status">Status</FieldLabel>
                  {copyForm.originalStatus === 'Issued' ||
                  copyForm.originalStatus === 'OnHold' ? (
                    <p className="text-sm text-muted-foreground">
                      {copyForm.originalStatus} — managed by loan/reservation
                      flows and cannot be changed here.
                    </p>
                  ) : (
                    <Select
                      id="copy-status"
                      value={copyForm.status}
                      onChange={(event) =>
                        setCopyForm({
                          ...copyForm,
                          status: event.target.value as BookCopyStatus,
                        })
                      }
                      disabled={updateCopy.isPending}
                    >
                      {COPY_STATUS_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </Select>
                  )}
                </div>
              ) : null}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCopyForm(null)}
                disabled={createCopy.isPending || updateCopy.isPending}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                loading={createCopy.isPending || updateCopy.isPending}
                onClick={submitCopy}
              >
                {copyForm.id ? 'Save copy' : 'Add copy'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!deleteCopyTarget}
        title="Delete copy"
        message={
          deleteCopyTarget
            ? `Delete copy ${deleteCopyTarget.accessionNumber}? Copies with loan history must be withdrawn instead.`
            : undefined
        }
        confirmLabel="Delete copy"
        danger
        loading={deleteCopy.isPending}
        onConfirm={() => {
          if (!deleteCopyTarget || !copiesBook) return;
          setDeleteCopyError(null);
          deleteCopy.mutate(
            { bookId: copiesBook.id, copyId: deleteCopyTarget.id },
            {
              onSuccess: () => setDeleteCopyTarget(null),
              onError: (err) => setDeleteCopyError(friendlyErrorMessage(err)),
            },
          );
        }}
        onClose={() => !deleteCopy.isPending && setDeleteCopyTarget(null)}
      >
        {deleteCopyError ? (
          <Banner tone="danger" title="Couldn't delete this copy" className="mt-3">
            {deleteCopyError}
          </Banner>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
