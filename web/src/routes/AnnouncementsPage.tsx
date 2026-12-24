import { useState } from 'react';
import { Pencil, Plus, Trash2, Volume2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  useAnnouncements,
  useDeleteAnnouncement,
} from '@/hooks/useAnnouncements';
import { AnnouncementFormModal } from '@/components/announcements/AnnouncementForm';
import { AnnouncementDetailModal } from '@/components/announcements/AnnouncementDetailModal';
import {
  ANNOUNCEMENT_TYPE_COPY,
  ANNOUNCEMENT_TYPE_ORDER,
} from '@/lib/announcementType';
import { errorMessage } from '@/lib/errorMessage';
import { cn } from '@/lib/cn';
import type {
  AnnouncementType,
  LatestAnnouncement,
} from '@/types/announcement';
import {
  Banner,
  Button,
  Card,
  PageHeader,
  Pill,
  PillTabs,
} from '@/components/ui/Primitives';
import { ConfirmDialog } from '@/components/ui/Modal';
import {
  EmptyState,
  ErrorState,
  SkeletonCards,
} from '@/components/ui/Feedback';

const PAGE_SIZE = 10;
const MAX_PAGE = 1000;

type Filter = 'All' | AnnouncementType;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'All', label: 'All' },
  ...ANNOUNCEMENT_TYPE_ORDER.map((t) => ({
    value: t as Filter,
    label: ANNOUNCEMENT_TYPE_COPY[t].label,
  })),
];

const AnnouncementRow = ({
  item,
  onOpen,
  onEdit,
  onDelete,
  deleting,
}: {
  item: LatestAnnouncement;
  onOpen: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  deleting?: boolean;
}) => {
  const meta =
    ANNOUNCEMENT_TYPE_COPY[item.type] ?? ANNOUNCEMENT_TYPE_COPY.Normal;
  return (
    <article
      className={cn(
        'rounded-2xl border border-muted bg-card p-4 transition-colors hover:bg-surface',
        deleting && 'opacity-50',
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <Pill label={meta.label} color={meta.color} />
        {onEdit || onDelete ? (
          <div className="flex items-center gap-1">
            {onEdit ? (
              <button
                type="button"
                aria-label="Edit announcement"
                title="Edit announcement"
                onClick={onEdit}
                className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-primary"
              >
                <Pencil className="size-4" aria-hidden="true" />
              </button>
            ) : null}
            {onDelete ? (
              <button
                type="button"
                aria-label="Delete announcement"
                title="Delete announcement"
                disabled={deleting}
                onClick={onDelete}
                className="grid size-8 place-items-center rounded-full text-destructive hover:bg-destructive-soft disabled:opacity-50"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <button type="button" onClick={onOpen} className="block w-full text-left">
        <h3 className="line-clamp-2 text-[15px] font-bold text-primary">
          {item.title}
        </h3>
        <p className="mt-1 line-clamp-3 text-[13px] leading-[19px] text-muted-foreground">
          {item.body}
        </p>
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt=""
            className="mt-2.5 h-36 w-full rounded-xl border border-muted bg-muted object-contain"
          />
        ) : null}
        <div className="mt-3 flex items-center gap-2">
          {item.profilePic ? (
            <img
              src={item.profilePic}
              alt=""
              className="size-[22px] rounded-full object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid size-[22px] place-items-center rounded-full bg-accent/10 text-[10px] font-semibold text-accent"
            >
              {item.name.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="truncate text-xs font-medium text-label">
            {item.name}
          </span>
        </div>
      </button>
    </article>
  );
};

const PageChunk = ({
  page,
  filter,
  isLast,
  onLoadMore,
  onOpen,
  onEdit,
  onDelete,
  deletingId,
}: {
  page: number;
  filter: Filter;
  isLast: boolean;
  onLoadMore: () => void;
  onOpen: (item: LatestAnnouncement) => void;
  onEdit?: (item: LatestAnnouncement) => void;
  onDelete?: (item: LatestAnnouncement) => void;
  deletingId: string | null;
}) => {
  const { data, isLoading, isError, refetch } = useAnnouncements(
    page,
    PAGE_SIZE,
  );

  if (isLoading) {
    return <SkeletonCards count={page === 1 ? 4 : 2} />;
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Couldn't load announcements"
        subtitle="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  }

  if (page === 1 && data.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Volume2}
          title="No announcements yet"
          subtitle="Holiday notices, timetable and result updates will appear here."
        />
      </Card>
    );
  }

  const visible =
    filter === 'All' ? data : data.filter((a) => a.type === filter);
  const hasMore = data.length === PAGE_SIZE && page < MAX_PAGE;

  return (
    <>
      {visible.map((item) => (
        <AnnouncementRow
          key={item.id}
          item={item}
          onOpen={() => onOpen(item)}
          onEdit={onEdit ? () => onEdit(item) : undefined}
          onDelete={onDelete ? () => onDelete(item) : undefined}
          deleting={deletingId === item.id}
        />
      ))}

      {visible.length === 0 && page === 1 ? (
        <p className="py-8 text-center text-sm text-subtle">
          No{' '}
          {filter === 'All'
            ? ''
            : `${ANNOUNCEMENT_TYPE_COPY[filter].label.toLowerCase()} `}
          announcements on this page.
        </p>
      ) : null}

      {isLast && hasMore ? (
        <Button variant="secondary" className="w-full" onClick={onLoadMore}>
          Load older
        </Button>
      ) : null}
    </>
  );
};

export default function AnnouncementsPage() {
  usePageTitle('Announcements');
  const { role } = useAuth();
  const { showToast } = useToast();
  const isAdmin = role === 'Admin';

  const [filter, setFilter] = useState<Filter>('All');
  const [pages, setPages] = useState(1);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<LatestAnnouncement | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LatestAnnouncement | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const remove = useDeleteAnnouncement();
  const deletingId = remove.isPending ? (deleteTarget?.id ?? null) : null;

  const confirmDelete = () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    remove.mutate(deleteTarget.id, {
      onSuccess: () => {
        showToast({
          tone: 'success',
          title: 'Announcement deleted',
          message: deleteTarget.title,
        });
        setDeleteTarget(null);
      },
      onError: (err) => setDeleteError(errorMessage(err, 'Could not delete')),
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Announcements"
        right={
          isAdmin ? (
            <Button icon={Plus} onClick={() => setCreating(true)}>
              New
            </Button>
          ) : null
        }
      />

      <PillTabs options={FILTERS} value={filter} onChange={setFilter} />

      <div className="space-y-3">
        {Array.from({ length: pages }, (_, i) => i + 1).map((page) => (
          <PageChunk
            key={page}
            page={page}
            filter={filter}
            isLast={page === pages}
            onLoadMore={() => setPages((p) => Math.min(p + 1, MAX_PAGE))}
            onOpen={(item) => setViewingId(item.id)}
            onEdit={isAdmin ? setEditing : undefined}
            onDelete={
              isAdmin
                ? (item) => {
                    setDeleteError(null);
                    setDeleteTarget(item);
                  }
                : undefined
            }
            deletingId={deletingId}
          />
        ))}
      </div>

      {viewingId ? (
        <AnnouncementDetailModal
          id={viewingId}
          onClose={() => setViewingId(null)}
        />
      ) : null}

      {isAdmin && creating ? (
        <AnnouncementFormModal onClose={() => setCreating(false)} />
      ) : null}

      {isAdmin && editing ? (
        <AnnouncementFormModal
          key={editing.id}
          initial={editing}
          onClose={() => setEditing(null)}
        />
      ) : null}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete announcement?"
        message={
          deleteTarget
            ? `"${deleteTarget.title}" will be removed for everyone it was sent to.`
            : undefined
        }
        confirmLabel="Delete"
        danger
        loading={remove.isPending}
        onConfirm={confirmDelete}
        onClose={() => {
          if (!remove.isPending) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        {deleteError ? (
          <Banner tone="danger" className="mt-3">
            {deleteError}
          </Banner>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
