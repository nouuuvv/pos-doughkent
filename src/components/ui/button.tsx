import * as React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'icon';
  size?: 'sm' | 'md' | 'lg';
  icon?: string;
  iconPosition?: 'left' | 'right';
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
      disabled,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-medium transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none disabled:active:scale-100 cursor-pointer';

    const variantStyles = {
      primary:
        'bg-primary-container text-on-primary hover:bg-surface-tint shadow-sm rounded-lg',
      secondary:
        'bg-surface-container-low text-on-surface hover:bg-surface-container-high border border-outline-variant rounded-lg',
      outline:
        'bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-high rounded-lg shadow-sm',
      ghost:
        'bg-transparent text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface rounded-lg',
      icon: 'p-2 rounded-full text-on-surface-variant hover:bg-surface-container-highest active:opacity-80',
    };

    const sizeStyles = {
      sm: 'text-xs px-3 py-1.5 gap-1.5',
      md: 'text-sm px-4 py-2 gap-2',
      lg: 'text-base px-5 py-2.5 gap-2.5',
    };

    const sizeClass = variant === 'icon' ? '' : sizeStyles[size];

    return (
      <button
        ref={ref}
        disabled={disabled}
        className={`${baseStyles} ${variantStyles[variant]} ${sizeClass} ${className}`}
        {...props}
      >
        {icon && iconPosition === 'left' && (
          <span className="material-symbols-outlined text-[18px]">{icon}</span>
        )}
        {children}
        {icon && iconPosition === 'right' && (
          <span className="material-symbols-outlined text-[18px]">{icon}</span>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
