export function isStaleServerActionError(err: unknown): boolean {
  if (!err) return false;
  const message =
    typeof err === 'string'
      ? err
      : err instanceof Error
        ? `${err.name}: ${err.message}`
        : typeof err === 'object' && 'message' in err
          ? String((err as { message?: unknown }).message ?? '')
          : '';

  if (!message) return false;
  return (
    message.includes('UnrecognizedActionError') ||
    (message.includes('Server Action') && message.includes('was not found on the server'))
  );
}
