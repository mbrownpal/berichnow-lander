import { NextRequest } from 'next/server';
import { Resend } from 'resend';
import { LEAD_FORMS } from '@/lib/forms';
import { handleLeadRequest } from '@/lib/lead-route';
import type { LeadSource } from '@/lib/lead-source';
import { assertResendAccepted } from '@/lib/resend-delivery';

export const maxDuration = 30;

const form = LEAD_FORMS['free-chapter'];

export async function POST(req: NextRequest) {
  return handleLeadRequest(req, form, async (email, source) => {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const sent = await resend.events.send({
      event: 'free_chapter_signup',
      email,
      payload: {
        source: form.offerSource,
        subscribed_at: new Date().toISOString(),
        ...attributionPayload(source),
      },
    });
    assertResendAccepted(sent);
    console.log('[Homepage] Resend automation triggered:', email);
  });
}

function attributionPayload(source: LeadSource): Record<string, string> {
  const payload: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === 'string' && value.length > 0) payload[key] = value;
  }
  return payload;
}
