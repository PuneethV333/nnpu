import { Navigate, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useCanAccessLibrary, useIsLibraryStaff } from '@/hooks/useLibrary';
import { cn } from '@/lib/cn';

const LINK_CLASS = ({ isActive }: { isActive: boolean }) =>
  cn(
    'shrink-0 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors',
    isActive
      ? 'bg-accent-soft text-accent'
      : 'text-muted-foreground hover:bg-muted hover:text-primary',
  );

export default function LibraryLayout() {
  const { role } = useAuth();
  const canOpenLibrary = useCanAccessLibrary();
  const isStaff = useIsLibraryStaff();
  const canBorrow = role === 'Student';

  // Keep non-librarian teachers out of every nested library route, including
  // direct URL visits; hiding the nav item alone is not an access check.
  if (!canOpenLibrary) return <Navigate to="/home" replace />;

  const borrowerLinks = [
    { to: '/library', label: 'Catalogue', end: true },
    ...(canBorrow
      ? [
          { to: '/library/my-books', label: 'My books' },
          { to: '/library/reservations', label: 'Reservations' },
          { to: '/library/fines', label: 'My fines' },
        ]
      : []),
  ];

  const staffLinks = [
    { to: '/library/desk/issue', label: 'Issue' },
    { to: '/library/desk/loans', label: 'Loans' },
    { to: '/library/desk/fines', label: 'Fines desk' },
    { to: '/library/desk/catalogue', label: 'Catalogue admin' },
    { to: '/library/desk/policies', label: 'Policies & access' },
  ];

  return (
    <div className="space-y-5">
      <nav
        aria-label="Library sections"
        className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-muted bg-card p-1.5"
      >
        {borrowerLinks.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            className={LINK_CLASS}
          >
            {link.label}
          </NavLink>
        ))}
        {isStaff ? (
          <>
            <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border" />
            {staffLinks.map((link) => (
              <NavLink key={link.to} to={link.to} className={LINK_CLASS}>
                {link.label}
              </NavLink>
            ))}
          </>
        ) : null}
      </nav>
      <Outlet />
    </div>
  );
}
