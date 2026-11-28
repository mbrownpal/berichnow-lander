import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  attributionColumns,
  emptyLeadSource,
  mergeFirstTouch,
  type LeadSource,
  LEAD_SOURCE_KEYS,
} from './lead-source';

export type LeadWriteError = { message?: string; code?: string; details?: string } | null;

export type LeadsDb = {
  find(
    table: string,
    match: Record<string, string>,
    columns?: string,
  ): Promise<{ row: Record<string, unknown> | null; error: LeadWriteError }>;
  insert(table: string, row: Record<string, unknown>): Promise<{ error: LeadWriteError }>;
  update(
    table: string,
    match: Record<string, string>,
    row: Record<string, unknown>,
  ): Promise<{ error: LeadWriteError }>;
};

const ATTRIBUTION_SELECT = LEAD_SOURCE_KEYS.join(',');

let cached: SupabaseClient | null | undefined;
let loggedMissing = false;

export function resetSupabaseClient() {
  cached = undefined;
  loggedMissing = false;
}

export function getSupabase(): SupabaseClient | null {
  if (cached !== undefined) return cached;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    if (!loggedMissing) {
      console.error('[leads] SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required to record lead source');
      loggedMissing = true;
    }
    cached = null;
    return null;
  }
  cached = createClient(url, key);
  return cached;
}

export function supabaseLeadsDb(client: SupabaseClient): LeadsDb {
  return {
    async find(table, match, columns = ATTRIBUTION_SELECT) {
      let query = client.from(table).select(columns);
      for (const [column, value] of Object.entries(match)) {
        query = query.eq(column, value);
      }
      const { data, error } = await query.limit(1);
      const rows = Array.isArray(data) ? (data as unknown as Record<string, unknown>[]) : [];
      return { row: rows[0] ?? null, error };
    },
    async insert(table, row) {
      const { error } = await client.from(table).insert(row);
      return { error };
    },
    async update(table, match, row) {
      let query = client.from(table).update(row);
      for (const [column, value] of Object.entries(match)) {
        query = query.eq(column, value);
      }
      const { error } = await query;
      return { error };
    },
  };
}

function isSchemaMiss(error: LeadWriteError): boolean {
  if (!error) return false;
  const blob = `${error.code ?? ''} ${error.message ?? ''} ${error.details ?? ''}`;
  return /42703|42P01|PGRST204|PGRST205|does not exist|schema cache/i.test(blob);
}

function sourceFromRow(row: Record<string, unknown> | null): LeadSource | null {
  if (!row) return null;
  const source = emptyLeadSource();
  for (const key of LEAD_SOURCE_KEYS) {
    source[key] = typeof row[key] === 'string' && row[key] ? (row[key] as string) : null;
  }
  return source;
}

async function writeAttribution(
  db: LeadsDb,
  table: string,
  match: Record<string, string>,
  source: LeadSource,
  insertExtra: Record<string, unknown>,
): Promise<boolean> {
  const found = await db.find(table, match);
  if (found.error) {
    if (isSchemaMiss(found.error)) {
      console.error(
        `[leads] ${table} is missing attribution columns. Apply supabase/migrations/20261128120000_lead_attribution.sql`,
        found.error,
      );
    } else {
      console.error(`[leads] read ${table} failed:`, found.error);
    }
    return false;
  }

  const merged = mergeFirstTouch(sourceFromRow(found.row), source);
  if (!found.row) {
    const inserted = await db.insert(table, { ...match, ...insertExtra, ...attributionColumns(merged) });
    if (inserted.error) {
      console.error(`[leads] insert ${table} failed:`, inserted.error);
      return false;
    }
    return true;
  }

  const updated = await db.update(table, match, attributionColumns(merged));
  if (updated.error) {
    console.error(`[leads] update ${table} failed:`, updated.error);
    return false;
  }
  return true;
}

async function writeLegacyFreeChapter(db: LeadsDb, email: string, offerSource: string): Promise<boolean> {
  const found = await db.find('free_chapter_subscribers', { email }, 'email');
  if (found.error) {
    console.error('[leads] legacy free-chapter lookup failed:', found.error);
    return false;
  }
  if (found.row) return false;

  const inserted = await db.insert('free_chapter_subscribers', {
    email,
    source: offerSource,
    subscribed_at: new Date().toISOString(),
  });
  if (inserted.error) {
    console.error('[leads] legacy free-chapter insert failed:', inserted.error);
    return false;
  }
  return true;
}

function defaultDb(): LeadsDb | null {
  const client = getSupabase();
  return client ? supabaseLeadsDb(client) : null;
}

export async function saveLead(
  input: {
    email: string;
    form: string;
    offerSource: string;
    source: LeadSource;
    mirrorFreeChapter?: boolean;
  },
  db?: LeadsDb | null,
): Promise<boolean> {
  const database = db === undefined ? defaultDb() : db;
  if (!database) return false;
  try {
    const subscribedAt = new Date().toISOString();
    const signupSaved = await writeAttribution(
      database,
      'lead_signups',
      { email: input.email, form: input.form },
      input.source,
      { subscribed_at: subscribedAt },
    );

    let chapterSaved = false;
    if (input.mirrorFreeChapter) {
      chapterSaved = await writeAttribution(
        database,
        'free_chapter_subscribers',
        { email: input.email },
        input.source,
        { source: input.offerSource, subscribed_at: subscribedAt },
      );
      if (!chapterSaved) {
        chapterSaved = await writeLegacyFreeChapter(database, input.email, input.offerSource);
      }
    }

    return signupSaved || chapterSaved;
  } catch (error) {
    console.error('[leads] unexpected save error:', error);
    return false;
  }
}
