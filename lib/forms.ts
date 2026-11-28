export type LeadFormId =
  | 'free-chapter'
  | 'book-resources'
  | 'annual-planning-stack'
  | 'money-stories'
  | 'escape-velocity';

export type LeadFormConfig = {
  id: LeadFormId;
  /** Value written to the existing Kit `rh_source` field and free-chapter `source` column. */
  offerSource: string;
  /** Exact name of the live Kit tag. The id below is what gets applied. */
  tagName: string;
  /** Env var that overrides defaultTagId. Unset uses the known Kit id. */
  tagEnv: string;
  defaultTagId: number;
  label: string;
  /** True when the Kit tag automation is what delivers the asset. */
  requireTag: boolean;
  mirrorFreeChapter?: boolean;
};

export const LEAD_FORMS: Record<LeadFormId, LeadFormConfig> = {
  'free-chapter': {
    id: 'free-chapter',
    offerSource: 'homepage-chapter-one',
    tagName: 'Free Chapter',
    tagEnv: 'KIT_TAG_FREE_CHAPTER',
    defaultTagId: 22420114,
    label: 'Homepage',
    requireTag: false,
    mirrorFreeChapter: true,
  },
  'book-resources': {
    id: 'book-resources',
    offerSource: 'book-resources',
    tagName: 'Book Resources',
    tagEnv: 'KIT_TAG_BOOK_RESOURCES',
    defaultTagId: 22420144,
    label: 'Resources',
    requireTag: false,
  },
  'annual-planning-stack': {
    id: 'annual-planning-stack',
    offerSource: 'annual-planning',
    tagName: 'AnnualPlanningStack',
    tagEnv: 'KIT_TAG_ANNUAL_PLANNING_STACK',
    defaultTagId: 26461992,
    label: 'Plan',
    requireTag: true,
  },
  'money-stories': {
    id: 'money-stories',
    offerSource: 'money-stories',
    tagName: 'MoneyStoriesWorkbook',
    tagEnv: 'KIT_TAG_MONEY_STORIES',
    defaultTagId: 26468791,
    label: 'MoneyStories',
    requireTag: true,
  },
  'escape-velocity': {
    id: 'escape-velocity',
    offerSource: 'escape-velocity',
    tagName: 'EscapeVelocity',
    tagEnv: 'KIT_TAG_ESCAPE_VELOCITY',
    defaultTagId: 26468792,
    label: 'EscapeVelocity',
    requireTag: true,
  },
};

export const MAGNET_FORMS: Record<string, LeadFormId> = {
  'money-stories': 'money-stories',
  'escape-velocity': 'escape-velocity',
};

export function tagIdFor(config: LeadFormConfig): number {
  const raw = process.env[config.tagEnv];
  if (raw && /^[1-9]\d*$/.test(raw)) return Number(raw);
  return config.defaultTagId;
}
