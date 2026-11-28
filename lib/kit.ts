import { type LeadSource, kitFieldsFromSource } from './lead-source';

const KIT_API = 'https://api.kit.com/v4';

const FIELD_SPECS = [
  { key: 'rh_source', label: 'rh_source' },
  { key: 'src', label: 'src' },
  { key: 'utm_source', label: 'utm_source' },
  { key: 'utm_medium', label: 'utm_medium' },
  { key: 'utm_campaign', label: 'utm_campaign' },
  { key: 'utm_content', label: 'utm_content' },
  { key: 'referrer', label: 'referrer' },
  { key: 'landing_path', label: 'landing_path' },
] as const;

export type KitTagResult = {
  ok: boolean;
  subscriberId: number | null;
  tagged: boolean;
  tagId: number | null;
};

type KitTag = { id: number; name: string };
type KitField = { key: string; label: string };

type SchemaCache = {
  tags: KitTag[] | null;
  fields: KitField[] | null;
};

const schema: SchemaCache = { tags: null, fields: null };
const tagIdByName = new Map<string, number>();
const resolvingTag = new Map<string, Promise<number | null>>();

export function resetKitCache() {
  schema.tags = null;
  schema.fields = null;
  tagIdByName.clear();
  resolvingTag.clear();
}

export function kitApiKey(): string | null {
  const key = process.env.KIT_API_KEY || process.env.KIT_API_SECRET;
  return key && key.trim().length > 0 ? key.trim() : null;
}

function headers(apiKey: string): HeadersInit {
  return {
    'X-Kit-Api-Key': apiKey,
    'Content-Type': 'application/json',
  };
}

function asId(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) return Number(value);
  return null;
}

async function responseText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return '';
  }
}

function snippet(text: string): string {
  return text.slice(0, 500);
}

async function kitPages(apiKey: string, path: string, collection: string): Promise<unknown[]> {
  const items: unknown[] = [];
  let after: string | undefined;
  for (let page = 0; page < 20; page += 1) {
    const url = new URL(`${KIT_API}${path}`);
    url.searchParams.set('per_page', '500');
    if (after) url.searchParams.set('after', after);
    const res = await fetch(url, { headers: headers(apiKey) });
    if (!res.ok) {
      throw new Error(`${path} ${res.status} ${snippet(await responseText(res))}`);
    }
    const data = (await res.json()) as {
      pagination?: { has_next_page?: boolean; end_cursor?: string };
    } & Record<string, unknown>;
    const batch = data[collection];
    if (Array.isArray(batch)) items.push(...batch);
    const cursor = data.pagination?.has_next_page ? data.pagination.end_cursor : undefined;
    if (!cursor) break;
    after = cursor;
  }
  return items;
}

function parseTag(value: unknown): KitTag | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as { id?: unknown; name?: unknown };
  const id = asId(record.id);
  if (id == null || typeof record.name !== 'string' || record.name.trim().length === 0) return null;
  return { id, name: record.name.trim() };
}

function parseField(value: unknown): KitField | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as { key?: unknown; name?: unknown; label?: unknown };
  const key = typeof record.key === 'string' ? record.key : typeof record.name === 'string' ? record.name : null;
  if (!key) return null;
  const label = typeof record.label === 'string' ? record.label : key;
  return { key, label };
}

async function loadTags(apiKey: string): Promise<KitTag[]> {
  if (schema.tags) return schema.tags;
  const tags = (await kitPages(apiKey, '/tags', 'tags'))
    .map(parseTag)
    .filter((tag): tag is KitTag => tag !== null);
  schema.tags = tags;
  for (const tag of tags) tagIdByName.set(tag.name.toLowerCase(), tag.id);
  return tags;
}

async function loadFields(apiKey: string): Promise<KitField[]> {
  if (schema.fields) return schema.fields;
  const fields = (await kitPages(apiKey, '/custom_fields', 'custom_fields'))
    .map(parseField)
    .filter((field): field is KitField => field !== null);
  schema.fields = fields;
  return fields;
}

async function createTag(apiKey: string, name: string): Promise<number> {
  const res = await fetch(`${KIT_API}/tags`, {
    method: 'POST',
    headers: headers(apiKey),
    body: JSON.stringify({ name }),
  });
  const text = await responseText(res);
  if (!res.ok) throw new Error(`create tag ${res.status} ${snippet(text)}`);
  const data = JSON.parse(text) as { tag?: { id?: unknown }; id?: unknown };
  const id = asId(data.tag?.id ?? data.id);
  if (id == null) throw new Error('create tag returned no id');
  tagIdByName.set(name.toLowerCase(), id);
  if (schema.tags) schema.tags.push({ id, name });
  return id;
}

async function createField(apiKey: string, label: string): Promise<KitField | null> {
  const res = await fetch(`${KIT_API}/custom_fields`, {
    method: 'POST',
    headers: headers(apiKey),
    body: JSON.stringify({ label }),
  });
  const text = await responseText(res);
  if (!res.ok) {
    console.error(`[Kit] custom field create failed for ${label}:`, res.status, snippet(text));
    return null;
  }
  try {
    const data = JSON.parse(text) as { custom_field?: unknown };
    return parseField(data.custom_field);
  } catch {
    return null;
  }
}

/** Map our field keys onto Kit keys, creating any missing custom field once per instance. */
export async function ensureKitFieldKeys(apiKey: string, label: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  let fields: KitField[] = [];
  try {
    fields = await loadFields(apiKey);
  } catch (error) {
    console.error(`[${label}] Kit custom field list failed:`, error);
    return map;
  }

  for (const spec of FIELD_SPECS) {
    const existing = fields.find(
      (field) => field.key === spec.key || field.label.toLowerCase() === spec.label.toLowerCase(),
    );
    if (existing) {
      map.set(spec.key, existing.key);
      continue;
    }
    const created = await createField(apiKey, spec.label);
    if (!created) continue;
    fields.push(created);
    schema.fields = fields;
    map.set(spec.key, created.key);
  }
  return map;
}

async function resolveTagId(
  apiKey: string,
  tagName: string,
  legacyTagId: number | undefined,
  label: string,
): Promise<number | null> {
  const cacheKey = tagName.trim().toLowerCase();
  const cached = tagIdByName.get(cacheKey);
  if (cached) return cached;

  const pending = resolvingTag.get(cacheKey);
  if (pending) return pending;

  const work = resolveTagIdUncached(apiKey, tagName, legacyTagId, label).then((id) => {
    if (id == null) resolvingTag.delete(cacheKey);
    else tagIdByName.set(cacheKey, id);
    return id;
  });
  resolvingTag.set(cacheKey, work);
  return work;
}

async function resolveTagIdUncached(
  apiKey: string,
  tagName: string,
  legacyTagId: number | undefined,
  label: string,
): Promise<number | null> {
  let tags: KitTag[] | null = null;
  try {
    tags = await loadTags(apiKey);
  } catch (error) {
    console.error(`[${label}] Kit tag list failed:`, error);
  }

  if (tags) {
    const byName = tags.find((tag) => tag.name.toLowerCase() === tagName.toLowerCase());
    if (byName) {
      if (legacyTagId && byName.id !== legacyTagId) {
        console.warn(
          `[${label}] Kit tag "${tagName}" is id ${byName.id}; configured id ${legacyTagId} was not used`,
        );
      }
      return byName.id;
    }
    if (legacyTagId) {
      const byId = tags.find((tag) => tag.id === legacyTagId);
      if (byId) {
        console.warn(
          `[${label}] Kit tag "${tagName}" was not found; using existing tag ${byId.id} ("${byId.name}")`,
        );
        return byId.id;
      }
    }
  } else if (legacyTagId) {
    return legacyTagId;
  }

  try {
    const created = await createTag(apiKey, tagName);
    console.log(`[${label}] Created Kit tag "${tagName}" (${created})`);
    return created;
  } catch (error) {
    console.error(`[${label}] Kit tag create failed for "${tagName}":`, error);
    return legacyTagId ?? null;
  }
}

type SubscriberAttempt = { id: number | null; status: number };

async function createSubscriber(
  apiKey: string,
  email: string,
  fields: Record<string, string>,
): Promise<SubscriberAttempt> {
  const payload: { email_address: string; fields?: Record<string, string> } = { email_address: email };
  if (Object.keys(fields).length > 0) payload.fields = fields;
  const res = await fetch(`${KIT_API}/subscribers`, {
    method: 'POST',
    headers: headers(apiKey),
    body: JSON.stringify(payload),
  });
  const text = await responseText(res);
  if (!res.ok) {
    console.error(`[Kit] subscriber create failed:`, res.status, snippet(text));
    return { id: null, status: res.status };
  }
  try {
    const data = JSON.parse(text) as { subscriber?: { id?: unknown } };
    return { id: asId(data.subscriber?.id), status: res.status };
  } catch {
    return { id: null, status: res.status };
  }
}

async function applyTag(
  apiKey: string,
  tagId: number,
  subscriberId: number,
): Promise<{ ok: boolean; status: number; body: string }> {
  const res = await fetch(`${KIT_API}/tags/${tagId}/subscribers/${subscriberId}`, {
    method: 'POST',
    headers: headers(apiKey),
    body: JSON.stringify({}),
  });
  const body = await responseText(res);
  return { ok: res.ok, status: res.status, body };
}

function translateFields(fields: Record<string, string>, keyMap: Map<string, string>): Record<string, string> {
  if (keyMap.size === 0) return fields;
  const translated: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    const kitKey = keyMap.get(key);
    if (kitKey) translated[kitKey] = value;
  }
  return translated;
}

/**
 * Create or update the subscriber, then tag by id.
 * Tag names passed on subscriber create are ignored by Kit, so they are never sent.
 * Failures are logged and returned; this function does not throw.
 */
export async function tagLeadInKit(input: {
  email: string;
  tagName: string;
  legacyTagId?: number;
  source: LeadSource;
  offerSource: string;
  label: string;
}): Promise<KitTagResult> {
  const failed: KitTagResult = { ok: false, subscriberId: null, tagged: false, tagId: null };
  const apiKey = kitApiKey();
  if (!apiKey) {
    console.error(`[${input.label}] KIT_API_KEY is not configured; subscriber was not tagged`);
    return failed;
  }

  try {
    const wanted = kitFieldsFromSource(input.offerSource, input.source);
    const keyMap = await ensureKitFieldKeys(apiKey, input.label);
    let fields = translateFields(wanted, keyMap);
    let created = await createSubscriber(apiKey, input.email, fields);
    if (!created.id && (created.status === 400 || created.status === 422) && Object.keys(fields).length > 0) {
      console.error(
        `[${input.label}] Kit subscriber create rejected custom fields (${created.status}); retrying without them`,
      );
      fields = {};
      created = await createSubscriber(apiKey, input.email, fields);
    }
    if (!created.id) {
      console.error(`[${input.label}] Kit subscriber create failed:`, created.status);
      return failed;
    }

    let tagId = await resolveTagId(apiKey, input.tagName, input.legacyTagId, input.label);
    if (tagId == null) {
      console.error(`[${input.label}] Kit tag "${input.tagName}" could not be resolved`);
      return { ok: true, subscriberId: created.id, tagged: false, tagId: null };
    }

    let tagged = await applyTag(apiKey, tagId, created.id);
    if (!tagged.ok && tagged.status === 404) {
      console.error(`[${input.label}] Kit tag ${tagId} was not found; creating "${input.tagName}"`);
      tagIdByName.delete(input.tagName.trim().toLowerCase());
      resolvingTag.delete(input.tagName.trim().toLowerCase());
      try {
        tagId = await createTag(apiKey, input.tagName);
        tagged = await applyTag(apiKey, tagId, created.id);
      } catch (error) {
        console.error(`[${input.label}] Kit tag recreate failed:`, error);
      }
    }
    if (!tagged.ok) {
      console.error(`[${input.label}] Kit tagging error:`, tagged.status, snippet(tagged.body));
      return { ok: true, subscriberId: created.id, tagged: false, tagId };
    }

    console.log(`[${input.label}] Kit subscriber ${created.id} tagged ${tagId} (${input.tagName})`);
    return { ok: true, subscriberId: created.id, tagged: true, tagId };
  } catch (error) {
    console.error(`[${input.label}] Kit error:`, error);
    return failed;
  }
}
