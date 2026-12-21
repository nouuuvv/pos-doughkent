import * as React from 'react';
import { Loader2 } from 'lucide-react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** A lucide icon element. */
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  isLoading?: boolean;
}

const variantStyles: Record<Variant, string> = {
  primary:
    'bg-accent text-on-accent border-accent hover:bg-accent-hover hover:border-accent-hover disabled:bg-subtle disabled:text-ink-faint disabled:border-line disabled:opacity-100',
  secondary:
    'bg-surface text-ink border-line hover:bg-subtle disabled:bg-subtle disabled:text-ink-faint disabled:opacity-100',
  ghost:
    'bg-transparent text-ink-muted border-transparent hover:bg-subtle hover:text-ink disabled:text-ink-faint disabled:opacity-100',
  danger:
    'bg-danger text-white border-danger hover:bg-danger/90 disabled:bg-subtle disabled:text-ink-faint disabled:border-line disabled:opacity-100',
};

const sizeStyles: Record<Size, string> = {
  sm: 'h-8 px-3 gap-1.5 text-xs',
  md: 'h-10 px-4 gap-2 text-sm',
  lg: 'h-12 px-5 gap-2 text-base',
};

const iconOnlySizes: Record<Size, string> = { sm: 'w-8', md: 'w-10', lg: 'w-12' };

function renderIcon(icon: React.ReactNode) {
  return icon;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      className = '',
      variant = 'primary',
      size = 'md',
      icon,
      iconPosition = 'left',
      isLoading = false,
      disabled,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const iconOnly = !children && Boolean(icon);
    const iconNode = isLoading ? (
      <Loader2 aria-hidden="true" className="size-4 animate-spin" />
    ) : (
      icon && renderIcon(icon)
    );

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        className={`inline-flex items-center justify-center rounded-lg border font-medium whitespace-nowrap select-none transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 disabled:opacity-50 disabled:pointer-events-none ${variantStyles[variant]} ${sizeStyles[size]} ${iconOnly ? `${iconOnlySizes[size]} px-0` : ''} ${className}`}
        {...props}
      >
        {iconPosition === 'left' && iconNode}
        {children}
        {iconPosition === 'right' && iconNode}
      </button>
    );
  }
);

Button.displayName = 'Button';
