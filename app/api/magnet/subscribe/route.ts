// Standalone lead magnets. Delivery email 1 is a Kit automation on the magnet tag.
// Do not point /plan or /resources at this route.
import { NextRequest, NextResponse } from 'next/server';
import { emailFromBody, isValidEmail } from '@/lib/email';
import { LEAD_FORMS, MAGNET_FORMS } from '@/lib/forms';
import { handleLeadRequest, readJsonBody } from '@/lib/lead-route';

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const body = await readJsonBody(req);
  if (!isValidEmail(emailFromBody(body))) {
    return NextResponse.json({ error: 'Valid email required' }, { status: 400 });
  }
  const magnet = body && typeof body === 'object' ? (body as { magnet?: unknown }).magnet : undefined;
  const formId = typeof magnet === 'string' ? MAGNET_FORMS[magnet] : undefined;
  if (!formId) {
    return NextResponse.json({ error: 'Unknown magnet' }, { status: 400 });
  }
  return handleLeadRequest(req, LEAD_FORMS[formId], undefined, body);
}
