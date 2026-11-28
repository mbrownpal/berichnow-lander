import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyLeadSource } from './lead-source';
import { runLeadSignup, type SignupDeps } from './signup';
import type { KitTagResult } from './kit';

const source = { ...emptyLeadSource(), src: 'ig-chapter', utm_source: 'instagram' };

function deps(tag: () => Promise<KitTagResult> | KitTagResult): { calls: string[]; deps: SignupDeps } {
  const calls: string[] = [];
  return {
    calls,
    deps: {
      saveLead: async () => {
        calls.push('save');
        return true;
      },
      tagLeadInKit: async () => {
        calls.push('kit');
        return tag();
      },
    },
  };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('runLeadSignup', () => {
  it('saves, delivers, then tags, and succeeds when Kit fails after delivery', async () => {
    const harness = deps(async () => ({ ok: false, subscriberId: null, tagged: false, tagId: null }));
    const result = await runLeadSignup(
      {
        email: 'reader@example.com',
        form: 'free-chapter',
        offerSource: 'homepage-chapter-one',
        tagName: 'Free Chapter',
        tagId: 22420114,
        source,
        label: 'Homepage',
        requireTag: false,
        deliver: async () => {
          harness.calls.push('deliver');
        },
      },
      harness.deps,
    );

    expect(harness.calls).toEqual(['save', 'deliver', 'kit']);
    expect(result.status).toBe(200);
    expect(harness.deps.tagLeadInKit).toBeTypeOf('function');
  });

  it('still delivers when tagging throws', async () => {
    const calls: string[] = [];
    const result = await runLeadSignup(
      {
        email: 'reader@example.com',
        form: 'book-resources',
        offerSource: 'book-resources',
        tagName: 'Book Resources',
        tagId: 22420144,
        source,
        label: 'Resources',
        requireTag: false,
        deliver: async () => {
          calls.push('deliver');
        },
      },
      {
        saveLead: async () => {
          calls.push('save');
          return true;
        },
        tagLeadInKit: async () => {
          calls.push('kit');
          throw new Error('kit down');
        },
      },
    );
    expect(calls).toEqual(['save', 'deliver', 'kit']);
    expect(result.status).toBe(200);
    expect(result.delivered).toBe(true);
    expect(result.tagged).toBe(false);
  });

  it('returns an error for Kit-delivered forms when the tag is not applied', async () => {
    const calls: string[] = [];
    const result = await runLeadSignup(
      {
        email: 'reader@example.com',
        form: 'annual-planning-stack',
        offerSource: 'annual-planning',
        tagName: 'AnnualPlanningStack',
        tagId: 26461992,
        source,
        label: 'Plan',
        requireTag: true,
        deliver: async () => {
          calls.push('deliver');
        },
      },
      {
        saveLead: async () => {
          calls.push('save');
          return true;
        },
        tagLeadInKit: async (input) => {
          calls.push('kit');
          expect(input.tagName).toBe('AnnualPlanningStack');
          expect(input.tagId).toBe(26461992);
          expect(input.source.src).toBe('ig-chapter');
          return { ok: true, subscriberId: 4, tagged: false, tagId: null };
        },
      },
    );
    expect(calls).toEqual(['save', 'deliver', 'kit']);
    expect(result.status).toBe(500);
  });

  it('fails a Resend form when delivery throws even if Kit created the subscriber', async () => {
    const result = await runLeadSignup(
      {
        email: 'reader@example.com',
        form: 'free-chapter',
        offerSource: 'homepage-chapter-one',
        tagName: 'Free Chapter',
        tagId: 22420114,
        source,
        label: 'Homepage',
        requireTag: false,
        deliver: async () => {
          throw new Error('resend rejected');
        },
      },
      {
        saveLead: async () => true,
        tagLeadInKit: async () => ({ ok: true, subscriberId: 42, tagged: true, tagId: 22420114 }),
      },
    );
    expect(result.status).toBe(500);
    expect(result.delivered).toBe(false);
    expect(result.tagged).toBe(true);
  });
});
