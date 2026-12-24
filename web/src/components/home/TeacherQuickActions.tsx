import { Link } from 'react-router-dom';
import {
  ChevronRight,
  ClipboardCheck,
  PencilLine,
  type LucideIcon,
} from 'lucide-react';

type Action = {
  to: string;
  label: string;
  icon: LucideIcon;
  color: string;
};

/** Same two actions, labels and colours as the app's teacher home. */
const ACTIONS: Action[] = [
  {
    to: '/attendance',
    label: 'Mark attendance',
    icon: ClipboardCheck,
    color: '#2563EB',
  },
  {
    to: '/marks',
    label: 'Enter marks',
    icon: PencilLine,
    color: '#16A34A',
  },
];

export const TeacherQuickActions = () => (
  <div className="grid gap-3 sm:grid-cols-2">
    {ACTIONS.map(({ to, label, icon: Icon, color }) => (
      <Link
        key={to}
        to={to}
        className="group flex items-center gap-3 rounded-[14px] border border-muted bg-card p-4 transition-colors hover:border-border hover:bg-surface"
      >
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-[10px]"
          style={{ backgroundColor: `${color}1A`, color }}
        >
          <Icon className="size-[18px]" strokeWidth={2} />
        </span>
        <span className="text-[13px] font-semibold text-primary">{label}</span>
        <ChevronRight
          aria-hidden="true"
          className="ml-auto size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5"
        />
      </Link>
    ))}
  </div>
);
