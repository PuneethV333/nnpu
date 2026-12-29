import { useMemo, useState } from 'react';
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  HandCoins,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuth } from '@/hooks/useAuth';
import { useFines, usePayFine, useWaiveFine } from '@/hooks/useLibrary';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  PageHeader,
  Pill,
  PillTabs,
  Select,
  StatCard,
  Textarea,
} from '@/components/ui/Primitives';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import {
  fineStatusTone,
  formatCalendarDate,
  formatIstDateTime,
  formatRupees,
} from '@/lib/library';
import type { FineReason, FineStatus, LibraryFine } from '@/types/library';

type StatusFilter = FineStatus | 'All';
const PAGE_SIZE = 20;

export default function DeskFinesPage() {
  usePageTitle('Fines desk');
  const { user, role } = useAuth();
  const isAdmin = role === 'Admin';
  const [status, setStatus] = useState<StatusFilter>('Pending');
  const [reason, setReason] = useState<FineReason | ''>('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const params = useMemo(
    () => ({
      ...(status !== 'All' ? { status } : {}),
      ...(reason ? { reason } : {}),
    }),
    [status, reason],
  );
  const query = useFines(params);
  const fines = query.data?.items ?? [];
  const totalDue = query.data?.totalDue ?? 0;

  const totalPages = Math.max(1, Math.ceil(fines.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageFines = fines.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const [paying, setPaying] = useState<LibraryFine | null>(null);
  const [waiving, setWaiving] = useState<LibraryFine | null>(null);
  const [waiveNote, setWaiveNote] = useState('');
  const [waiveError, setWaiveError] = useState<string | null>(null);

  const payMutation = usePayFine();
  const waiveMutation = useWaiveFine();

  const isOwnFine = (fine: LibraryFine) =>
    fine.user.id === user?.id && !isAdmin;

  const submitPay = () => {
    if (!paying) return;
    setActionError(null);
    payMutation.mutate(
      { fineId: paying.id },
      {
        onSuccess: (fine) => {
          setPaying(null);
          setNotice(
            `Recorded cash payment of ${formatRupees(fine.amount)} from ${
              fine.user.details?.name ?? 'borrower'
            }.`,
          );
        },
        onError: (err) => {
          setPaying(null);
          setActionError(friendlyErrorMessage(err));
        },
      },
    );
  };

  const submitWaive = () => {
    if (!waiving) return;
    setWaiveError(null);
    const note = waiveNote.trim();
    if (!note) {
      setWaiveError('A reason is required to waive a fine.');
      return;
    }
    waiveMutation.mutate(
      { fineId: waiving.id, note },
      {
        onSuccess: (fine) => {
          setWaiving(null);
          setNotice(
            `Waived ${formatRupees(fine.amount)} fine for ${
              fine.user.details?.name ?? 'borrower'
            }.`,
          );
        },
        onError: (err) => setWaiveError(friendlyErrorMessage(err)),
      },
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fines desk"
        subtitle="Cash is collected at the counter. Mark a fine paid when cash is received, or waive it with a required reason."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Total pending due"
          value={formatRupees(totalDue)}
          hint="All pending library fines"
        />
      </div>

      <Card className="space-y-3">
        <PillTabs<StatusFilter>
          options={[
            { value: 'Pending', label: 'Pending' },
            { value: 'Paid', label: 'Paid' },
            { value: 'Waived', label: 'Waived' },
            { value: 'All', label: 'All' },
          ]}
          value={status}
          onChange={(next) => {
            setStatus(next);
            setPage(1);
          }}
        />
        <div className="max-w-xs">
          <FieldLabel htmlFor="fine-reason-filter">Reason</FieldLabel>
          <Select
            id="fine-reason-filter"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value as FineReason | '');
              setPage(1);
            }}
          >
            <option value="">All reasons</option>
            <option value="Overdue">Overdue</option>
            <option value="Damage">Damage</option>
            <option value="Lost">Lost</option>
          </Select>
        </div>
      </Card>

      {notice ? (
        <Banner tone="success" title="Done">
          {notice}
        </Banner>
      ) : null}
      {actionError ? (
        <Banner tone="danger" title="Action failed">
          {actionError}
        </Banner>
      ) : null}

      {query.isLoading ? (
        <SkeletonRows count={6} />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="Couldn't load fines"
            subtitle={friendlyErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : fines.length === 0 ? (
        <Card>
          <EmptyState
            icon={Banknote}
            title="No fines in this view"
            subtitle="Try another status or reason filter."
          />
        </Card>
      ) : (
        <>
          <Card className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="border-b border-muted bg-surface text-xs font-semibold tracking-wide text-subtle uppercase">
                  <tr>
                    <th className="px-4 py-3">Borrower</th>
                    <th className="px-4 py-3">Book</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Recorded</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageFines.map((fine) => {
                    const blocked = isOwnFine(fine);
                    return (
                      <tr
                        key={fine.id}
                        className="border-b border-muted last:border-b-0"
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-primary">
                            {fine.user.details?.name ?? 'Unnamed borrower'}
                          </p>
                          <p className="text-xs text-subtle">
                            {fine.user.role}
                            {fine.user.details?.email
                              ? ` · ${fine.user.details.email}`
                              : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-label">
                            {fine.loan.copy.book.title}
                          </p>
                          <p className="text-xs text-subtle">
                            {fine.loan.copy.accessionNumber} · due{' '}
                            {formatCalendarDate(fine.loan.dueDate)}
                          </p>
                        </td>
                        <td className="px-4 py-3">{fine.reason}</td>
                        <td className="px-4 py-3 font-bold text-primary">
                          {formatRupees(fine.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <Pill
                            label={fine.status}
                            color={fineStatusTone(fine.status)}
                          />
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {formatIstDateTime(fine.createdAt)}
                          {fine.settledAt ? (
                            <span className="block">
                              Settled {formatIstDateTime(fine.settledAt)}
                              {fine.settledBy?.details?.name
                                ? ` by ${fine.settledBy.details.name}`
                                : ''}
                            </span>
                          ) : null}
                          {fine.note ? (
                            <span className="block text-label">
                              Note: {fine.note}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          {fine.status === 'Pending' ? (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  icon={CheckCircle2}
                                  disabled={blocked}
                                  title={
                                    blocked
                                      ? 'Librarians cannot settle their own fines; an Admin must do it.'
                                      : undefined
                                  }
                                  onClick={() => setPaying(fine)}
                                >
                                  Mark as paid (cash received)
                                </Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  icon={HandCoins}
                                  disabled={blocked}
                                  title={
                                    blocked
                                      ? 'Librarians cannot settle their own fines; an Admin must do it.'
                                      : undefined
                                  }
                                  onClick={() => {
                                    setWaiveNote('');
                                    setWaiveError(null);
                                    setWaiving(fine);
                                  }}
                                >
                                  Waive
                                </Button>
                              </div>
                              {blocked ? (
                                <p className="text-right text-xs text-muted-foreground">
                                  You cannot settle your own fine; an Admin must
                                  do it.
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <p className="text-right text-xs text-subtle">—</p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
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
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {safePage} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={!!paying}
        title="Mark fine as paid"
        message={
          paying
            ? `Confirm cash received: ${formatRupees(paying.amount)} from ${
                paying.user.details?.name ?? 'this borrower'
              } for “${paying.loan.copy.book.title}”?`
            : undefined
        }
        confirmLabel="Mark as paid (cash received)"
        loading={payMutation.isPending}
        onConfirm={submitPay}
        onClose={() => !payMutation.isPending && setPaying(null)}
      />

      <Modal
        open={!!waiving}
        onClose={() => !waiveMutation.isPending && setWaiving(null)}
        title="Waive fine"
        subtitle={
          waiving
            ? `${formatRupees(waiving.amount)} · ${waiving.user.details?.name ?? 'Borrower'}`
            : undefined
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setWaiving(null)}
              disabled={waiveMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              loading={waiveMutation.isPending}
              onClick={submitWaive}
            >
              Waive fine
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {waiveError ? (
            <Banner tone="danger" title="Couldn't waive this fine">
              {waiveError}
            </Banner>
          ) : null}
          <div>
            <FieldLabel htmlFor="waive-note">Reason for waiving</FieldLabel>
            <Textarea
              id="waive-note"
              placeholder="Required — e.g. approved by principal"
              value={waiveNote}
              onChange={(event) => setWaiveNote(event.target.value)}
              disabled={waiveMutation.isPending}
              autoFocus
            />
            <p className="mt-1 text-xs text-muted-foreground">
              A note is required and is stored with the fine.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
