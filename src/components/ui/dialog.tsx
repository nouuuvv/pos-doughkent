'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Z_LAYERS } from '@/lib/ui/layers';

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
 * Portal-based accessible Dialog / Sheet primitive (no native <dialog>.showModal()).
 * - Below md: bottom sheet (center) or full-height drawer (right)
 * - md+: centered modal or 440px right sheet
 * - Uses lighter backdrop (bg-black/30), rounded-xl, shadow-lg + ring-1 ring-black/5, p-6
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
  const [mounted, setMounted] = React.useState(open);

  if (open && !mounted) {
    setMounted(true);
  }

  React.useEffect(() => {
    if (open || !mounted) return;
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [open, mounted]);

  const isClosing = !open && mounted;

  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!mounted || typeof document === 'undefined') return null;

  const backdropAnim = isClosing ? 'animate-dialog-backdrop-out' : 'animate-dialog-backdrop-in';
  const panelAnim =
    side === 'right'
      ? isClosing
        ? 'animate-sheet-right-out'
        : 'animate-sheet-right-in'
      : isClosing
        ? 'animate-dialog-panel-out'
        : 'animate-dialog-panel-in';

  const panelClasses =
    side === 'right'
      ? 'ml-auto h-dvh w-full max-w-none rounded-none md:w-[440px] md:max-w-[440px] md:rounded-l-xl md:border-l md:border-line'
      : `mt-auto max-h-[92dvh] w-full rounded-t-xl md:my-auto md:max-h-[calc(100dvh-4rem)] md:rounded-xl ${sizeClasses[size]}`;

  return createPortal(
    <div
      className={`fixed inset-0 ${Z_LAYERS.dialog} flex ${
        side === 'right' ? 'justify-end' : 'items-end justify-center md:items-center md:p-4'
      }`}
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 bg-black/30 ${backdropAnim}`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative z-10 flex flex-col bg-surface text-ink shadow-lg ring-1 ring-black/5 ${panelAnim} ${panelClasses} ${className}`}
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-6 py-4">
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex size-10 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 cursor-pointer"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className={`${side === 'right' ? 'flex-1 ' : ''}min-h-0 overflow-y-auto p-6`}>
          {children}
        </div>

        {footer && (
          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line px-6 py-4 sm:flex-row sm:justify-end">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
