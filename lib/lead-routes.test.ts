import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { LEAD_SOURCE_COOKIE, emptyLeadSource } from './lead-source';
import { resetKitCache } from './kit';
import { resetSupabaseClient } from './leads-store';

const events = vi.hoisted(() => ({ order: [] as string[] }));

vi.mock('resend', () => ({
  Resend: class {
    events = {
      send: async () => {
        events.order.push('resend');
        return { data: { id: 'evt' } };
      },
    };
    emails = {
      send: async () => {
        events.order.push('resend-email');
        return { data: { id: 'email' } };
      },
    };
  },
}));

function request(url: string, body: unknown, cookie?: string): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

function sourceCookie(partial: Record<string, string>): string {
  return `${LEAD_SOURCE_COOKIE}=${encodeURIComponent(JSON.stringify({ ...emptyLeadSource(), ...partial }))}`;
}

beforeEach(() => {
  events.order.length = 0;
  resetKitCache();
  resetSupabaseClient();
  process.env.KIT_API_KEY = 'kit-test-key';
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetKitCache();
});

function kitFetch(tagName: string, tagId: number) {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const path = new URL(url).pathname;
    const method = init?.method ?? 'GET';
    if (path === '/v4/custom_fields' && method === 'GET') {
      return Response.json({ custom_fields: [] });
    }
    if (path === '/v4/custom_fields' && method === 'POST') {
      const body = JSON.parse(String(init?.body));
      return Response.json({ custom_field: { key: body.label, label: body.label } });
    }
    if (path === '/v4/tags' && method === 'GET') {
      return Response.json({ tags: [{ id: tagId, name: tagName }] });
    }
    if (path === '/v4/subscribers' && method === 'POST') {
      events.order.push('kit-subscriber');
      const body = JSON.parse(String(init?.body));
      if ('tags' in body) return Response.json({ error: 'tags are ignored' }, { status: 400 });
      return Response.json({ subscriber: { id: 42 } });
    }
    if (path === `/v4/tags/${tagId}/subscribers/42` && method === 'POST') {
      events.order.push('kit-tag');
      return Response.json({ subscriber: { id: 42 } });
    }
    return Response.json({ error: `${method} ${path}` }, { status: 500 });
  });
}

describe('lead routes', () => {
  it('delivers the free chapter with Resend before Kit tagging', async () => {
    kitFetch('Free Chapter', 22420114);
    const { POST } = await import('@/app/api/subscribe/route');
    const res = await POST(
      request('http://localhost/api/subscribe', {
        email: 'reader@example.com',
        source: { ...emptyLeadSource(), src: 'ig-chapter', utm_source: 'instagram', landing_path: '/' },
      }),
    );
    expect(res.status).toBe(200);
    expect(events.order.indexOf('resend')).toBeGreaterThanOrEqual(0);
    expect(events.order.indexOf('resend')).toBeLessThan(events.order.indexOf('kit-subscriber'));
    expect(events.order).toContain('kit-tag');
  });

  it('still sends the resources email when Kit cannot be reached', async () => {
    vi.stubGlobal('fetch', async () => {
      events.order.push('kit-failed');
      throw new Error('kit unavailable');
    });
    const { POST } = await import('@/app/api/resources/subscribe/route');
    const res = await POST(
      request('http://localhost/api/resources/subscribe', {
        email: 'reader@example.com',
        source: { src: 'ig-chapter' },
      }),
    );
    expect(res.status).toBe(200);
    expect(events.order[0]).toBe('resend-email');
    expect(await res.json()).toEqual({ success: true });
  });

  it('tags the annual planning stack by name and keeps posted source ahead of the cookie', async () => {
    const seen: Array<Record<string, unknown> | null> = [];
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? 'GET';
      if (path === '/v4/custom_fields' && method === 'GET') return Response.json({ custom_fields: [] });
      if (path === '/v4/custom_fields' && method === 'POST') {
        const body = JSON.parse(String(init?.body));
        return Response.json({ custom_field: { key: body.label, label: body.label } });
      }
      if (path === '/v4/tags' && method === 'GET') {
        return Response.json({ tags: [{ id: 26461992, name: 'AnnualPlanningStack' }] });
      }
      if (path === '/v4/subscribers') {
        seen.push(init?.body ? JSON.parse(String(init.body)) : null);
        return Response.json({ subscriber: { id: 8 } });
      }
      if (path === '/v4/tags/26461992/subscribers/8') return Response.json({});
      return Response.json({ error: path }, { status: 500 });
    });

    const { POST } = await import('@/app/api/plan/subscribe/route');
    const res = await POST(
      request(
        'http://localhost/api/plan/subscribe',
        { email: 'reader@example.com', source: { src: 'manychat-plan' } },
        sourceCookie({ utm_medium: 'email', landing_path: '/plan' }),
      ),
    );
    expect(res.status).toBe(200);
    expect(seen[0]).toMatchObject({
      fields: {
        rh_source: 'annual-planning',
        src: 'manychat-plan',
        utm_medium: 'email',
        landing_path: '/plan',
      },
    });
    expect(events.order).not.toContain('resend');
  });

  it('tags escape velocity and money stories, and rejects an unknown magnet', async () => {
    kitFetch('Escape Velocity', 15);
    const { POST } = await import('@/app/api/magnet/subscribe/route');
    const ok = await POST(
      request('http://localhost/api/magnet/subscribe', {
        email: 'reader@example.com',
        magnet: 'escape-velocity',
        source: { src: 'ig-chapter', landing_path: '/escape-velocity' },
      }),
    );
    expect(ok.status).toBe(200);
    expect(events.order).toContain('kit-tag');

    resetKitCache();
    events.order.length = 0;
    kitFetch('Money Stories', 16);
    const stories = await POST(
      request('http://localhost/api/magnet/subscribe', {
        email: 'reader@example.com',
        magnet: 'money-stories',
        source: { src: 'manychat-plan' },
      }),
    );
    expect(stories.status).toBe(200);

    const unknown = await POST(
      request('http://localhost/api/magnet/subscribe', { email: 'reader@example.com', magnet: 'exit' }),
    );
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toEqual({ error: 'Unknown magnet' });
  });
});
