import * as React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'lowered' | 'flat';
}

export function Card({
  children,
  className = '',
  variant = 'default',
  ...props
}: CardProps) {
  const variantStyles = {
    default:
      'bg-surface-container-lowest border border-outline-variant shadow-2xs rounded-xl',
    elevated:
      'bg-surface-container-lowest border border-outline-variant shadow-md rounded-xl',
    lowered:
      'bg-surface-container-low border border-outline-variant rounded-xl',
    flat:
      'bg-surface border border-outline-variant rounded-xl',
  };


  return (
    <div className={`${variantStyles[variant]} ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({
  children,
  className = '',
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`p-4 md:p-5 flex items-center justify-between border-b border-outline-variant/30 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  children,
  className = '',
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={`font-semibold text-base md:text-lg text-on-surface ${className}`} {...props}>
      {children}
    </h3>
  );
}

export function CardContent({
  children,
  className = '',
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`p-4 md:p-5 ${className}`} {...props}>
      {children}
    </div>
  );
}
