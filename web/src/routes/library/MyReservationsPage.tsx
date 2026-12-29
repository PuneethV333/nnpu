import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useCancelReservation, useMyReservations } from '@/hooks/useLibrary';
import {
  Banner,
  Button,
  Card,
  PageHeader,
  Pill,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Modal';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  formatIstDateTime,
  reservationStatusTone,
} from '@/lib/library';
import type { BookReservation } from '@/types/library';
import { cn } from '@/lib/cn';

export default function MyReservationsPage() {
  usePageTitle('Reservations');
  const [searchParams] = useSearchParams();
  const highlightReservationId = searchParams.get('reservationId');
  const query = useMyReservations();
  const cancel = useCancelReservation();
  const [selected, setSelected] = useState<BookReservation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reservations = query.data ?? [];

  const handleCancel = () => {
    if (!selected) return;
    setError(null);
    cancel.mutate(selected.id, {
      onSuccess: () => setSelected(null),
      onError: (err) => {
        setError(friendlyErrorMessage(err));
        setSelected(null);
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reservations"
        subtitle="Titles you are waiting for, and copies ready to collect."
      />

      {error ? (
        <Banner tone="danger" title="Couldn't cancel reservation">
          {error}
        </Banner>
      ) : null}

      {query.isLoading ? (
        <SkeletonRows count={3} />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load your reservations"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : reservations.length === 0 ? (
        <Card>
          <EmptyState
            icon={Bookmark}
            title="No reservations"
            subtitle="Reserve a title from the catalogue when every copy is out."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {reservations.map((reservation) => {
            const canCancel =
              reservation.status === 'Waiting' ||
              reservation.status === 'Ready';
            const highlighted = highlightReservationId === reservation.id;
            return (
              <Card
                key={reservation.id}
                className={cn(
                  'space-y-3',
                  highlighted && 'border-accent ring-2 ring-accent/20',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-primary">
                      {reservation.book.title}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {reservation.book.authors.join(', ')}
                    </p>
                    {reservation.book.isbn ? (
                      <p className="mt-0.5 text-xs text-subtle">
                        ISBN {reservation.book.isbn}
                      </p>
                    ) : null}
                  </div>
                  <Pill
                    label={reservation.status}
                    color={reservationStatusTone(reservation.status)}
                  />
                </div>

                {reservation.status === 'Ready' ? (
                  <Banner
                    tone="success"
                    title="Ready for pickup"
                    action={
                      canCancel ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelected(reservation)}
                        >
                          Cancel
                        </Button>
                      ) : undefined
                    }
                  >
                    Collect your copy
                    {reservation.copy
                      ? ` (accession ${reservation.copy.accessionNumber})`
                      : ''}{' '}
                    before{' '}
                    <strong>
                      {formatIstDateTime(reservation.expiresAt ?? null)}
                    </strong>
                    .
                  </Banner>
                ) : reservation.status === 'Waiting' ? (
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm text-muted-foreground">
                      Waiting for a copy to be returned. Reserved{' '}
                      {formatIstDateTime(reservation.createdAt)}.
                    </p>
                    {canCancel ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelected(reservation)}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {reservation.status} · reserved{' '}
                    {formatIstDateTime(reservation.createdAt)}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!selected}
        title="Cancel reservation"
        message={
          selected
            ? `Cancel your reservation for “${selected.book.title}”?`
            : undefined
        }
        confirmLabel="Cancel reservation"
        cancelLabel="Keep it"
        danger
        loading={cancel.isPending}
        onConfirm={handleCancel}
        onClose={() => !cancel.isPending && setSelected(null)}
      />
    </div>
  );
}
