import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  ToastContext,
  type ToastItem,
  type ToastOptions,
  type ToastTone,
} from '@/context/ToastContext';
import { cn } from '@/lib/cn';

const TONE: Record<ToastTone, { icon: LucideIcon; className: string }> = {
  success: {
    icon: CheckCircle2,
    className: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]',
  },
  error: {
    icon: AlertCircle,
    className: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
  },
  info: {
    icon: Info,
    className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]',
  },
};

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const showToast = useCallback(
    (options: ToastOptions) => {
      const id = ++nextId.current;
      const toast: ToastItem = { tone: 'info', ...options, id };
      // Keep the stack short so repeated actions do not bury the page.
      setToasts((prev) => [...prev.slice(-2), toast]);

      const duration =
        options.durationMs ?? (toast.tone === 'error' ? 6000 : 4000);
      if (duration > 0) {
        const timer = setTimeout(() => dismissToast(id), duration);
        timers.current.set(id, timer);
      }
    },
    [dismissToast],
  );

  useEffect(() => {
    const activeTimers = timers.current;
    return () => {
      activeTimers.forEach((timer) => clearTimeout(timer));
      activeTimers.clear();
    };
  }, []);

  const value = useMemo(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4 sm:right-6 sm:bottom-6 sm:left-auto sm:items-end sm:px-0"
      >
        {toasts.map((toast) => {
          const tone = TONE[toast.tone ?? 'info'];
          const Icon = tone.icon;
          return (
            <div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-2xl border p-3.5 shadow-lg',
                tone.className,
              )}
            >
              <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{toast.title}</p>
                {toast.message ? (
                  <p className="mt-0.5 text-xs leading-5 opacity-90">
                    {toast.message}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
                className="grid size-6 shrink-0 place-items-center rounded-full opacity-70 transition hover:opacity-100"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
