import { NextRequest, NextResponse } from 'next/server';
import { emailFromBody, isValidEmail } from './email';
import { legacyTagIdFor, type LeadFormConfig } from './forms';
import { leadSourceFromRequest, type LeadSource } from './lead-source';
import { runLeadSignup } from './signup';

async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

export async function handleLeadRequest(
  req: NextRequest,
  form: LeadFormConfig,
  deliver?: (email: string, source: LeadSource) => Promise<void>,
  parsedBody?: unknown,
): Promise<NextResponse> {
  try {
    const body = parsedBody === undefined ? await readJson(req) : parsedBody;
    const email = emailFromBody(body);
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'Valid email required' }, { status: 400 });
    }

    const source = leadSourceFromRequest(
      body && typeof body === 'object' ? (body as { source?: unknown }).source : undefined,
      req.headers.get('cookie'),
    );

    const result = await runLeadSignup({
      email,
      form: form.id,
      offerSource: form.offerSource,
      tagName: form.tagName,
      legacyTagId: legacyTagIdFor(form),
      source,
      label: form.label,
      mirrorFreeChapter: form.mirrorFreeChapter,
      requireTag: form.requireTag,
      deliver: deliver ? () => deliver(email, source) : undefined,
    });

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error(`[${form.label}] Subscribe error:`, error);
    return NextResponse.json({ error: 'Failed to subscribe' }, { status: 500 });
  }
}

export async function readJsonBody(req: NextRequest): Promise<unknown> {
  return readJson(req);
}
