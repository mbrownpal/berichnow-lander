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
  /** Exact Kit tag name. Looked up or created; an existing tag id is only a fallback. */
  tagName: string;
  legacyEnv?: string;
  legacyFallback?: number;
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
    legacyEnv: 'KIT_TAG_FREE_CHAPTER',
    legacyFallback: 22420114,
    label: 'Homepage',
    requireTag: false,
    mirrorFreeChapter: true,
  },
  'book-resources': {
    id: 'book-resources',
    offerSource: 'book-resources',
    tagName: 'Book Resources',
    legacyEnv: 'KIT_TAG_BOOK_RESOURCES',
    legacyFallback: 22420144,
    label: 'Resources',
    requireTag: false,
  },
  'annual-planning-stack': {
    id: 'annual-planning-stack',
    offerSource: 'annual-planning',
    tagName: 'AnnualPlanningStack',
    legacyEnv: 'KIT_TAG_ANNUAL_PLANNING_STACK',
    legacyFallback: 26461992,
    label: 'Plan',
    requireTag: true,
  },
  'money-stories': {
    id: 'money-stories',
    offerSource: 'money-stories',
    tagName: 'Money Stories',
    legacyEnv: 'KIT_TAG_MONEY_STORIES',
    label: 'MoneyStories',
    requireTag: true,
  },
  'escape-velocity': {
    id: 'escape-velocity',
    offerSource: 'escape-velocity',
    tagName: 'Escape Velocity',
    legacyEnv: 'KIT_TAG_ESCAPE_VELOCITY',
    label: 'EscapeVelocity',
    requireTag: true,
  },
};

export const MAGNET_FORMS: Record<string, LeadFormId> = {
  'money-stories': 'money-stories',
  'escape-velocity': 'escape-velocity',
};

export function legacyTagIdFor(config: LeadFormConfig): number | undefined {
  if (config.legacyEnv) {
    const raw = process.env[config.legacyEnv];
    if (raw && /^[1-9]\d*$/.test(raw)) return Number(raw);
  }
  return config.legacyFallback;
}
