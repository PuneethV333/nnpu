import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowUpRight, LogIn, Mail, Menu, Phone, X } from 'lucide-react';
import { SchoolLogo } from '@/components/SchoolLogo';
import { college, siteNav } from '@/data/college';
import { cn } from '@/lib/cn';
import { buttonPrimaryClass, containerClass } from '@/lib/siteStyles';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'relative rounded-full px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors',
    isActive
      ? 'text-primary after:absolute after:inset-x-3 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-accent'
      : 'text-label hover:text-primary',
  );

/** Top utility strip: intake status on the left, direct lines on the right. */
const UtilityBar = () => (
  <div className="hidden bg-accent text-white sm:block">
    <div
      className={cn(
        containerClass,
        'flex h-9 items-center justify-between gap-4 text-xs font-medium',
      )}
    >
      <p className="flex items-center gap-2">
        <span className="size-1.5 rounded-full bg-white" aria-hidden="true" />
        Admissions open for academic year {college.academicYear}
      </p>
      <div className="flex items-center gap-5">
        <a
          href={college.phones[0].href}
          className="inline-flex items-center gap-1.5 rounded-full transition-opacity hover:opacity-80"
        >
          <Phone className="size-3.5" aria-hidden="true" />
          {college.phones[0].display}
        </a>
        <a
          href={`mailto:${college.email}`}
          className="inline-flex items-center gap-1.5 rounded-full transition-opacity hover:opacity-80"
        >
          <Mail className="size-3.5" aria-hidden="true" />
          {college.email}
        </a>
      </div>
    </div>
  </div>
);

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)';

const subscribeDesktop = (onChange: () => void) => {
  const query = window.matchMedia(DESKTOP_MEDIA_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

const getIsDesktop = () => window.matchMedia(DESKTOP_MEDIA_QUERY).matches;

export const SiteHeader = () => {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [menuPathname, setMenuPathname] = useState(pathname);
  const isDesktop = useSyncExternalStore(subscribeDesktop, getIsDesktop);
  const closeMenu = () => setOpen(false);

  // A back/forward step or a programmatic navigation leaves the panel behind.
  // Adjusting during render closes it before paint, without an effect
  // round-trip — the pattern React recommends for reacting to a changed value.
  if (menuPathname !== pathname) {
    setMenuPathname(pathname);
    setOpen(false);
  }

  // Crossing into the desktop layout retires the mobile panel, and it should
  // not reappear if the window is narrowed again.
  if (isDesktop && open) {
    setOpen(false);
  }

  const menuOpen = open && !isDesktop;

  useEffect(() => {
    if (!menuOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-50">
      <UtilityBar />

      <div className="border-b border-border bg-background/90 backdrop-blur-md">
        <div
          className={cn(
            containerClass,
            'flex h-16 items-center justify-between gap-3 lg:h-[4.5rem]',
          )}
        >
          <Link to="/" className="flex min-w-0 items-center gap-3 rounded-xl">
            <SchoolLogo className="size-11 shrink-0 sm:size-12" />
            <span className="min-w-0 leading-none">
              <span className="block truncate text-[15px] font-bold tracking-[-0.01em] text-primary sm:text-base">
                {college.name}
              </span>
              <span className="mt-1 block text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase lg:hidden xl:block">
                Kengeri Satellite Town, Bengaluru
              </span>
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
            {siteNav.map((item) => (
              <NavLink key={item.to} to={item.to} className={navLinkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/login"
              className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-label transition-colors hover:text-primary md:inline-flex"
            >
              <LogIn className="size-4" aria-hidden="true" />
              Portal
            </Link>
            <div className="hidden sm:block">
              <Link
                to="/contact#enquiry"
                className={cn(buttonPrimaryClass, 'px-4 py-2.5')}
              >
                Enquire
              </Link>
            </div>
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setOpen((value) => !value)}
              className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-card text-primary transition-colors hover:bg-muted lg:hidden"
            >
              {menuOpen ? (
                <X className="size-5" aria-hidden="true" />
              ) : (
                <Menu className="size-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {menuOpen && (
        <div
          id="mobile-nav"
          className="fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto border-t border-border bg-background px-4 pt-2 pb-10 sm:top-[6.25rem] sm:px-6 lg:hidden"
        >
          <nav aria-label="Mobile" className="flex flex-col">
            {siteNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={closeMenu}
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between border-b border-border py-4 text-lg font-medium',
                    isActive ? 'text-accent' : 'text-primary',
                  )
                }
              >
                {item.label}
                <ArrowUpRight className="size-4 text-subtle" aria-hidden="true" />
              </NavLink>
            ))}
          </nav>

          <div className="mt-6 flex flex-col gap-3">
            <Link
              to="/contact#enquiry"
              onClick={closeMenu}
              className={cn(buttonPrimaryClass, 'w-full py-3.5')}
            >
              Enquire about admissions
            </Link>
            <div className="grid grid-cols-2 gap-3">
              <a
                href={college.phones[0].href}
                onClick={closeMenu}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card px-4 py-3 text-sm font-semibold text-primary"
              >
                <Phone className="size-4" aria-hidden="true" />
                Call the office
              </a>
              <Link
                to="/login"
                onClick={closeMenu}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card px-4 py-3 text-sm font-semibold text-primary"
              >
                <LogIn className="size-4" aria-hidden="true" />
                College portal
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
