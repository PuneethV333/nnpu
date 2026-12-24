import { createContext } from 'react';

export type ToastTone = 'success' | 'error' | 'info';

export type ToastOptions = {
  tone?: ToastTone;
  title: string;
  message?: string;
  durationMs?: number;
};

export type ToastItem = ToastOptions & { id: number };

export type ToastContextValue = {
  showToast: (options: ToastOptions) => void;
  dismissToast: (id: number) => void;
};

export const ToastContext = createContext<ToastContextValue | null>(null);
