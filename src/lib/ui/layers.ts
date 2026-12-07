/**
 * Centralized z-index layer tokens:
 * header (30) < popover (40) < drawer/dialog (50) < toast (60)
 */
export const Z_LAYERS = {
  header: 'z-30',
  popover: 'z-40',
  dialog: 'z-50',
  toast: 'z-[60]',
} as const;
