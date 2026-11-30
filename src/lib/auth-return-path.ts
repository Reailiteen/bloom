export function validateInternalReturnPath(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.length > 512) return null;
  if (/[\x00-\x1f\x7f\\@]/.test(trimmed)) return null;
  if (trimmed === '/sign-in' || trimmed.startsWith('/sign-in?')) return null;
  if (/(?:^|\/)\.\.(?:\/|$)/.test(trimmed)) return null;
  return trimmed;
}

const returnQueryKeys = new Set(['attempt', 'tap_id', 'session_id', 'subscription_id', 'provider']);

export function buildSignInHref(pathname: string | null | undefined, query: Record<string, string | undefined> = {}): string {
  const valid = validateInternalReturnPath(pathname);
  if (!valid || valid === '/') return '/sign-in';
  const safeQuery = Object.entries(query).filter(([key, value]) => returnQueryKeys.has(key)
    && typeof value === 'string' && value.length > 0 && value.length <= 256
    && /^[A-Za-z0-9._~-]+$/.test(value)
    && (key !== 'provider' || value === 'dodo' || value === 'tap'));
  const returnPath = safeQuery.length
    ? `${valid}?${safeQuery.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value!)}`).join('&')}`
    : valid;
  return `/sign-in?next=${encodeURIComponent(returnPath)}`;
}
