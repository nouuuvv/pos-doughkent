import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { FieldMessage, describedBy, fieldClass, fieldStateClass } from './input';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className = '', children, label, helperText, error, id, ...props }, ref) => {
    const generatedId = React.useId();
    const selectId = id || generatedId;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={selectId} className="mb-1.5 block text-xs font-medium text-ink">
            {label}
          </label>
        )}
        <div className="relative w-full">
          <select
            ref={ref}
            id={selectId}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy(selectId, error, helperText)}
            className={`${fieldClass} ${fieldStateClass(error)} appearance-none pl-3 pr-9 ${className}`}
            {...props}
          >
            {children}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
          />
        </div>
        <FieldMessage id={selectId} error={error} helperText={helperText} />
      </div>
    );
  }
);

Select.displayName = 'Select';
