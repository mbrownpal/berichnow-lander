import type { LeadSource } from './lead-source';
import { saveLead } from './leads-store';
import { tagLeadInKit, type KitTagResult } from './kit';

export type SignupDeps = {
  saveLead: typeof saveLead;
  tagLeadInKit: typeof tagLeadInKit;
};

const defaultDeps: SignupDeps = { saveLead, tagLeadInKit };

export type SignupResult = {
  status: number;
  body: { success?: true; error?: string };
  saved: boolean;
  delivered: boolean;
  tagged: boolean;
};

/**
 * Save the lead, deliver the asset, then tag in Kit.
 * `deliver` always runs before Kit. A Kit failure does not skip delivery
 * and does not fail the request when delivery succeeded.
 */
export async function runLeadSignup(
  input: {
    email: string;
    form: string;
    offerSource: string;
    tagName: string;
    legacyTagId?: number;
    source: LeadSource;
    label: string;
    mirrorFreeChapter?: boolean;
    requireTag: boolean;
    deliver?: () => Promise<void>;
  },
  deps: SignupDeps = defaultDeps,
): Promise<SignupResult> {
  const saved = await deps.saveLead({
    email: input.email,
    form: input.form,
    offerSource: input.offerSource,
    source: input.source,
    mirrorFreeChapter: input.mirrorFreeChapter,
  });

  let delivered = false;
  if (input.deliver) {
    try {
      await input.deliver();
      delivered = true;
    } catch (error) {
      console.error(`[${input.label}] Resend delivery error:`, error);
    }
  }

  let kit: KitTagResult = { ok: false, subscriberId: null, tagged: false, tagId: null };
  try {
    kit = await deps.tagLeadInKit({
      email: input.email,
      tagName: input.tagName,
      legacyTagId: input.legacyTagId,
      source: input.source,
      offerSource: input.offerSource,
      label: input.label,
    });
  } catch (error) {
    console.error(`[${input.label}] Kit tagging error:`, error);
  }

  const tagged = kit.tagged;
  if (input.requireTag) {
    if (!tagged) {
      return {
        status: 500,
        body: { error: 'Failed to subscribe. Please try again.' },
        saved,
        delivered,
        tagged,
      };
    }
    return { status: 200, body: { success: true }, saved, delivered, tagged };
  }

  if (delivered || kit.subscriberId) {
    return { status: 200, body: { success: true }, saved, delivered, tagged };
  }

  return {
    status: 500,
    body: { error: 'Failed to subscribe. Please try again.' },
    saved,
    delivered,
    tagged,
  };
}
