import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyLeadSource } from './lead-source';
import { saveLead, type LeadWriteError, type LeadsDb } from './leads-store';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

function memoryDb(options?: { attributionColumns?: boolean }) {
  const tables = new Map<string, Record<string, unknown>[]>();
  const db: LeadsDb = {
    async find(table, match, columns = 'src,utm_source,utm_medium,utm_campaign,utm_content,referrer,landing_path') {
      if (options?.attributionColumns === false && columns.includes('utm_source')) {
        return { row: null, error: { code: '42703', message: 'column utm_source does not exist' } };
      }
      const rows = tables.get(table) ?? [];
      const row = rows.find((existing) => Object.entries(match).every(([key, value]) => existing[key] === value)) ?? null;
      return { row, error: null as LeadWriteError };
    },
    async insert(table, row) {
      const rows = tables.get(table) ?? [];
      rows.push({ ...row });
      tables.set(table, rows);
      return { error: null };
    },
    async update(table, match, row) {
      const rows = tables.get(table) ?? [];
      for (const existing of rows) {
        if (Object.entries(match).every(([key, value]) => existing[key] === value)) {
          Object.assign(existing, row);
        }
      }
      return { error: null };
    },
  };
  return { db, tables };
}

describe('saveLead', () => {
  it('writes attribution on the signup row and mirrors the free-chapter row', async () => {
    const { db, tables } = memoryDb();
    const saved = await saveLead(
      {
        email: 'reader@example.com',
        form: 'free-chapter',
        offerSource: 'homepage-chapter-one',
        mirrorFreeChapter: true,
        source: {
          ...emptyLeadSource(),
          src: 'ig-chapter',
          utm_source: 'instagram',
          utm_medium: 'social',
          landing_path: '/',
          referrer: 'https://instagram.com',
        },
      },
      db,
    );

    expect(saved).toBe(true);
    const signup = tables.get('lead_signups')?.[0];
    expect(signup).toMatchObject({
      email: 'reader@example.com',
      form: 'free-chapter',
      src: 'ig-chapter',
      utm_source: 'instagram',
      utm_medium: 'social',
      landing_path: '/',
      referrer: 'https://instagram.com',
    });
    expect(tables.get('free_chapter_subscribers')?.[0]).toMatchObject({
      email: 'reader@example.com',
      source: 'homepage-chapter-one',
      src: 'ig-chapter',
      utm_campaign: null,
    });
  });

  it('keeps the first stored touch when the same person signs up again', async () => {
    const { db, tables } = memoryDb();
    const input = {
      email: 'reader@example.com',
      form: 'annual-planning-stack',
      offerSource: 'annual-planning',
      source: { ...emptyLeadSource(), src: 'manychat-plan', landing_path: '/plan' },
    };
    await saveLead(input, db);
    await saveLead(
      {
        ...input,
        source: { ...emptyLeadSource(), src: 'ig-chapter', utm_source: 'instagram', landing_path: '/' },
      },
      db,
    );

    expect(tables.get('lead_signups')).toHaveLength(1);
    expect(tables.get('lead_signups')?.[0]).toMatchObject({
      src: 'manychat-plan',
      utm_source: 'instagram',
      landing_path: '/plan',
    });
  });

  it('still records a free-chapter row when attribution columns are not migrated yet', async () => {
    const { db, tables } = memoryDb({ attributionColumns: false });
    const saved = await saveLead(
      {
        email: 'reader@example.com',
        form: 'free-chapter',
        offerSource: 'homepage-chapter-one',
        mirrorFreeChapter: true,
        source: { ...emptyLeadSource(), src: 'ig-chapter' },
      },
      db,
    );
    expect(saved).toBe(true);
    expect(tables.get('lead_signups')).toBeUndefined();
    expect(tables.get('free_chapter_subscribers')?.[0]).toEqual({
      email: 'reader@example.com',
      source: 'homepage-chapter-one',
      subscribed_at: expect.any(String),
    });
  });
});
