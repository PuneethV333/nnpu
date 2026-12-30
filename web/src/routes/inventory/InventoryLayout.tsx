import { Navigate, NavLink, Outlet } from 'react-router-dom';
import { useCanAccessInventory } from '@/hooks/useInventory';
import { cn } from '@/lib/cn';

const LINK_CLASS = ({ isActive }: { isActive: boolean }) =>
  cn(
    'shrink-0 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors',
    isActive
      ? 'bg-accent-soft text-accent'
      : 'text-muted-foreground hover:bg-muted hover:text-primary',
  );

const LINKS = [
  { to: '/inventory', label: 'Overview', end: true },
  { to: '/inventory/items', label: 'Items' },
  { to: '/inventory/rooms', label: 'Rooms' },
  { to: '/inventory/categories', label: 'Categories' },
  { to: '/inventory/history', label: 'History' },
  { to: '/inventory/outstanding', label: 'Outstanding' },
  { to: '/inventory/write-off-requests', label: 'Write-offs' },
  { to: '/inventory/fines', label: 'Fines' },
];

export default function InventoryLayout() {
  const allowed = useCanAccessInventory();
  if (!allowed) return <Navigate to="/home" replace />;

  return (
    <div className="space-y-5">
      <nav
        aria-label="Inventory sections"
        className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-muted bg-card p-1.5"
      >
        {LINKS.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            className={LINK_CLASS}
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
