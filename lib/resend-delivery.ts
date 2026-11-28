/**
 * Resend resolves `{ data, error }` when the API rejects a send.
 * Throw so callers treat that the same as a thrown exception.
 */
export function assertResendAccepted(result: { error: { message?: string } | null }): void {
  if (!result.error) return;
  const message = result.error.message?.trim() || 'Resend rejected the delivery';
  throw new Error(message);
}
