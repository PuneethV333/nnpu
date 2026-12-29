import { Link } from 'react-router-dom';
import {
  BookOpen,
  BookPlus,
  ChevronRight,
  IndianRupee,
  Library,
  ScrollText,
  type LucideIcon,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuth } from '@/hooks/useAuth';
import { Card, PageHeader } from '@/components/ui/Primitives';

const LINKS: {
  to: string;
  label: string;
  description: string;
  icon: LucideIcon;
  color: string;
}[] = [
  {
    to: '/library/desk/issue',
    label: 'Issue a book',
    description: 'Scan or type an accession number and choose a borrower.',
    icon: BookPlus,
    color: '#2563EB',
  },
  {
    to: '/library/desk/loans',
    label: 'Loans',
    description: 'Active and overdue loans: return, renew or mark lost.',
    icon: BookOpen,
    color: '#7C3AED',
  },
  {
    to: '/library/desk/fines',
    label: 'Fines desk',
    description: 'Record cash payments or waive pending fines.',
    icon: IndianRupee,
    color: '#D97706',
  },
  {
    to: '/library/desk/catalogue',
    label: 'Catalogue management',
    description: 'Manage categories, titles and physical copies.',
    icon: Library,
    color: '#16A34A',
  },
  {
    to: '/library/desk/policies',
    label: 'Policies & access',
    description: 'Borrowing rules and librarian assignment.',
    icon: ScrollText,
    color: '#0891B2',
  },
];

export default function LibraryDeskHomePage() {
  usePageTitle('Library desk');
  const { role } = useAuth();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Library desk"
        subtitle={
          role === 'Admin'
            ? 'Issue and return books, manage the catalogue, policies and librarian access.'
            : 'Issue and return books, record cash fines and manage the catalogue.'
        }
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {LINKS.map(({ to, label, description, icon: Icon, color }) => (
          <Link
            key={to}
            to={to}
            className="group flex items-start gap-3 rounded-2xl border border-muted bg-card p-4 transition hover:border-accent/40"
          >
            <span
              className="grid size-10 shrink-0 place-items-center rounded-xl"
              style={{ backgroundColor: `${color}1A`, color }}
            >
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-primary group-hover:text-accent">
                {label}
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {description}
              </span>
            </span>
            <ChevronRight
              className="mt-1 size-4 shrink-0 text-subtle"
              aria-hidden="true"
            />
          </Link>
        ))}
      </div>
      <Card>
        <p className="text-xs text-muted-foreground">
          Librarians cannot issue books to themselves, and cannot mark their own
          fines paid or waived — an Admin must do that.
        </p>
      </Card>
    </div>
  );
}
