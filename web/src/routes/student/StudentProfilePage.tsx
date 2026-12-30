import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Bookmark,
  Camera,
  ChevronRight,
  Lock,
  LogOut,
  PackageOpen,
  ReceiptText,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { ProfilePicModal } from '@/components/profile/ProfilePicModal';
import { Card, PageHeader } from '@/components/ui/Primitives';
import { CenteredLoader, ErrorState } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Modal';

const getAcronym = (name: string): string =>
  name
    .split(/[\s,]+/)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

const InfoRow = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-center justify-between gap-4 border-b border-muted px-4 py-3 last:border-b-0">
    <span className="shrink-0 text-sm text-muted-foreground">{label}</span>
    <span className="min-w-0 text-right text-sm font-semibold text-primary">
      {value}
    </span>
  </div>
);

export default function StudentProfilePage() {
  usePageTitle('Profile');
  const { user, isLoading, refreshUser, logout } = useAuth();
  const [picking, setPicking] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  if (isLoading) {
    return <CenteredLoader label="Loading your profile…" />;
  }

  if (!user) {
    return (
      <Card>
        <ErrorState
          title="Profile unavailable"
          subtitle="We couldn't load your account details."
          onRetry={() => void refreshUser()}
        />
      </Card>
    );
  }

  const name = user.details?.name ?? 'Student';
  const profilePic = user.details?.profilePic ?? null;
  const schoolName = user.school?.name ?? '';
  const combination = user.combination
    ? `${getAcronym(user.combination.name)} (${user.combination.stream})`
    : '-';

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Profile" subtitle="Your account and class details" />

      <Card className="flex flex-col items-center px-6 py-8 text-center">
        <button
          type="button"
          onClick={() => setPicking(true)}
          aria-label="Change profile picture"
          className="relative rounded-full transition active:opacity-80"
        >
          {profilePic ? (
            <img
              src={profilePic}
              alt=""
              className="size-24 rounded-full object-cover"
            />
          ) : (
            <span className="grid size-24 place-items-center rounded-full bg-accent/10 text-3xl font-bold text-accent">
              {name.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full border-2 border-card bg-accent text-white">
            <Camera className="size-3.5" aria-hidden="true" />
          </span>
        </button>

        <h2 className="mt-3 text-xl font-bold text-primary">{name}</h2>

        <span className="mt-1.5 rounded-full bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
          {user.role}
        </span>

        {schoolName ? (
          <p className="mt-2 text-sm text-muted-foreground">{schoolName}</p>
        ) : null}
      </Card>

      <section aria-label="Student details">
        <h2 className="mb-2 text-base font-semibold text-primary">
          Student Details
        </h2>
        <Card className="overflow-hidden p-0">
          <InfoRow label="Class" value={user.section?.class?.name ?? '-'} />
          <InfoRow label="Section" value={user.section?.name ?? '-'} />
          <InfoRow label="Combination" value={combination} />
          <InfoRow label="Second Language" value={user.language ?? '-'} />
          <InfoRow
            label="Class Teacher"
            value={user.section?.classTeacher?.details?.name ?? '-'}
          />
        </Card>
      </section>

      <Card className="overflow-hidden p-0">
        <Link
          to="/library/my-books"
          className="flex items-center gap-3 border-b border-muted px-4 py-4 transition hover:bg-muted"
        >
          <BookOpen className="size-[18px] text-label" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-medium text-label">
            My borrowed books
          </span>
          <ChevronRight className="size-[18px] text-subtle" aria-hidden="true" />
        </Link>
        <Link
          to="/library/fines"
          className="flex items-center gap-3 border-b border-muted px-4 py-4 transition hover:bg-muted"
        >
          <ReceiptText className="size-[18px] text-label" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-medium text-label">
            Library fines
          </span>
          <ChevronRight className="size-[18px] text-subtle" aria-hidden="true" />
        </Link>
        <Link
          to="/inventory-fines"
          className="flex items-center gap-3 border-b border-muted px-4 py-4 transition hover:bg-muted"
        >
          <PackageOpen className="size-[18px] text-label" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-medium text-label">
            Inventory fines
          </span>
          <ChevronRight className="size-[18px] text-subtle" aria-hidden="true" />
        </Link>
        <Link
          to="/library/reservations"
          className="flex items-center gap-3 border-b border-muted px-4 py-4 transition hover:bg-muted"
        >
          <Bookmark className="size-[18px] text-label" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-medium text-label">
            Reservations
          </span>
          <ChevronRight className="size-[18px] text-subtle" aria-hidden="true" />
        </Link>
        <Link
          to="/change-password"
          className="flex items-center gap-3 border-b border-muted px-4 py-4 transition hover:bg-muted"
        >
          <Lock className="size-[18px] text-label" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-medium text-label">
            Change Password
          </span>
          <ChevronRight
            className="size-[18px] text-subtle"
            aria-hidden="true"
          />
        </Link>
        <button
          type="button"
          onClick={() => setConfirmLogout(true)}
          disabled={loggingOut}
          className="flex w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-muted disabled:opacity-50"
        >
          <LogOut className="size-[18px] text-destructive" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-medium text-destructive">
            {loggingOut ? 'Logging out…' : 'Logout'}
          </span>
        </button>
      </Card>

      <ProfilePicModal open={picking} onClose={() => setPicking(false)} />

      <ConfirmDialog
        open={confirmLogout}
        title="Log out"
        message="Are you sure you want to log out?"
        confirmLabel="Log out"
        danger
        loading={loggingOut}
        onConfirm={() => void handleLogout()}
        onClose={() => !loggingOut && setConfirmLogout(false)}
      />
    </div>
  );
}
