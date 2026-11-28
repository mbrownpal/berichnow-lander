import { afterEach, describe, expect, it } from 'vitest';
import { LEAD_FORMS, tagIdFor } from './forms';

const LEFT_ALONE = [24585795, 22416136];

afterEach(() => {
  delete process.env.KIT_TAG_MONEY_STORIES;
  delete process.env.KIT_TAG_ESCAPE_VELOCITY;
});

describe('Kit tag ids', () => {
  it('defaults to the live tag ids and exact names', () => {
    expect(LEAD_FORMS['free-chapter']).toMatchObject({ tagName: 'Free Chapter', defaultTagId: 22420114 });
    expect(LEAD_FORMS['book-resources']).toMatchObject({ tagName: 'Book Resources', defaultTagId: 22420144 });
    expect(LEAD_FORMS['annual-planning-stack']).toMatchObject({
      tagName: 'AnnualPlanningStack',
      defaultTagId: 26461992,
    });
    expect(LEAD_FORMS['money-stories']).toMatchObject({
      tagName: 'MoneyStoriesWorkbook',
      defaultTagId: 26468791,
    });
    expect(LEAD_FORMS['escape-velocity']).toMatchObject({ tagName: 'EscapeVelocity', defaultTagId: 26468792 });

    const ids = Object.values(LEAD_FORMS).map((form) => form.defaultTagId);
    for (const leftAlone of LEFT_ALONE) {
      expect(ids).not.toContain(leftAlone);
    }
  });

  it('lets an env var override the default id', () => {
    expect(tagIdFor(LEAD_FORMS['money-stories'])).toBe(26468791);
    process.env.KIT_TAG_MONEY_STORIES = '27000001';
    expect(tagIdFor(LEAD_FORMS['money-stories'])).toBe(27000001);
    process.env.KIT_TAG_ESCAPE_VELOCITY = 'not-a-number';
    expect(tagIdFor(LEAD_FORMS['escape-velocity'])).toBe(26468792);
  });
});
