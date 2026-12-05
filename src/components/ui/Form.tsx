import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

const control =
  'block w-full rounded-lg border border-ice-300 bg-white px-3.5 text-sm text-ink shadow-xs placeholder:text-ink-faint transition-colors focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:bg-ice-50 disabled:text-ink-muted aria-[invalid=true]:border-rose-400 aria-[invalid=true]:focus:ring-rose-500/15';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn('form-input h-10', control, className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, rows = 4, ...props },
  ref,
) {
  return <textarea ref={ref} rows={rows} className={cn('form-textarea py-2.5 leading-6', control, className)} {...props} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...props }, ref) {
  return (
    <select ref={ref} className={cn('form-select h-10 pr-9', control, className)} {...props}>
      {children}
    </select>
  );
});

export const Checkbox = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode; description?: ReactNode }>(
  function Checkbox({ className, label, description, id, ...props }, ref) {
    const autoId = useId();
    const inputId = id ?? autoId;
    return (
      <div className={cn('flex items-start gap-3', className)}>
        <input
          ref={ref}
          id={inputId}
          type="checkbox"
          className="form-checkbox mt-0.5 h-4 w-4 rounded border-ice-300 text-brand-600 focus:ring-brand-500/30"
          {...props}
        />
        {(label || description) && (
          <label htmlFor={inputId} className="text-sm leading-5">
            {label && <span className="font-medium text-ink">{label}</span>}
            {description && <span className="block text-ink-muted">{description}</span>}
          </label>
        )}
      </div>
    );
  },
);

export function Label({ htmlFor, children, required, className }: { htmlFor?: string; children: ReactNode; required?: boolean; className?: string }) {
  return (
    <label htmlFor={htmlFor} className={cn('mb-1.5 block text-[13px] font-medium text-ink-soft', className)}>
      {children}
      {required && <span className="ml-0.5 text-rose-500" aria-hidden>*</span>}
    </label>
  );
}

export function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-center gap-1.5 text-[13px] text-rose-600">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {message}
    </p>
  );
}

interface FieldProps {
  label?: ReactNode;
  htmlFor?: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, error, hint, required, className, children }: FieldProps) {
  return (
    <div className={className}>
      {label && (
        <Label htmlFor={htmlFor} required={required}>
          {label}
        </Label>
      )}
      {children}
      {error ? <FieldError id={htmlFor ? `${htmlFor}-error` : undefined} message={error} /> : hint && <p className="mt-1.5 text-[13px] text-ink-muted">{hint}</p>}
    </div>
  );
}
