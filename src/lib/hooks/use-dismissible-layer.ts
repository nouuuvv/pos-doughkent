'use client';

import * as React from 'react';

export interface DismissibleCheckInput {
  path: EventTarget[];
  trigger: EventTarget | null;
  panel: EventTarget | null;
}

/**
 * Pure check used by useDismissibleLayer (and unit tests):
 * Returns true if the pointer event occurred outside both the trigger and the panel.
 */
export function isOutsideDismissibleLayer({
  path,
  trigger,
  panel,
}: DismissibleCheckInput): boolean {
  if (trigger && path.includes(trigger)) return false;
  if (panel && path.includes(panel)) return false;
  return true;
}

export interface UseDismissibleLayerOptions {
  open: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
  panelRef: React.RefObject<HTMLElement | null>;
}

/**
 * Reusable dismissible layer hook for popovers, menus, and drawers:
 * - Closes on Escape
 * - Closes on outside pointerdown only when composedPath() contains neither trigger nor panel
 * - Never closes on focus changes inside the panel
 * - Returns focus to the trigger when closed
 */
export function useDismissibleLayer({
  open,
  onClose,
  triggerRef,
  panelRef,
}: UseDismissibleLayerOptions): void {
  const wasOpenRef = React.useRef(false);

  React.useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        triggerRef.current?.focus();
      }
      return;
    }
    wasOpenRef.current = true;

    const onPointerDown = (e: PointerEvent) => {
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (
        isOutsideDismissibleLayer({
          path,
          trigger: triggerRef.current,
          panel: panelRef.current,
        })
      ) {
        onClose();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, triggerRef, panelRef]);
}
