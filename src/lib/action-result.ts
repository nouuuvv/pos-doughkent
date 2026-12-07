import { notify } from '@/lib/notify';

export interface ActionResult<T = undefined> {
  success: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export function handleActionResult<T>(
  result: ActionResult<T>,
  options?: { success?: string; fallbackError?: string }
): boolean {
  if (result.success) {
    if (options?.success) notify.success(options.success);
    return true;
  }
  notify.error(result.error || options?.fallbackError || 'Terjadi kesalahan. Silakan coba lagi.');
  return false;
}
