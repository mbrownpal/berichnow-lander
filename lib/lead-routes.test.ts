import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { LEAD_SOURCE_COOKIE, emptyLeadSource } from './lead-source';
import { resetKitCache } from './kit';
import { resetSupabaseClient } from './leads-store';

const events = vi.hoisted(() => {
  const state = {
    order: [] as string[],
    eventsSend: 'ok' as 'ok' | 'error' | 'throw',
    emailsSend: 'ok' as 'ok' | 'error' | 'throw',
    outcome(channel: 'events' | 'emails') {
      const mode = channel === 'events' ? state.eventsSend : state.emailsSend;
      state.order.push(channel === 'events' ? 'resend' : 'resend-email');
      if (mode === 'throw') throw new Error('resend unavailable');
      if (mode === 'error') {
        return {
          data: null,
          error: { message: 'Resend rejected the request', name: 'validation_error', statusCode: 422 },
        };
      }
      return channel === 'events'
        ? { data: { object: 'event', event: 'free_chapter_signup' }, error: null }
        : { data: { id: 'email' }, error: null };
    },
  };
  return state;
});

vi.mock('resend', () => ({
  Resend: class {
    events = { send: async () => events.outcome('events') };
    emails = { send: async () => events.outcome('emails') };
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
  events.eventsSend = 'ok';
  events.emailsSend = 'ok';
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

function kitFetch(tagId: number) {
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
    kitFetch(22420114);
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
    kitFetch(26468792);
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
    kitFetch(26468791);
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

const resendRoutes = [
  {
    name: 'free chapter',
    url: 'http://localhost/api/subscribe',
    tagId: 22420114,
    channel: 'eventsSend' as const,
    post: async (req: NextRequest) => {
      const { POST } = await import('@/app/api/subscribe/route');
      return POST(req);
    },
  },
  {
    name: 'book resources',
    url: 'http://localhost/api/resources/subscribe',
    tagId: 22420144,
    channel: 'emailsSend' as const,
    post: async (req: NextRequest) => {
      const { POST } = await import('@/app/api/resources/subscribe/route');
      return POST(req);
    },
  },
];

function kitTagRejected(tagId: number) {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    const method = init?.method ?? 'GET';
    if (path === '/v4/custom_fields' && method === 'GET') return Response.json({ custom_fields: [] });
    if (path === '/v4/custom_fields' && method === 'POST') {
      const body = JSON.parse(String(init?.body));
      return Response.json({ custom_field: { key: body.label, label: body.label } });
    }
    if (path === '/v4/subscribers' && method === 'POST') {
      events.order.push('kit-subscriber');
      return Response.json({ subscriber: { id: 42 } });
    }
    if (path === `/v4/tags/${tagId}/subscribers/42` && method === 'POST') {
      events.order.push('kit-tag-failed');
      return Response.json({ error: 'tag missing' }, { status: 404 });
    }
    return Response.json({ error: `${method} ${path}` }, { status: 500 });
  });
}

describe('Resend delivery decides chapter and resources', () => {
  for (const route of resendRoutes) {
    it(`${route.name}: a Resend error fails the request`, async () => {
      events[route.channel] = 'error';
      kitFetch(route.tagId);
      const res = await route.post(request(route.url, { email: 'reader@example.com' }));
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(await res.json()).toEqual({ error: 'Failed to subscribe. Please try again.' });
      expect(events.order).toContain('kit-tag');
    });

    it(`${route.name}: a thrown Resend error fails even when Kit tags the subscriber`, async () => {
      events[route.channel] = 'throw';
      kitFetch(route.tagId);
      const res = await route.post(request(route.url, { email: 'reader@example.com' }));
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(events.order).toContain('kit-tag');
    });

    it(`${route.name}: Resend success still succeeds when the Kit tag fails`, async () => {
      kitTagRejected(route.tagId);
      const res = await route.post(request(route.url, { email: 'reader@example.com' }));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ success: true });
      expect(events.order).toContain('kit-tag-failed');
    });
  }
});
