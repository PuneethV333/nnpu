import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, BookmarkPlus, RefreshCw } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  useBook,
  useCreateReservation,
  useMyLoans,
  useMyReservations,
} from '@/hooks/useLibrary';
import {
  Banner,
  Button,
  Card,
  PageHeader,
  Pill,
  SectionTitle,
} from '@/components/ui/Primitives';
import { CenteredLoader, ErrorState } from '@/components/ui/Feedback';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import { formatCalendarDate } from '@/lib/library';

export default function LibraryBookPage() {
  const { bookId = '' } = useParams();
  const { role } = useAuth();
  const canBorrow = role === 'Student';
  const query = useBook(bookId);
  const myLoans = useMyLoans({ active: true }, canBorrow);
  const myReservations = useMyReservations(canBorrow);
  const reserve = useCreateReservation();
  const [reserveError, setReserveError] = useState<string | null>(null);
  const [justReserved, setJustReserved] = useState(false);

  const book = query.data;
  usePageTitle(book?.title ?? 'Book');

  const activeLoan = canBorrow
    ? (myLoans.data ?? []).find((loan) => loan.copy.book.id === bookId)
    : undefined;
  const openReservation = canBorrow
    ? (myReservations.data ?? []).find(
        (reservation) =>
          reservation.bookId === bookId &&
          (reservation.status === 'Waiting' ||
            reservation.status === 'Ready'),
      )
    : undefined;

  const handleReserve = () => {
    setReserveError(null);
    reserve.mutate(bookId, {
      onSuccess: () => setJustReserved(true),
      onError: (err) => setReserveError(friendlyErrorMessage(err)),
    });
  };

  if (query.isLoading) {
    return (
      <Card>
        <CenteredLoader label="Loading book…" />
      </Card>
    );
  }

  if (query.isError || !book) {
    return (
      <Card>
        <ErrorState
          title="Couldn't load this book"
          subtitle={friendlyErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
        <div className="flex justify-center pb-4">
          <Link
            to="/library"
            className="text-sm font-semibold text-accent hover:underline"
          >
            Back to catalogue
          </Link>
        </div>
      </Card>
    );
  }

  const available = book.availableCopies ?? 0;
  const total = book.totalCopies ?? 0;
  const canReserve =
    canBorrow &&
    available === 0 &&
    !activeLoan &&
    !openReservation &&
    !justReserved &&
    !reserve.isSuccess;

  return (
    <div className="space-y-5">
      <Link
        to="/library"
        className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to catalogue
      </Link>

      <PageHeader
        title={book.title}
        subtitle={book.authors.join(', ')}
        right={
          <Pill
            label={available > 0 ? `${available} of ${total} available` : 'No copies available'}
            color={available > 0 ? '#16A34A' : '#6B7280'}
          />
        }
      />

      {justReserved || reserve.isSuccess ? (
        <Banner tone="success" title="Reservation placed">
          You are on the waiting list. The library will hold a copy for you when
          one is returned.
        </Banner>
      ) : null}
      {reserveError ? (
        <Banner tone="danger" title="Couldn't reserve this book">
          {reserveError}
        </Banner>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <SectionTitle title="Details" />
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold tracking-wide text-subtle uppercase">
                Authors
              </dt>
              <dd className="mt-0.5 text-primary">{book.authors.join(', ')}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold tracking-wide text-subtle uppercase">
                Category
              </dt>
              <dd className="mt-0.5 text-primary">
                {book.category?.name ?? 'Uncategorised'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold tracking-wide text-subtle uppercase">
                ISBN
              </dt>
              <dd className="mt-0.5 text-primary">{book.isbn ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold tracking-wide text-subtle uppercase">
                Publisher
              </dt>
              <dd className="mt-0.5 text-primary">{book.publisher ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold tracking-wide text-subtle uppercase">
                Edition
              </dt>
              <dd className="mt-0.5 text-primary">{book.edition ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold tracking-wide text-subtle uppercase">
                Language
              </dt>
              <dd className="mt-0.5 text-primary">{book.language ?? '—'}</dd>
            </div>
          </dl>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-accent-soft text-accent">
              <BookOpen className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-primary">Availability</p>
              <p className="text-xs text-muted-foreground">
                {available} available · {total} total{' '}
                {total === 1 ? 'copy' : 'copies'}
              </p>
            </div>
          </div>

          {activeLoan ? (
            <Banner
              tone={activeLoan.isOverdue ? 'warning' : 'info'}
              title="This book is with you"
            >
              Due {formatCalendarDate(activeLoan.dueDate)}
              {activeLoan.isOverdue
                ? ` — overdue by ${activeLoan.daysOverdue} ${
                    activeLoan.daysOverdue === 1 ? 'day' : 'days'
                  }`
                : ''}
              . Manage it from My books.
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
                ? 'A copy is being held for you. Collect it from the library before the pickup deadline.'
                : 'You already have a reservation for this title.'}
            </Banner>
          ) : canBorrow && available > 0 ? (
            <Banner tone="info" title="Copies available">
              Reserve is only needed when no copy is available. Visit the library
              counter to borrow a copy.
            </Banner>
          ) : null}

          {canReserve ? (
            <Button
              className="w-full"
              icon={BookmarkPlus}
              loading={reserve.isPending}
              disabled={reserve.isPending}
              onClick={handleReserve}
            >
              Reserve this title
            </Button>
          ) : null}

          {reserve.isSuccess ? (
            <Button
              variant="secondary"
              className="w-full"
              icon={RefreshCw}
              onClick={() => {
                setJustReserved(false);
                reserve.reset();
                void myReservations.refetch();
              }}
            >
              Done
            </Button>
          ) : null}

          {canBorrow ? (
            <Link
              to="/library/my-books"
              className="block text-center text-sm font-semibold text-accent hover:underline"
            >
              View my books
            </Link>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
