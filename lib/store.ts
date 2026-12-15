/**
 * Author-store catalog for Be Rich Now.
 *
 * Every format lives here. Drop a product `url` on a format and the store
 * button becomes that link. Until then, the button joins the existing list.
 *
 * `mode` decides how a buy button behaves once a format can be purchased:
 * - `external` sends the buyer to `url` (Amazon, Audible, and so on).
 * - `direct` is the slot for on-site checkout: BookFunnel for digital,
 *   print-on-demand for print, Shopify/Stripe for payment, and capturing
 *   the buyer email and purchase. Direct checkout is not built yet, so a
 *   direct format uses the list signup instead of a dead control.
 */

export type CheckoutMode = 'external' | 'direct';

export type BookFormatId = 'kindle' | 'paperback' | 'hardcover' | 'audiobook';

export type BookFormat = {
  id: BookFormatId;
  name: string;
  /** One line under the format picker. Facts only. */
  summary: string;
  /** Storefront that sells this format, when one is known. */
  retailer?: string;
  /** Display price, only when it is already known. */
  price?: string;
  /** Product page. Omit until the listing exists. */
  url?: string;
  mode: CheckoutMode;
};

export const BOOK = {
  title: 'Be Rich Now',
  subtitle: 'How to Want Everything You Have',
  author: 'Michael Winslow Brown',
  coverSrc: '/be-rich-now-cover-new.jpg',
  coverAlt: 'Be Rich Now by Michael Winslow Brown',
  coverWidth: 1097,
  coverHeight: 1280,
  /**
   * Homepage copy. Do not extend this with claims, testimonials, numbers,
   * or scarcity that the rest of the site does not already say.
   */
  description:
    'Be Rich Now is a book for people who have built a successful life and still feel the gap. It examines why financial success fails to deliver the freedom it promised, and what actually does.',
} as const;

export const STORE_PATH = '/store';
export const STORE_URL = 'https://www.berichnow.com/store';
export const DEFAULT_FORMAT_ID: BookFormatId = 'hardcover';
/**
 * The store's single buy button (Mike, Dec 14, 2026). Opens the Amazon
 * paperback listing, ISBN 9781966372547, which is in stock.
 */
export const STORE_BUY_LABEL = 'Buy on Amazon';
export const STORE_BUY_HREF = 'https://www.amazon.com/dp/196637254X';

export const NOTIFY_LABEL = 'Get notified Dec 15';
export const NOTIFY_HREF = '#notify';

/** Same first-chapter route and Kit list the homepage already uses. */
export const CHAPTER_SIGNUP_PATH = '/api/subscribe';
export const CHAPTER_DOWNLOAD_PATH = '/resources/chapter-one.html';

export const FORMATS: readonly BookFormat[] = [
  {
    id: 'kindle',
    name: 'Kindle',
    summary: 'Kindle edition on Amazon',
    retailer: 'Amazon',
    url: 'https://www.amazon.com/dp/B0H98BXCQV',
    mode: 'external',
  },
  {
    id: 'paperback',
    name: 'Paperback',
    summary: 'Paperback on Amazon',
    retailer: 'Amazon',
    url: 'https://www.amazon.com/dp/196637254X', // ISBN 9781966372547
    mode: 'external',
  },
  {
    id: 'hardcover',
    name: 'Hardcover',
    summary: 'Hardcover on Amazon, $29.99. Preorder.',
    retailer: 'Amazon',
    price: '$29.99',
    url: 'https://www.amazon.com/dp/1966372566', // ISBN 9781966372561
    mode: 'external',
  },
  {
    id: 'audiobook',
    name: 'Audiobook',
    summary: 'Audiobook on Audible. December 15.',
    retailer: 'Audible',
    url: 'https://www.audible.com/pd/Be-Rich-Now-Audiobook/B0HTT8VRGB',
    mode: 'external',
  },
];

export type FormatAction =
  | { kind: 'buy'; href: string; label: string }
  | { kind: 'notify'; href: typeof NOTIFY_HREF; label: typeof NOTIFY_LABEL };

const notifyAction: FormatAction = {
  kind: 'notify',
  href: NOTIFY_HREF,
  label: NOTIFY_LABEL,
};

export function formatAction(format: BookFormat): FormatAction {
  if (format.mode === 'direct') {
    return notifyAction;
  }
  if (format.url) {
    const label = format.retailer ? `Buy on ${format.retailer}` : `Buy ${format.name}`;
    return { kind: 'buy', href: format.url, label };
  }
  return notifyAction;
}

export type SecondaryLink = {
  href: string;
  label: string;
  external: boolean;
};

export function secondaryLink(format: BookFormat): SecondaryLink {
  if (format.url) {
    return { href: NOTIFY_HREF, label: 'Read the first chapter', external: false };
  }
  const kindle = FORMATS.find((item) => item.id === 'kindle' && item.url);
  if (kindle?.url) {
    return { href: kindle.url, label: 'Buy the Kindle edition', external: true };
  }
  return { href: NOTIFY_HREF, label: 'Read the first chapter', external: false };
}

export function missingFormatUrls(): BookFormat[] {
  return FORMATS.filter((format) => !format.url);
}

/** Formats with a live Amazon listing, hardcover first. */
export function homepageBuyLinks(): BookFormat[] {
  return ['hardcover', 'kindle']
    .map((id) => FORMATS.find((format) => format.id === id))
    .filter((format): format is BookFormat => Boolean(format?.url));
}
