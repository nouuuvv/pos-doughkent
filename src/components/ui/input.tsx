import * as React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  icon?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className = '', icon, error, ...props }, ref) => {
    return (
      <div className="relative w-full">
        {icon && (
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px] pointer-events-none">
            {icon}
          </span>
        )}
        <input
          ref={ref}
          className={`w-full ${
            icon ? 'pl-9 pr-3.5' : 'px-3.5'
          } py-2 bg-surface-container-lowest border ${
            error ? 'border-error ring-1 ring-error' : 'border-outline-variant'
          } rounded-lg text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all shadow-sm ${className}`}
          {...props}
        />
        {error && <p className="mt-1 text-xs text-error font-medium">{error}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';
