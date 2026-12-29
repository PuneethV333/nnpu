import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronLeft, ChevronRight, Library, Search } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useCategories, useIsLibraryStaff, useSearchBooks } from '@/hooks/useLibrary';
import {
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  Pill,
  Select,
} from '@/components/ui/Primitives';
import {
  EmptyState,
  ErrorState,
  SkeletonCards,
} from '@/components/ui/Feedback';
import { friendlyErrorMessage } from '@/lib/queryRetry';

const PAGE_SIZE = 20;

export default function LibraryCataloguePage() {
  usePageTitle('Library');
  const { role } = useAuth();
  const isStaff = useIsLibraryStaff();
  const canBorrow = role === 'Student';
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const categories = useCategories(isStaff);
  const query = useSearchBooks({
    search: search || undefined,
    categoryId: isStaff && categoryId ? categoryId : undefined,
    page,
    pageSize: PAGE_SIZE,
  });

  const books = query.data?.items ?? [];
  const totalPages = query.data?.totalPages ?? 0;
  const total = query.data?.total ?? 0;
  const categoryOptions = useMemo(
    () => categories.data ?? [],
    [categories.data],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Library catalogue"
        subtitle={
          canBorrow
            ? 'Search by title, author or ISBN and reserve a title when no copy is available.'
            : 'Search the library catalogue by title, author or ISBN.'
        }
      />

      <Card className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle"
            aria-hidden="true"
          />
          <Input
            aria-label="Search the catalogue"
            placeholder="Search by title, author or ISBN…"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className="pl-10"
          />
        </div>
        {isStaff && categoryOptions.length > 0 ? (
          <div className="sm:max-w-xs">
            <FieldLabel htmlFor="catalogue-category">Category</FieldLabel>
            <Select
              id="catalogue-category"
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All categories</option>
              {categoryOptions.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
      </Card>

      {query.isLoading ? (
        <SkeletonCards count={6} />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load the catalogue"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : books.length === 0 ? (
        <Card>
          <EmptyState
            icon={Library}
            title={search ? 'No matching books' : 'The catalogue is empty'}
            subtitle={
              search
                ? 'Try a different title, author or ISBN.'
                : 'Books added by the library will appear here.'
            }
            action={
              search ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearchInput('');
                    setSearch('');
                  }}
                >
                  Clear search
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <p>
              {total} {total === 1 ? 'title' : 'titles'}
              {search ? ` matching “${search}”` : ''}
            </p>
            {totalPages > 0 ? (
              <p>
                Page {page} of {totalPages}
              </p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {books.map((book) => {
              const available = book.availableCopies ?? 0;
              return (
                <Link
                  key={book.id}
                  to={`/library/books/${book.id}`}
                  className="group flex flex-col rounded-2xl border border-muted bg-card p-4 transition hover:border-accent/40 hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                      <BookOpen className="size-4" aria-hidden="true" />
                    </span>
                    <Pill
                      label={
                        available > 0 ? `${available} available` : 'Unavailable'
                      }
                      color={available > 0 ? '#16A34A' : '#6B7280'}
                    />
                  </div>
                  <h2 className="mt-3 line-clamp-2 text-[15px] font-semibold text-primary group-hover:text-accent">
                    {book.title}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {book.authors.join(', ')}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-subtle">
                    {book.category ? (
                      <span className="rounded-full bg-muted px-2 py-0.5">
                        {book.category.name}
                      </span>
                    ) : null}
                    {book.isbn ? <span>ISBN {book.isbn}</span> : null}
                  </div>
                </Link>
              );
            })}
          </div>

          {totalPages > 1 ? (
            <div className="flex items-center justify-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                icon={ChevronLeft}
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
    </div>
  );
}
