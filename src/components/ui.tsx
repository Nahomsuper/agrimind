import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';

// ---------------------------------------------------------------- Button
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'accent';

export function Button({
  variant = 'primary', size = 'md', loading = false, className = '', children, disabled, type = 'button', ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  return (
    <button disabled={disabled || loading} className={`btn btn-${variant} btn-${size} ${className}`} {...props} type={type}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- Field
export function Field({ label, error, hint, htmlFor, required, children, className = '' }: { label: string; error?: string; hint?: string; htmlFor?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={`field ${className}`}>
      <label htmlFor={htmlFor} className="field-label">
        {label} {required ? <span className="req" aria-hidden>*</span> : null}
      </label>
      {children}
      {error ? <p className="field-error" role="alert">{error}</p> : hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

export function Input({ className = '', id, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input id={id} className={`input ${className}`} {...props} />;
}

export function Textarea({ className = '', id, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea id={id} className={`input ${className}`} {...props} />;
}

export function Select({ className = '', id, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select id={id} className={`input ${className}`} {...props}>{children}</select>;
}

// ---------------------------------------------------------------- Card
export function Card({ className = '', children, ...props }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`card ${className}`} {...props}>{children}</div>;
}

export function Badge({ tone = 'neutral', children, className = '' }: { tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'earth' | 'forest'; children: ReactNode; className?: string }) {
  return <span className={`badge badge-${tone} ${className}`}>{children}</span>;
}

// ---------------------------------------------------------------- States
export function Skeleton({ className = '', lines = 3 }: { className?: string; lines?: number }) {
  return (
    <div className={`skeleton-wrap ${className}`} aria-hidden>
      {Array.from({ length: lines }).map((_, i) => <div key={i} className="skeleton" style={{ width: `${100 - i * 12}%` }} />)}
    </div>
  );
}

export function SkeletonCards({ count = 4 }: { count?: number }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: count }).map((_, i) => <div key={i} className="card p-5"><Skeleton lines={2} /></div>)}</div>;
}

export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return <div className="card p-4"><Skeleton lines={rows} /></div>;
}

export function EmptyState({ title, body, action, icon, className = '' }: { title: string; body?: string; action?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={`empty-state ${className}`}>
      {icon ? <div className="empty-state-icon">{icon}</div> : null}
      <h3 className="empty-state-title">{title}</h3>
      {body ? <p className="empty-state-body">{body}</p> : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry, retryLabel = 'Try again' }: { message: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div className="empty-state" role="alert">
      <p className="empty-state-title">Something went wrong</p>
      <p className="empty-state-body">{message}</p>
      {onRetry ? <div className="mt-5 flex justify-center"><Button variant="secondary" onClick={onRetry}>{retryLabel}</Button></div> : null}
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions, className = '' }: { eyebrow?: string; title: string; subtitle?: string; actions?: ReactNode; className?: string }) {
  return (
    <header className={`page-header ${className}`}>
      <div className="max-w-3xl">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 className="page-title">{title}</h1>
        {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </header>
  );
}

export function Spinner({ className = '' }: { className?: string }) { return <Loader2 className={`h-5 w-5 animate-spin ${className}`} aria-hidden />; }

// ---------------------------------------------------------------- Modal
export function Modal({ open, onClose, title, children, footer, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-overlay" onClick={onClose} role="presentation">
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} ref={ref}>
        <div className="modal-header">
          <h2 className="modal-title">{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><span aria-hidden>×</span></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-footer">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger = true, loading = false }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; message: string; confirmLabel?: string; danger?: boolean; loading?: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={loading}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
      </>}>
      <p className="text-sm leading-relaxed text-[var(--color-ink-muted)]">{message}</p>
    </Modal>
  );
}
