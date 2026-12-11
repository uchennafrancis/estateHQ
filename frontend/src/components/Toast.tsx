import { CheckCircle2 } from 'lucide-react';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';

const VISIBLE_MS = 5000;
const ToastContext = createContext<(message: string) => void>(() => undefined);

export const useToast = () => use(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; id: number } | null>(null);
  const show = useCallback((message: string) => setToast({ message, id: Date.now() }), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={show}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 grid place-items-center px-4">
        {toast && (
          <p key={toast.id} className="flex items-center gap-2.5 rounded-full bg-ink px-5 py-3 text-sm font-medium text-white shadow-2xl">
            <CheckCircle2 size={17} className="shrink-0 text-on-ink-good" aria-hidden />
            {toast.message}
          </p>
        )}
      </div>
    </ToastContext>
  );
}
