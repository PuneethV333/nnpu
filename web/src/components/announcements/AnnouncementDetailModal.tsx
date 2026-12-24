import { useAnnouncement } from '@/hooks/useAnnouncements';
import { ANNOUNCEMENT_TYPE_COPY } from '@/lib/announcementType';
import { Modal } from '@/components/ui/Modal';
import { ErrorState } from '@/components/ui/Feedback';
import { Pill } from '@/components/ui/Primitives';
import { Skeleton } from '@/components/Skeleton';

const formatExamEnd = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export const AnnouncementDetailModal = ({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) => {
  const { data, isLoading, isError, refetch } = useAnnouncement(id);
  const meta = data
    ? ANNOUNCEMENT_TYPE_COPY[data.type] ?? ANNOUNCEMENT_TYPE_COPY.Normal
    : null;

  return (
    <Modal open onClose={onClose} title="Announcement" size="lg">
      {isLoading ? (
        <div className="space-y-3 py-2">
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      ) : isError || !data || !meta ? (
        <ErrorState
          title="Couldn't load this announcement"
          subtitle="It may have been removed."
          onRetry={() => void refetch()}
        />
      ) : (
        <div>
          <Pill label={meta.label} color={meta.color} />
          <h3 className="mt-3 text-xl font-bold text-primary">{data.title}</h3>
          <div className="mt-2 flex items-center gap-2">
            {data.profilePic ? (
              <img
                src={data.profilePic}
                alt=""
                className="size-[22px] rounded-full object-cover"
              />
            ) : null}
            <span className="text-xs text-muted-foreground">
              Posted by {data.name}
            </span>
          </div>
          {data.type === 'Exam' && data.examEndsAt ? (
            <p className="mt-2 text-xs font-medium text-destructive">
              Exams end {formatExamEnd(data.examEndsAt)}
            </p>
          ) : null}
          <p className="mt-4 text-[15px] leading-6 whitespace-pre-wrap text-label">
            {data.body}
          </p>
          {data.imageUrl ? (
            <img
              src={data.imageUrl}
              alt=""
              className="mt-4 max-h-80 w-full rounded-xl border border-muted bg-muted object-contain"
            />
          ) : null}
        </div>
      )}
    </Modal>
  );
};
