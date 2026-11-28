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
 * `deliver` always runs before Kit. When delivery is Resend, that call has to
 * succeed: a thrown error or a rejected send is a failure even if Kit created
 * the subscriber. A Resend success still returns success when Kit fails.
 */
export async function runLeadSignup(
  input: {
    email: string;
    form: string;
    offerSource: string;
    tagName: string;
    tagId: number;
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
      tagId: input.tagId,
      source: input.source,
      offerSource: input.offerSource,
      label: input.label,
    });
  } catch (error) {
    console.error(`[${input.label}] Kit tagging error:`, error);
  }

  const tagged = kit.tagged;
  const failed = {
    status: 500,
    body: { error: 'Failed to subscribe. Please try again.' },
    saved,
    delivered,
    tagged,
  };
  if (input.deliver && !delivered) return failed;
  if (input.requireTag && !tagged) return failed;
  if (input.deliver || tagged) {
    return { status: 200, body: { success: true }, saved, delivered, tagged };
  }
  return failed;
}
