import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Camera,
  ChevronRight,
  Library,
  Lock,
  LogOut,
  ReceiptText,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { ProfilePicModal } from '@/components/profile/ProfilePicModal';
import {
  Card,
  PageHeader,
  SectionTitle,
  StatCard,
} from '@/components/ui/Primitives';
import { CenteredLoader, ErrorState } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Modal';

export default function ProfilePage() {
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

  const isAdmin = user.role === 'Admin';
  const isTeacher = user.role === 'Teacher';
  const name = user.details?.name ?? user.role;
  const profilePic = user.details?.profilePic ?? null;
  const school = user.school;
  const hasGenderStats =
    school?.noOfBoys != null || school?.noOfGirls != null;
  const classTeacherOf = user.classTeacherOf;
  const teachingSubjects = user.teachingSubjects;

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
      <PageHeader title="Profile" subtitle="Your account and college details" />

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

        {school?.name ? (
          <p className="mt-2 text-sm text-muted-foreground">{school.name}</p>
        ) : null}
      </Card>

      {isTeacher ? (
        <>
          {classTeacherOf ? (
            <Card>
              <p className="text-xs font-semibold tracking-wide text-subtle uppercase">
                Class teacher
              </p>
              <p className="mt-1 text-lg font-bold text-primary">
                {classTeacherOf.name}
              </p>
              {classTeacherOf.class ? (
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {classTeacherOf.class.name}
                </p>
              ) : null}
            </Card>
          ) : null}

          <Card>
            <SectionTitle title="Teaching subjects" />
            {teachingSubjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No subjects assigned yet.
              </p>
            ) : (
              <ul>
                {teachingSubjects.map((item, index) => (
                  <li
                    key={`${item.subject.name}-${item.section.name}-${index}`}
                    className="flex items-center justify-between gap-3 border-b border-muted py-3 first:pt-0 last:border-b-0 last:pb-0"
                  >
                    <span className="truncate text-[15px] font-medium text-primary">
                      {item.subject.name}
                    </span>
                    <span className="shrink-0 text-sm text-muted-foreground">
                      {item.section.name}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : null}

      {isAdmin ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCard label="Students" value={school?.noOfStudents ?? 0} />
            <StatCard label="Teachers" value={school?.noOfTeacher ?? 0} />
          </div>

          {hasGenderStats ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <StatCard label="Boys" value={school?.noOfBoys ?? 0} />
              <StatCard label="Girls" value={school?.noOfGirls ?? 0} />
            </div>
          ) : null}
        </>
      ) : null}

      <Card className="overflow-hidden p-0">
        {isAdmin || (isTeacher && user.isLibrarian) ? (
          <Link
            to="/library/desk"
            className="flex items-center gap-3 border-b border-muted px-4 py-4 transition hover:bg-muted"
          >
            <Library className="size-[18px] text-accent" aria-hidden="true" />
            <span className="flex-1 text-[15px] font-semibold text-accent">
              Manage Library
            </span>
            <ChevronRight
              className="size-[18px] text-subtle"
              aria-hidden="true"
            />
          </Link>
        ) : null}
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
          to="/library/reservations"
          className="flex items-center gap-3 border-b border-muted px-4 py-4 transition hover:bg-muted"
        >
          <BookOpen className="size-[18px] text-label" aria-hidden="true" />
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
          <ChevronRight className="size-[18px] text-subtle" aria-hidden="true" />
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
