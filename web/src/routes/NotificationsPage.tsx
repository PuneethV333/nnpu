import { useMemo, useState } from 'react';
import { BellOff, Check, RefreshCw } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useToast } from '@/hooks/useToast';
import { useNotifications } from '@/hooks/useNotifications';
import { useMarkNotificationRead } from '@/hooks/useProfile';
import { notificationMetaFor } from '@/lib/notificationMeta';
import { errorMessage } from '@/lib/errorMessage';
import { cn } from '@/lib/cn';
import type { Notification } from '@/types/notification';
import {
  Button,
  Card,
  IconButton,
  PageHeader,
} from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/Feedback';

const formatTimestamp = (d: Date): string => {
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  if (sameDay) {
    return d.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const formatFullTimestamp = (d: Date): string =>
  `${d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })} · ${d.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  })}`;

const NotificationRow = ({
  item,
  onOpen,
}: {
  item: Notification;
  onOpen: () => void;
}) => {
  const meta = notificationMetaFor(item.type);
  const Icon = meta.icon;

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'flex w-full items-start gap-3 border-b border-muted px-4 py-4 text-left transition last:border-b-0 hover:bg-muted',
        item.isRead ? 'bg-card' : 'bg-accent-soft',
      )}
    >
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full border border-border bg-card text-label">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-[15px]',
            item.isRead
              ? 'font-medium text-label'
              : 'font-semibold text-primary',
          )}
        >
          {item.title}
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">
          {item.body}
        </span>
        <span className="mt-1 block text-xs text-subtle">
          {formatTimestamp(item.createdAt)}
        </span>
      </span>
      {!item.isRead ? (
        <span
          aria-label="Unread"
          className="mt-2 size-2 shrink-0 rounded-full bg-accent"
        />
      ) : null}
    </button>
  );
};

export default function NotificationsPage() {
  usePageTitle('Notifications');
  const { data, isLoading, isError, isFetching, refetch } = useNotifications();
  const { mutate: markRead } = useMarkNotificationRead();
  const { showToast } = useToast();
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [selected, setSelected] = useState<Notification | null>(null);

  const notifications = useMemo(() => data ?? [], [data]);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );
  const visible = useMemo(
    () => (onlyUnread ? notifications.filter((n) => !n.isRead) : notifications),
    [notifications, onlyUnread],
  );

  const openNotification = (item: Notification) => {
    if (!item.isRead) {
      markRead(item.id, {
        onError: (err) =>
          showToast({
            tone: 'error',
            title: "Couldn't mark as read",
            message: errorMessage(err),
          }),
      });
    }
    setSelected(item);
  };

  const selectedMeta = selected ? notificationMetaFor(selected.type) : null;
  const SelectedIcon = selectedMeta?.icon;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`
            : "You're all caught up"
        }
        right={
          <div className="flex items-center gap-2">
            {unreadCount > 0 ? (
              <button
                type="button"
                aria-pressed={onlyUnread}
                onClick={() => setOnlyUnread((v) => !v)}
                className={cn(
                  'h-9 rounded-full border px-4 text-xs font-semibold transition',
                  onlyUnread
                    ? 'border-accent bg-accent text-white'
                    : 'border-border bg-card text-label hover:bg-muted',
                )}
              >
                Unread
              </button>
            ) : null}
            <IconButton
              label="Refresh notifications"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw
                className={cn('size-4', isFetching && 'animate-spin')}
                aria-hidden="true"
              />
            </IconButton>
          </div>
        }
      />

      {isLoading ? (
        <SkeletonRows count={6} />
      ) : isError ? (
        <Card>
          <ErrorState
            title="Couldn't load notifications"
            subtitle="Check your connection and try again."
            onRetry={() => void refetch()}
          />
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={onlyUnread ? Check : BellOff}
            title={onlyUnread ? "You're all caught up" : 'No notifications yet'}
            subtitle={
              onlyUnread
                ? 'Nothing unread right now.'
                : 'Fee reminders, marks results and announcements will show up here.'
            }
          />
        </Card>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-muted bg-card">
          {visible.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              onOpen={() => openNotification(item)}
            />
          ))}
        </div>
      )}

      {selected && selectedMeta && SelectedIcon ? (
        <Modal
          open
          onClose={() => setSelected(null)}
          title="Notification"
          size="md"
          footer={
            <div className="flex justify-end">
              <Button onClick={() => setSelected(null)}>Close</Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-label">
                <SelectedIcon className="size-[18px]" aria-hidden="true" />
              </span>
              <span
                className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: `${selectedMeta.color}1A`,
                  color: selectedMeta.color,
                }}
              >
                {selectedMeta.label}
              </span>
            </div>

            <div>
              <h3 className="text-xl font-bold text-primary">
                {selected.title}
              </h3>
              <p className="mt-1.5 text-xs text-subtle">
                {formatFullTimestamp(selected.createdAt)}
              </p>
            </div>

            <div className="h-px bg-muted" />

            <p className="text-[15px] leading-6 text-label">{selected.body}</p>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
