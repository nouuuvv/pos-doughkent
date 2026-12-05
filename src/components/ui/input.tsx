import * as React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** A lucide icon element. */
  icon?: React.ReactNode;
  label?: string;
  helperText?: string;
  error?: string;
}

// text-base below md stops iOS Safari from zooming into focused fields.
export const fieldClass =
  'w-full h-10 rounded-lg border bg-surface text-base md:text-sm text-ink placeholder:text-ink-faint outline-none transition-colors focus:ring-2 disabled:bg-subtle disabled:text-ink-muted disabled:cursor-not-allowed';

export function fieldStateClass(error?: string) {
  return error
    ? 'border-danger focus:border-danger focus:ring-danger/20'
    : 'border-line focus:border-accent focus:ring-accent/15';
}

export function FieldMessage({ id, error, helperText }: { id: string; error?: string; helperText?: string }) {
  if (error) return <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-danger">{error}</p>;
  if (helperText) return <p id={`${id}-helper`} className="mt-1.5 text-xs text-ink-muted">{helperText}</p>;
  return null;
}

export function describedBy(id: string, error?: string, helperText?: string) {
  if (error) return `${id}-error`;
  return helperText ? `${id}-helper` : undefined;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className = '', icon, label, helperText, error, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="mb-1.5 block text-xs font-medium text-ink">
            {label}
          </label>
        )}
        <div className="relative w-full">
          {icon && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 text-ink-muted [&>svg]:size-4"
            >
              {icon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy(inputId, error, helperText)}
            className={`${fieldClass} ${fieldStateClass(error)} ${icon ? 'pl-9 pr-3' : 'px-3'} ${className}`}
            {...props}
          />
        </div>
        <FieldMessage id={inputId} error={error} helperText={helperText} />
      </div>
    );
  }
);

Input.displayName = 'Input';
