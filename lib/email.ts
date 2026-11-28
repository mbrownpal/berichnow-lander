export function isValidEmail(email: string): boolean {
  return email.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function emailFromBody(body: unknown): string {
  if (!body || typeof body !== 'object') return '';
  const email = (body as { email?: unknown }).email;
  return typeof email === 'string' ? email.trim() : '';
}
