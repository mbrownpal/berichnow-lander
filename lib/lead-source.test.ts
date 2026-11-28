import { describe, expect, it } from 'vitest';
import {
  LEAD_SOURCE_COOKIE,
  attributionFromUrl,
  emptyLeadSource,
  leadSourceCookieAssignment,
  leadSourceFromRequest,
  mergeFirstTouch,
  parseLeadSource,
  persistLeadSource,
  type LeadSourceStore,
} from './lead-source';

function memoryStore() {
  let cookie: string | null = null;
  let local: string | null = null;
  const store: LeadSourceStore = {
    readCookie: () => cookie,
    writeCookie(assignment: string) {
      const pair = assignment.split(';')[0] ?? '';
      const value = pair.slice(pair.indexOf('=') + 1);
      cookie = value;
    },
    readLocal: () => local,
    writeLocal(value: string) {
      local = value;
    },
  };
  return {
    store,
    cookieAssignment: () => cookie,
    local: () => local,
  };
}

describe('attributionFromUrl', () => {
  it('reads src, utm params, referrer, and the landing path', () => {
    const source = attributionFromUrl(
      '?src=ig-chapter&utm_source=instagram&utm_medium=social&utm_campaign=launch&utm_content=bio&ignored=1',
      '/plan',
      'https://instagram.com/berichnow',
    );
    expect(source).toEqual({
      src: 'ig-chapter',
      utm_source: 'instagram',
      utm_medium: 'social',
      utm_campaign: 'launch',
      utm_content: 'bio',
      referrer: 'https://instagram.com/berichnow',
      landing_path: '/plan',
    });
  });

  it('drops control characters, query strings on the path, and overlong values', () => {
    const source = attributionFromUrl(
      `?src=${'a'.repeat(600)}\n&utm_source=news%0Aletter`,
      '/money-stories?src=later',
      ' https://example.com/from \n',
    );
    expect(source.src).toHaveLength(500);
    expect(source.utm_source).toBe('newsletter');
    expect(source.landing_path).toBe('/money-stories');
    expect(source.referrer).toBe('https://example.com/from');
  });

  it('rejects landing paths that are not a same-site path', () => {
    expect(attributionFromUrl('', 'https://evil.test', '').landing_path).toBeNull();
    expect(attributionFromUrl('', '//evil.test', '').landing_path).toBeNull();
  });
});

describe('persistLeadSource', () => {
  it('stores the first touch in the cookie and localStorage and ignores a later campaign', () => {
    const memory = memoryStore();
    const first = persistLeadSource(memory.store, {
      search: '?src=manychat-plan&utm_source=manychat',
      pathname: '/plan',
      referrer: 'https://manychat.com',
    });
    const second = persistLeadSource(memory.store, {
      search: '?src=ig-chapter&utm_source=instagram',
      pathname: '/',
      referrer: 'https://instagram.com',
    });

    expect(second).toEqual(first);
    expect(first.src).toBe('manychat-plan');
    expect(first.landing_path).toBe('/plan');
    expect(memory.cookieAssignment()).toContain(encodeURIComponent('"src":"manychat-plan"'));
    expect(leadSourceCookieAssignment('value', false)).toContain('SameSite=Lax');
    expect(leadSourceCookieAssignment('value', false)).not.toContain('Secure');
    expect(leadSourceCookieAssignment('value', true)).toContain('Secure');
    expect(parseLeadSource(memory.local())?.utm_source).toBe('manychat');
  });

  it('restores a snapshot that only exists in localStorage', () => {
    const memory = memoryStore();
    memory.store.writeLocal(
      JSON.stringify({
        ...emptyLeadSource(),
        src: 'ig-chapter',
        landing_path: '/',
      }),
    );
    const source = persistLeadSource(memory.store, {
      search: '?src=other',
      pathname: '/resources',
      referrer: '',
    });
    expect(source.src).toBe('ig-chapter');
    expect(source.landing_path).toBe('/');
    expect(parseLeadSource(memory.cookieAssignment())?.src).toBe('ig-chapter');
  });
});

describe('leadSourceFromRequest', () => {
  it('prefers the posted snapshot and fills gaps from the cookie', () => {
    const cookieValue = encodeURIComponent(
      JSON.stringify({
        ...emptyLeadSource(),
        src: 'from-cookie',
        utm_medium: 'email',
        landing_path: '/plan',
      }),
    );
    const source = leadSourceFromRequest(
      { src: 'ig-chapter', utm_source: 'instagram' },
      `${LEAD_SOURCE_COOKIE}=${cookieValue}; library_access=true`,
    );
    expect(source.src).toBe('ig-chapter');
    expect(source.utm_source).toBe('instagram');
    expect(source.utm_medium).toBe('email');
    expect(source.landing_path).toBe('/plan');
  });

  it('uses the cookie when the body has no source', () => {
    const cookieValue = encodeURIComponent(JSON.stringify({ ...emptyLeadSource(), src: 'ig-chapter' }));
    expect(leadSourceFromRequest(undefined, `${LEAD_SOURCE_COOKIE}=${cookieValue}`).src).toBe('ig-chapter');
  });
});

describe('mergeFirstTouch', () => {
  it('keeps the earlier non-empty value', () => {
    const merged = mergeFirstTouch(
      { ...emptyLeadSource(), src: 'first', utm_source: null },
      { ...emptyLeadSource(), src: 'second', utm_source: 'later' },
    );
    expect(merged.src).toBe('first');
    expect(merged.utm_source).toBe('later');
  });
});
