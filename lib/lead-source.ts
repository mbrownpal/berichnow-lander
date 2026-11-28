export const LEAD_SOURCE_COOKIE = 'brn_lead_source';
export const LEAD_SOURCE_STORAGE_KEY = 'brn_lead_source';
export const LEAD_SOURCE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
export const LEAD_SOURCE_MAX_LENGTH = 500;

export const LEAD_SOURCE_KEYS = [
  'src',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'referrer',
  'landing_path',
] as const;

export type LeadSourceKey = (typeof LEAD_SOURCE_KEYS)[number];
export type LeadSource = Record<LeadSourceKey, string | null>;

export type LeadSourcePage = {
  search: string;
  pathname: string;
  referrer: string;
};

export type LeadSourceStore = {
  readCookie: () => string | null;
  writeCookie: (assignment: string) => void;
  readLocal: () => string | null;
  writeLocal: (value: string) => void;
};

export function emptyLeadSource(): LeadSource {
  return {
    src: null,
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
    utm_content: null,
    referrer: null,
    landing_path: null,
  };
}

function stripControls(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
}

export function cleanLeadValue(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = stripControls(value).slice(0, LEAD_SOURCE_MAX_LENGTH);
  return cleaned.length > 0 ? cleaned : null;
}

function cleanLandingPath(value: unknown): string | null {
  const cleaned = cleanLeadValue(value);
  if (!cleaned || !cleaned.startsWith('/') || cleaned.startsWith('//')) return null;
  const pathOnly = cleaned.split('?')[0]?.split('#')[0] ?? cleaned;
  return cleanLeadValue(pathOnly);
}

export function sanitizeLeadSource(input: unknown): LeadSource | null {
  if (!input || typeof input !== 'object') return null;
  const record = input as Record<string, unknown>;
  const source = emptyLeadSource();
  for (const key of LEAD_SOURCE_KEYS) {
    source[key] = key === 'landing_path' ? cleanLandingPath(record[key]) : cleanLeadValue(record[key]);
  }
  return source;
}

export function attributionFromUrl(search: string, pathname: string, referrer: string): LeadSource {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return {
    src: cleanLeadValue(params.get('src')),
    utm_source: cleanLeadValue(params.get('utm_source')),
    utm_medium: cleanLeadValue(params.get('utm_medium')),
    utm_campaign: cleanLeadValue(params.get('utm_campaign')),
    utm_content: cleanLeadValue(params.get('utm_content')),
    referrer: cleanLeadValue(referrer),
    landing_path: cleanLandingPath(pathname),
  };
}

/** First non-empty value wins. `primary` is the earlier touch. */
export function mergeFirstTouch(primary: LeadSource | null, fallback: LeadSource | null): LeadSource {
  const merged = emptyLeadSource();
  for (const key of LEAD_SOURCE_KEYS) {
    merged[key] = primary?.[key] ?? fallback?.[key] ?? null;
  }
  return merged;
}

export function leadSourceCookieAssignment(encodedValue: string, secure: boolean): string {
  const secureAttr = secure ? '; Secure' : '';
  return `${LEAD_SOURCE_COOKIE}=${encodedValue}; Path=/; Max-Age=${LEAD_SOURCE_MAX_AGE_SECONDS}; SameSite=Lax${secureAttr}`;
}

export function parseLeadSource(raw: string | null | undefined): LeadSource | null {
  if (!raw) return null;
  const direct = tryParseLeadSource(raw);
  if (direct) return direct;
  try {
    return tryParseLeadSource(decodeURIComponent(raw));
  } catch {
    return null;
  }
}

function tryParseLeadSource(raw: string): LeadSource | null {
  try {
    return sanitizeLeadSource(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function readCookieValue(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() !== name) continue;
    return part.slice(idx + 1).trim();
  }
  return null;
}

export function leadSourceFromRequest(bodySource: unknown, cookieHeader: string | null): LeadSource {
  const fromBody = sanitizeLeadSource(bodySource);
  const fromCookie = parseLeadSource(readCookieValue(cookieHeader, LEAD_SOURCE_COOKIE));
  if (!fromBody && !fromCookie) return emptyLeadSource();
  return mergeFirstTouch(fromBody, fromCookie);
}

function writeSnapshot(store: LeadSourceStore, source: LeadSource, secure: boolean) {
  const json = JSON.stringify(source);
  try {
    store.writeLocal(json);
  } catch {
    // localStorage can throw in private mode; the cookie still carries the snapshot.
  }
  store.writeCookie(leadSourceCookieAssignment(encodeURIComponent(json), secure));
}

/**
 * Keep the first snapshot already stored in the cookie or localStorage.
 * When neither exists, record this page (query params, referrer, path).
 */
export function persistLeadSource(store: LeadSourceStore, page: LeadSourcePage, secure = false): LeadSource {
  const fromCookie = parseLeadSource(store.readCookie());
  const fromLocal = parseLeadSource(store.readLocal());
  if (fromCookie || fromLocal) {
    const existing = mergeFirstTouch(fromCookie, fromLocal);
    writeSnapshot(store, existing, secure);
    return existing;
  }
  const captured = attributionFromUrl(page.search, page.pathname, page.referrer);
  writeSnapshot(store, captured, secure);
  return captured;
}

/** Kit custom-field values are shorter than the values we keep in Supabase. */
export function kitFieldsFromSource(offerSource: string, source: LeadSource): Record<string, string> {
  const fields: Record<string, string> = {};
  const offer = cleanLeadValue(offerSource);
  if (offer) fields.rh_source = offer.slice(0, 255);
  for (const key of LEAD_SOURCE_KEYS) {
    const value = source[key];
    if (value) fields[key] = value.slice(0, 255);
  }
  return fields;
}

export function attributionColumns(source: LeadSource): LeadSource {
  const columns = emptyLeadSource();
  for (const key of LEAD_SOURCE_KEYS) {
    columns[key] = source[key];
  }
  return columns;
}
