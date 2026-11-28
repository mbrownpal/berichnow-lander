import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyLeadSource, type LeadSource } from './lead-source';
import { resetKitCache, tagLeadInKit } from './kit';

type Call = { url: string; method: string; body: Record<string, unknown> | null };

const FIELD_KEYS = [
  'rh_source',
  'src',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'referrer',
  'landing_path',
];

function source(partial: Partial<LeadSource> = {}): LeadSource {
  return { ...emptyLeadSource(), ...partial };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function install(handler: (call: Call, index: number) => Response): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    const call = { url: String(input), method: init?.method ?? 'GET', body };
    calls.push(call);
    const headers = new Headers(init?.headers);
    expect(headers.get('X-Kit-Api-Key')).toBe('kit-test-key');
    return handler(call, calls.length - 1);
  });
  return calls;
}

function pathOf(url: string): string {
  return new URL(url).pathname;
}

beforeEach(() => {
  resetKitCache();
  process.env.KIT_API_KEY = 'kit-test-key';
  delete process.env.KIT_API_SECRET;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetKitCache();
  delete process.env.KIT_API_KEY;
  delete process.env.KIT_API_SECRET;
});

describe('tagLeadInKit', () => {
  it('creates the subscriber without a tags array, then tags by the looked-up id', async () => {
    const calls = install((call) => {
      const path = pathOf(call.url);
      if (path === '/v4/custom_fields') {
        return json({ custom_fields: FIELD_KEYS.map((key, id) => ({ id: id + 1, key, label: key })) });
      }
      if (path === '/v4/tags' && call.method === 'GET') {
        return json({ tags: [{ id: 22420114, name: 'Free Chapter' }] });
      }
      if (path === '/v4/subscribers') return json({ subscriber: { id: 99 } });
      if (path === '/v4/tags/22420114/subscribers/99') return json({ subscriber: { id: 99 } });
      return json({ error: `unexpected ${call.method} ${path}` }, 500);
    });

    const result = await tagLeadInKit({
      email: 'reader@example.com',
      tagName: 'Free Chapter',
      legacyTagId: 111,
      offerSource: 'homepage-chapter-one',
      label: 'Homepage',
      source: source({ src: 'ig-chapter', utm_source: 'instagram', utm_medium: null }),
    });

    expect(result).toEqual({ ok: true, subscriberId: 99, tagged: true, tagId: 22420114 });
    const created = calls.find((call) => pathOf(call.url) === '/v4/subscribers');
    expect(created?.body).not.toHaveProperty('tags');
    expect(created?.body).toMatchObject({
      email_address: 'reader@example.com',
      fields: {
        rh_source: 'homepage-chapter-one',
        src: 'ig-chapter',
        utm_source: 'instagram',
      },
    });
    expect(created?.body?.fields).not.toHaveProperty('utm_medium');
    expect(calls.some((call) => pathOf(call.url) === '/v4/tags/22420114/subscribers/99')).toBe(true);

    calls.length = 0;
    await tagLeadInKit({
      email: 'reader@example.com',
      tagName: 'Free Chapter',
      offerSource: 'homepage-chapter-one',
      label: 'Homepage',
      source: source({ src: 'ig-chapter' }),
    });
    expect(calls.some((call) => pathOf(call.url) === '/v4/tags' && call.method === 'GET')).toBe(false);
    expect(calls.some((call) => pathOf(call.url) === '/v4/custom_fields')).toBe(false);
  });

  it('creates a missing tag by name and reuses the cached id', async () => {
    let created = false;
    install((call) => {
      const path = pathOf(call.url);
      if (path === '/v4/custom_fields') return json({ custom_fields: [] });
      if (path === '/v4/tags' && call.method === 'GET') return json({ tags: [] });
      if (path === '/v4/tags' && call.method === 'POST') {
        created = true;
        return json({ tag: { id: 55, name: 'Money Stories' } });
      }
      if (path === '/v4/custom_fields' && call.method === 'POST') {
        return json({ custom_field: { id: 1, key: call.body?.label, label: call.body?.label } });
      }
      if (path === '/v4/subscribers') return json({ subscriber: { id: 7 } });
      if (path === '/v4/tags/55/subscribers/7') return json({});
      return json({ error: path }, 500);
    });

    const result = await tagLeadInKit({
      email: 'reader@example.com',
      tagName: 'Money Stories',
      offerSource: 'money-stories',
      label: 'MoneyStories',
      source: source({ src: 'manychat-plan' }),
    });

    expect(created).toBe(true);
    expect(result.tagged).toBe(true);
    expect(result.tagId).toBe(55);
  });

  it('uses a configured tag id when that tag exists under a different name', async () => {
    const calls = install((call) => {
      const path = pathOf(call.url);
      if (path === '/v4/custom_fields') return json({ custom_fields: FIELD_KEYS.map((key) => ({ key, label: key })) });
      if (path === '/v4/tags' && call.method === 'GET') {
        return json({ tags: [{ id: 77, name: 'MS workbook' }] });
      }
      if (path === '/v4/subscribers') return json({ subscriber: { id: 7 } });
      if (path === '/v4/tags/77/subscribers/7') return json({});
      return json({ error: path }, 500);
    });

    const result = await tagLeadInKit({
      email: 'reader@example.com',
      tagName: 'Money Stories',
      legacyTagId: 77,
      offerSource: 'money-stories',
      label: 'MoneyStories',
      source: source(),
    });

    expect(result.tagId).toBe(77);
    expect(calls.some((call) => call.method === 'POST' && pathOf(call.url) === '/v4/tags')).toBe(false);
  });

  it('follows tag pagination before creating a tag', async () => {
    install((call) => {
      const path = pathOf(call.url);
      if (path === '/v4/custom_fields') return json({ custom_fields: [] });
      if (path === '/v4/tags' && call.method === 'GET') {
        const after = new URL(call.url).searchParams.get('after');
        if (!after) {
          return json({
            tags: [{ id: 1, name: 'Other' }],
            pagination: { has_next_page: true, end_cursor: 'page-2' },
          });
        }
        return json({ tags: [{ id: 88, name: 'Escape Velocity' }] });
      }
      if (path === '/v4/custom_fields' && call.method === 'POST') {
        return json({ custom_field: { key: call.body?.label, label: call.body?.label } });
      }
      if (path === '/v4/subscribers') return json({ subscriber: { id: 4 } });
      if (path === '/v4/tags/88/subscribers/4') return json({});
      return json({ error: path }, 500);
    });

    const result = await tagLeadInKit({
      email: 'reader@example.com',
      tagName: 'Escape Velocity',
      offerSource: 'escape-velocity',
      label: 'EscapeVelocity',
      source: source(),
    });
    expect(result).toMatchObject({ tagged: true, tagId: 88 });
  });

  it('logs a tag failure and still returns the subscriber id', async () => {
    install((call) => {
      const path = pathOf(call.url);
      if (path === '/v4/custom_fields') return json({ custom_fields: [] });
      if (path === '/v4/tags' && call.method === 'GET') return json({ tags: [{ id: 5, name: 'Book Resources' }] });
      if (path === '/v4/subscribers') return json({ subscriber: { id: 15 } });
      if (path === '/v4/tags/5/subscribers/15') return json({ error: 'nope' }, 500);
      if (path === '/v4/custom_fields' && call.method === 'POST') {
        return json({ custom_field: { key: call.body?.label, label: call.body?.label } });
      }
      return json({ error: path }, 500);
    });

    const result = await tagLeadInKit({
      email: 'reader@example.com',
      tagName: 'Book Resources',
      offerSource: 'book-resources',
      label: 'Resources',
      source: source(),
    });
    expect(result).toEqual({ ok: true, subscriberId: 15, tagged: false, tagId: 5 });
  });

  it('retries subscriber create without custom fields when Kit rejects them', async () => {
    const subscriberBodies: Array<Record<string, unknown> | null> = [];
    install((call) => {
      const path = pathOf(call.url);
      if (path === '/v4/custom_fields' && call.method === 'GET') {
        return json({ custom_fields: FIELD_KEYS.map((key) => ({ key, label: key })) });
      }
      if (path === '/v4/subscribers') {
        subscriberBodies.push(call.body);
        return subscriberBodies.length === 1 ? json({ error: 'unknown field' }, 422) : json({ subscriber: { id: 3 } });
      }
      if (path === '/v4/tags' && call.method === 'GET') return json({ tags: [{ id: 9, name: 'Free Chapter' }] });
      if (path === '/v4/tags/9/subscribers/3') return json({});
      return json({ error: path }, 500);
    });

    const result = await tagLeadInKit({
      email: 'reader@example.com',
      tagName: 'Free Chapter',
      offerSource: 'homepage-chapter-one',
      label: 'Homepage',
      source: source({ src: 'ig-chapter' }),
    });
    expect(result.tagged).toBe(true);
    expect(subscriberBodies[0]).toHaveProperty('fields');
    expect(subscriberBodies[1]).not.toHaveProperty('fields');
    expect(subscriberBodies[0]).not.toHaveProperty('tags');
  });

  it('does not call Kit when the API key is missing', async () => {
    delete process.env.KIT_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = await tagLeadInKit({
      email: 'reader@example.com',
      tagName: 'Free Chapter',
      offerSource: 'homepage-chapter-one',
      label: 'Homepage',
      source: source({ src: 'ig-chapter' }),
    });
    expect(result.tagged).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts KIT_API_SECRET when KIT_API_KEY is unset', async () => {
    delete process.env.KIT_API_KEY;
    process.env.KIT_API_SECRET = 'kit-test-key';
    install((call) => {
      const path = pathOf(call.url);
      if (path === '/v4/custom_fields') return json({ custom_fields: [] });
      if (path === '/v4/tags' && call.method === 'GET') return json({ tags: [{ id: 2, name: 'Free Chapter' }] });
      if (path === '/v4/custom_fields' && call.method === 'POST') {
        return json({ custom_field: { key: call.body?.label, label: call.body?.label } });
      }
      if (path === '/v4/subscribers') return json({ subscriber: { id: 2 } });
      if (path === '/v4/tags/2/subscribers/2') return json({});
      return json({ error: path }, 500);
    });
    const result = await tagLeadInKit({
      email: 'reader@example.com',
      tagName: 'Free Chapter',
      offerSource: 'homepage-chapter-one',
      label: 'Homepage',
      source: source(),
    });
    expect(result.tagged).toBe(true);
  });
});
