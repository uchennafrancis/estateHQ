import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../../types/ptms';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0 no-print"
    >
      {toasts.map((toast) => {
        const tone = toast.tone ?? 'success';
        const Icon =
          tone === 'warning' ? AlertTriangle : tone === 'info' ? Info : CheckCircle2;
        const iconColor =
          tone === 'warning'
            ? 'text-amber-400'
            : tone === 'info'
            ? 'text-sky-400'
            : 'text-emerald-400';

        return (
          <div
            key={toast.id}
            className="pointer-events-auto animate-fade-up bg-[#141517] text-white px-4 py-3 rounded-2xl shadow-xl border border-white/10 flex items-start gap-3"
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
            <div className="text-xs flex-1 min-w-0">
              <p className="font-bold tracking-tight">{toast.title}</p>
              <p className="text-slate-300 mt-0.5 leading-relaxed">{toast.detail}</p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="text-slate-400 hover:text-white p-0.5 rounded-lg cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
