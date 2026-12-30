import { Suspense, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useIsFetching, useIsMutating } from '@tanstack/react-query';
import { Bell, LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useCanAccessLibrary } from '@/hooks/useLibrary';
import { useCanAccessInventory } from '@/hooks/useInventory';
import { useNotifications } from '@/hooks/useNotifications';
import { useToast } from '@/hooks/useToast';
import { SchoolLogo } from '@/components/SchoolLogo';
import { Wordmark } from '@/components/Wordmark';
import { CenteredLoader } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';

/**
 * The frame every signed-in screen sits in.
 *
 * Top bar, then content, then a quiet footer. The bar is where the crest and
 * wordmark live for the whole session, so individual screens do not each
 * re-draw a brand lockup and drift apart.
 *
 * Nav follows the signed-in role, the same split as
 * `app/(tabs)/_layout.tsx`: Admin gets the management screens, Teacher gets
 * the teaching screens (home, attendance, classes, marks, announcements), and
 * Student gets their own screens (home, attendance, marks, fees, timetable,
 * announcements).
 */
const ADMIN_NAV = [
  { to: '/home', label: 'Home' },
  { to: '/attendance', label: 'Attendance' },
  { to: '/announcements', label: 'Announcements' },
  { to: '/fees', label: 'Fees' },
  { to: '/inventory', label: 'Inventory' },
  { to: '/school', label: 'College' },
  { to: '/timetable', label: 'Timetable' },
  { to: '/calendar-admin', label: 'Calendar' },
  { to: '/year-setup', label: 'Year setup' },
  { to: '/student-performance', label: 'Performance' },
];

const TEACHER_NAV = [
  { to: '/home', label: 'Home' },
  { to: '/attendance', label: 'Attendance' },
  { to: '/classes', label: 'Classes' },
  { to: '/marks', label: 'Marks' },
  { to: '/inventory', label: 'Inventory' },
  { to: '/announcements', label: 'Announcements' },
];

const STUDENT_NAV = [
  { to: '/home', label: 'Home' },
  { to: '/attendance', label: 'Attendance' },
  { to: '/marks', label: 'Marks' },
  { to: '/fees', label: 'Fees' },
  { to: '/timetable', label: 'Timetable' },
  { to: '/library', label: 'Library' },
  { to: '/announcements', label: 'Announcements' },
];

type NavItem = { to: string; label: string };

const RoleNav = ({
  items,
  className,
}: {
  items: NavItem[];
  className?: string;
}) => (
  <nav aria-label="Main" className={className}>
    {items.map((item) => (
      <NavLink
        key={item.to}
        to={item.to}
        className={({ isActive }) =>
          cn(
            'shrink-0 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors',
            isActive
              ? 'bg-accent-soft text-accent'
              : 'text-muted-foreground hover:bg-muted hover:text-primary',
          )
        }
      >
        {item.label}
      </NavLink>
    ))}
  </nav>
);

export const AppShell = () => {
  const { user, role, logout } = useAuth();
  const notifications = useNotifications();
  const activeRequests = useIsFetching() + useIsMutating();
  const canOpenLibrary = useCanAccessLibrary();
  const canOpenInventory = useCanAccessInventory();
  const baseNavItems =
    role === 'Admin'
      ? ADMIN_NAV
      : role === 'Teacher'
        ? TEACHER_NAV
        : role === 'Student'
          ? STUDENT_NAV
          : null;
  const navItems =
    baseNavItems?.filter((item) => {
      if (item.to === '/library') return canOpenLibrary;
      if (item.to === '/inventory') return canOpenInventory;
      return true;
    }) ?? null;

  const unread = (notifications.data ?? []).filter((n) => !n.isRead).length;
  const name = user?.details?.name ?? '';
  const profilePic = user?.details?.profilePic ?? null;
  const initial = name ? name.charAt(0).toUpperCase() : '?';
  const { showToast } = useToast();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
      showToast({
        tone: 'success',
        title: 'Signed out',
        message: 'You have been successfully signed out.',
        durationMs: 5000,
      });
    } finally {
      setSigningOut(false);
      setConfirmSignOut(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      {activeRequests > 0 ? (
        <div
          role="progressbar"
          aria-label="Loading"
          className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-accent/20"
        >
          <div className="h-full w-1/3 animate-[top-progress_1.1s_ease-in-out_infinite] rounded-full bg-accent" />
        </div>
      ) : null}

      {/* Keyboard users land here first: the top bar has half a dozen
          interactive elements before the page content. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:border focus:border-border focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary focus:shadow-lg"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 sm:px-6">
          <Link
            to="/home"
            className="flex shrink-0 items-center gap-2.5 rounded-lg"
          >
            <SchoolLogo className="size-9" />
            <Wordmark variant="inline" />
          </Link>

          {navItems ? (
            <RoleNav
              items={navItems}
              className="ml-6 hidden items-center gap-1 xl:flex"
            />
          ) : null}

          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/notifications"
              aria-label={
                unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'
              }
              className="relative grid size-10 place-items-center rounded-full bg-muted text-label transition-colors hover:bg-border"
            >
              <Bell className="size-[18px]" aria-hidden="true" />
              {unread > 0 && (
                <span className="absolute top-[9px] right-[9px] size-2 rounded-full bg-destructive ring-2 ring-card" />
              )}
            </Link>

            <Link
              to="/profile"
              aria-label="Profile"
              className="flex items-center gap-2.5 rounded-full border-l border-border py-1 pl-3 transition hover:opacity-80"
            >
              {profilePic ? (
                <img
                  src={profilePic}
                  alt=""
                  className="size-9 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-accent/10 text-[15px] font-semibold text-accent"
                >
                  {initial}
                </span>
              )}
              <span className="hidden leading-tight sm:block">
                <span className="block max-w-[12rem] truncate text-[13px] font-semibold text-primary">
                  {name || 'Signed in'}
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  {role}
                </span>
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setConfirmSignOut(true)}
              aria-label="Sign out"
              className="grid size-10 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
            >
              <LogOut className="size-[18px]" aria-hidden="true" />
            </button>
          </div>
        </div>

        {navItems ? (
          <div className="border-t border-muted xl:hidden">
            <RoleNav
              items={navItems}
              className="mx-auto flex w-full max-w-6xl items-center gap-1 overflow-x-auto px-4 py-2 sm:px-6"
            />
          </div>
        ) : null}
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:px-6 lg:py-8"
      >
        <Suspense fallback={<CenteredLoader label="Loading page…" />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-4 pb-6 sm:px-6">
        <p className="border-t border-border pt-4 text-xs text-subtle">
          © 2026 NNPU Academy
        </p>
      </footer>

      <ConfirmDialog
        open={confirmSignOut}
        title="Sign out"
        message="Are you sure you want to sign out of your account?"
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        danger
        loading={signingOut}
        onConfirm={() => void handleSignOut()}
        onClose={() => !signingOut && setConfirmSignOut(false)}
      />
    </div>
  );
};
