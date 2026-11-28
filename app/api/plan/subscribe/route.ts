// The Annual Planning Stack email is sent by a Kit automation on the AnnualPlanningStack tag.
// Resend is not used here. Tagging still happens after the Supabase write, by tag id.
import { NextRequest } from 'next/server';
import { LEAD_FORMS } from '@/lib/forms';
import { handleLeadRequest } from '@/lib/lead-route';

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  return handleLeadRequest(req, LEAD_FORMS['annual-planning-stack']);
}
