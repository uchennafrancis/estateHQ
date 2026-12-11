import { AlertCircle, LoaderCircle, X, type LucideIcon } from 'lucide-react';
import {
  Fragment,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes
} from 'react';
import { initials } from '../lib/format';

type Variant = 'dark' | 'brand' | 'plain' | 'quiet' | 'danger';

const VARIANTS: Record<Variant, string> = {
  dark: 'bg-ink text-white hover:bg-ink-hover',
  brand: 'bg-brand text-white hover:bg-brand-deep',
  plain: 'bg-white text-ink ring-1 ring-line ring-inset hover:bg-well',
  quiet: 'text-body hover:bg-well hover:text-ink',
  danger: 'bg-bad text-white hover:bg-bad-deep'
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  icon?: LucideIcon;
  small?: boolean;
}

export function Button({ variant = 'plain', icon: Icon, small, className = '', children, ...rest }: ButtonProps) {
  const size = small ? 'min-h-9 pointer-coarse:min-h-11 px-3.5 text-[13px]' : 'min-h-11 px-5 text-sm';
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-colors active:scale-[0.98] disabled:opacity-50 ${size} ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {Icon && <Icon size={small ? 15 : 17} aria-hidden />}
      {children}
    </button>
  );
}

interface CardProps {
  title?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Card({ title, aside, className = '', children }: CardProps) {
  const id = useId();
  return (
    <section
      aria-labelledby={title ? id : undefined}
      className={`min-w-0 rounded-card bg-white p-5 shadow-card sm:p-6 ${className}`}
    >
      {title && (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id={id} className="text-[15px] font-bold">
            {title}
          </h2>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

export type Tone = 'neutral' | 'brand' | 'officer' | 'owner' | 'good' | 'warn' | 'bad';

const TONES: Record<Tone, string> = {
  neutral: 'bg-well text-body',
  brand: 'bg-brand-wash text-brand-deep',
  officer: 'bg-officer-wash text-officer-deep',
  owner: 'bg-owner-wash text-owner-deep',
  good: 'bg-good-wash text-good',
  warn: 'bg-warn-wash text-warn',
  bad: 'bg-bad-wash text-bad'
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone]}`}>
      {children}
    </span>
  );
}

/** Reads as "a, b, c" but only wraps between items, so a phone number is never split in two. */
export function Facts({ items, className = '' }: { items: (string | null)[]; className?: string }) {
  const shown = items.filter((item) => item !== null && item !== '');
  return (
    <p className={className}>
      {shown.map((item, index) => (
        <Fragment key={index}>
          <span className="inline-block max-w-full break-words">
            {item}
            {index < shown.length - 1 && ','}
          </span>{' '}
        </Fragment>
      ))}
    </p>
  );
}

export function Avatar({ name, className = 'bg-brand-wash text-brand-deep' }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-bold ${className}`}>
      {initials(name)}
    </span>
  );
}

const CONTROL =
  'w-full min-h-11 rounded-xl bg-well px-3.5 py-2.5 text-[15px] text-ink ring-1 ring-line ring-inset transition-shadow placeholder:text-muted hover:ring-line-strong disabled:opacity-60';

interface FieldProps {
  label: string;
  hint?: string;
}

export function Input({ label, hint, className = '', ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-body">
        {label}
      </label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={CONTROL} {...rest} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Select({ label, hint, className = '', children, ...rest }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-body">
        {label}
      </label>
      <select id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={CONTROL} {...rest}>
        {children}
      </select>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Check({ label, ...rest }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-body">
      <input type="checkbox" className="size-5 shrink-0 accent-brand" {...rest} />
      {label}
    </label>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-bad-wash px-3.5 py-3 text-sm text-bad">
      <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden />
      <p className="flex-1">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-bold underline underline-offset-2">
          Try again
        </button>
      )}
    </div>
  );
}

export type Fields = Record<string, string>;

interface FormProps {
  submit: string;
  action: (fields: Fields) => Promise<unknown>;
  variant?: Variant;
  className?: string;
  children?: ReactNode;
}

/** One place for pending, error and double-submit handling. `action` throws to show a message. */
export function Form({ submit, action, variant = 'dark', className = 'space-y-4', children }: FormProps) {
  const [error, setError] = useState('');
  const [isPending, setIsPending] = useState(false);

  async function send(form: HTMLFormElement) {
    setError('');
    setIsPending(true);
    const fields = Object.fromEntries(
      [...new FormData(form)].map(([key, value]) => [key, String(value)])
    );
    try {
      await action(fields);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Something went wrong. Please try again.');
    } finally {
      setIsPending(false);
    }
  }

  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        if (!isPending) void send(event.currentTarget);
      }}
    >
      {children}
      {error && <ErrorNote message={error} />}
      <Button type="submit" variant={variant} disabled={isPending} className="w-full">
        {isPending && <LoaderCircle size={17} className="animate-spin" aria-hidden />}
        {submit}
      </Button>
    </form>
  );
}

interface ModalProps {
  title: string;
  intro?: string;
  onClose: () => void;
  children: ReactNode;
}

/** Native dialog: focus trapping, Escape and background inertness come from the browser. */
export function Modal({ title, intro, onClose, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // A layout effect closes the dialog while it is still in the page, so focus returns to its trigger.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-xl overflow-y-auto overscroll-contain rounded-card bg-white p-5 text-ink shadow-2xl sm:p-7"
    >
      <header className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 id={id} className="text-xl font-bold tracking-tight">
            {title}
          </h2>
          {intro && <p className="mt-1 text-sm text-body">{intro}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mt-1 -mr-1 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-well hover:text-ink"
        >
          <X size={20} aria-hidden />
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-well px-5 py-9 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-sm text-body">{children}</div>}
    </div>
  );
}

interface QueryLike<T> {
  data: T | undefined;
  error: Error | null;
  refetch: () => unknown;
}

/** Loading, failed and ready states for any server query. */
export function Ready<T>({ query, children }: { query: QueryLike<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) return <ErrorNote message={query.error.message} onRetry={() => void query.refetch()} />;
  return (
    <div role="status" className="grid min-h-40 place-items-center text-muted">
      <LoaderCircle className="animate-spin" aria-hidden />
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function PageHead({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-1 py-2">
      <title>{`${title} | estateHQ`}</title>
      <div>
        <h1 className="text-[clamp(1.5rem,1.2rem+1.2vw,2.1rem)] leading-tight font-extrabold tracking-tight">{title}</h1>
        {note && <p className="mt-1 max-w-prose text-sm text-body">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [isCopied, setIsCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      setFailed(true);
    }
  }
  return (
    <Button small onClick={() => void copy()} aria-live="polite">
      {failed ? 'Select and copy it' : isCopied ? 'Copied' : label}
    </Button>
  );
}
