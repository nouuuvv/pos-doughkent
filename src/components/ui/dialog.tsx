'use client';

import * as React from 'react';
import { X } from 'lucide-react';

export type DialogSize = 'sm' | 'md' | 'lg';
export type DialogSide = 'center' | 'right';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: DialogSize;
  side?: DialogSide;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

const sizeClasses: Record<DialogSize, string> = {
  sm: 'md:max-w-[400px]',
  md: 'md:max-w-[480px]',
  lg: 'md:max-w-[640px]',
};

/**
 * Native <dialog> with content-driven height.
 * Below md it docks to the bottom up to 92dvh; on md+ it is centered up to calc(100dvh - 4rem).
 */
export function Dialog({
  open,
  onClose,
  title,
  size = 'md',
  side = 'center',
  children,
  footer,
  className = '',
}: DialogProps) {
  const ref = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const layoutClass =
    side === 'right'
      ? 'm-0 h-dvh max-h-none w-full max-w-none rounded-none md:ml-auto md:w-[440px] md:max-w-[440px] md:border-l md:border-line'
      : `m-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-lg md:m-auto md:max-h-[calc(100dvh-4rem)] md:w-full md:rounded-lg ${sizeClasses[size]}`;

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`bg-surface p-0 text-ink shadow-xl backdrop:bg-ink/40 open:flex open:flex-col ${layoutClass} ${className}`}
    >
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-4 py-3">
        <h2 className="text-base font-semibold">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="flex size-10 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle cursor-pointer"
        >
          <X className="size-5" />
        </button>
      </div>
      <div className={`${side === 'right' ? 'flex-1 ' : ''}min-h-0 overflow-y-auto p-4`}>
        {children}
      </div>
      {footer && (
        <div className="flex shrink-0 justify-end gap-2 border-t border-line px-4 py-3">
          {footer}
        </div>
      )}
    </dialog>
  );
}
