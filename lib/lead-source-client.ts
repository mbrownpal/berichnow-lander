'use client';

import {
  LEAD_SOURCE_COOKIE,
  LEAD_SOURCE_STORAGE_KEY,
  emptyLeadSource,
  persistLeadSource,
  type LeadSource,
  type LeadSourceStore,
} from './lead-source';

function browserStore(): LeadSourceStore {
  return {
    readCookie() {
      if (typeof document === 'undefined') return null;
      return readDocumentCookie();
    },
    writeCookie(assignment: string) {
      document.cookie = assignment;
    },
    readLocal() {
      try {
        return window.localStorage.getItem(LEAD_SOURCE_STORAGE_KEY);
      } catch {
        return null;
      }
    },
    writeLocal(value: string) {
      window.localStorage.setItem(LEAD_SOURCE_STORAGE_KEY, value);
    },
  };
}

function readDocumentCookie(): string | null {
  for (const part of document.cookie.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() !== LEAD_SOURCE_COOKIE) continue;
    return part.slice(idx + 1).trim();
  }
  return null;
}

/** Read the first-touch snapshot, capturing this page when nothing is stored yet. */
export function readStoredLeadSource(): LeadSource {
  if (typeof window === 'undefined') return emptyLeadSource();
  return persistLeadSource(
    browserStore(),
    {
      search: window.location.search,
      pathname: window.location.pathname,
      referrer: document.referrer,
    },
    window.location.protocol === 'https:',
  );
}

export function postLead(url: string, payload: Record<string, unknown>): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, source: readStoredLeadSource() }),
  });
}
