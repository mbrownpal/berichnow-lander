/**
 * Author-store catalog for Be Rich Now.
 *
 * Every format lives here. `mode` decides how a buy button behaves:
 * - `external` sends the buyer to `url` (Amazon, Audible, and so on).
 * - `direct` is the slot for on-site checkout: BookFunnel for digital,
 *   print-on-demand for print, Shopify/Stripe for payment, and capturing
 *   the buyer email and purchase. Direct checkout is not built yet.
 * A format with no url is not for sale and renders "Available Dec 15".
 */

export type CheckoutMode = 'external' | 'direct';

export type BookFormatId = 'kindle' | 'paperback' | 'hardcover' | 'audiobook';

export type BookFormat = {
  id: BookFormatId;
  name: string;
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
export const UNAVAILABLE_LABEL = 'Available Dec 15';

/** Same first-chapter route and Kit list the homepage already uses. */
export const CHAPTER_SIGNUP_PATH = '/api/subscribe';
export const CHAPTER_DOWNLOAD_PATH = '/resources/chapter-one.html';

export const FORMATS: readonly BookFormat[] = [
  {
    id: 'kindle',
    name: 'Kindle',
    retailer: 'Amazon',
    url: 'https://www.amazon.com/dp/B0H98BXCQV',
    mode: 'external',
  },
  {
    id: 'paperback',
    name: 'Paperback',
    mode: 'external',
  },
  {
    id: 'hardcover',
    name: 'Hardcover',
    mode: 'external',
  },
  {
    id: 'audiobook',
    name: 'Audiobook',
    retailer: 'Audible',
    price: '$18.99',
    mode: 'external',
  },
];

export type FormatPurchase =
  | { state: 'external'; href: string; label: string }
  | { state: 'unavailable'; label: typeof UNAVAILABLE_LABEL }
  | { state: 'direct'; formatId: BookFormatId };

export function formatDetail(format: BookFormat): string | null {
  const parts = [format.retailer, format.price].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function formatPurchase(format: BookFormat): FormatPurchase {
  if (format.mode === 'direct') {
    return { state: 'direct', formatId: format.id };
  }
  if (format.url) {
    const label = format.retailer ? `Buy on ${format.retailer}` : `Buy ${format.name}`;
    return { state: 'external', href: format.url, label };
  }
  return { state: 'unavailable', label: UNAVAILABLE_LABEL };
}

export function missingFormatUrls(): BookFormat[] {
  return FORMATS.filter((format) => !format.url);
}
