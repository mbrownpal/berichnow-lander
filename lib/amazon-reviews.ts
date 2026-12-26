import fallback from '@/data/amazon-reviews-fallback.json';

export const AMAZON_PAPERBACK_ASIN = '196637254X';
export const AMAZON_KINDLE_ASIN = 'B0H98BXCQV';
export const AMAZON_REVIEWS_URL = 'https://www.amazon.com/dp/196637254X#customerReviews';
export const AMAZON_PRODUCT_URL = 'https://www.amazon.com/dp/196637254X';
export const AMAZON_REVALIDATE_SECONDS = 60 * 60 * 12;

export type AmazonReview = {
  id: string;
  name: string;
  rating: number;
  title: string;
  body: string;
  date: string;
  verified: boolean;
  format?: string;
  url?: string;
  featuredHeroQuote?: string;
};

export type AmazonReviewSnapshot = {
  asin: string;
  rating: number;
  ratingCount: number | null;
  ratingLabel: string;
  sourceUrl: string;
  reviewsUrl: string;
  reviews: AmazonReview[];
  fetchedAt: string;
  source: 'live' | 'fallback';
};

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  Accept: 'text/html,application/xhtml+xml',
};

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(value: string): string {
  return decodeEntities(value.replace(/<[^>]+>/g, ' '));
}

function asRating(value: string | undefined): number | null {
  if (!value) return null;
  const rating = Number(value);
  if (!Number.isFinite(rating) || rating <= 0 || rating > 5) return null;
  return Math.round(rating * 10) / 10;
}

export function parseAmazonRating(html: string): { rating: number; ratingCount: number | null } | null {
  const titleMatch = html.match(/acrPopover[^>]*title="([0-9.]+) out of 5 stars"/i);
  const textMatch = html.match(/([0-9.]+)\s+out of 5 stars/i);
  const rating = asRating(titleMatch?.[1] ?? textMatch?.[1]);
  if (rating == null) return null;

  const countMatch =
    html.match(/id="acrCustomerReviewText"[^>]*>\s*\(?([\d,]+)\)?/i) ||
    html.match(/([\d,]+)\s+global ratings/i) ||
    html.match(/([\d,]+)\s+ratings/i);
  const ratingCount = countMatch ? Number(countMatch[1].replace(/,/g, '')) : null;

  return {
    rating,
    ratingCount: Number.isFinite(ratingCount) ? ratingCount : null,
  };
}

function reviewField(block: string, hook: string): string {
  const match = block.match(new RegExp(`data-hook="${hook}"[^>]*>([\\s\\S]*?)</(?:span|a|div)>`, 'i'));
  return match ? stripTags(match[1]) : '';
}

export function parseAmazonReviews(html: string): AmazonReview[] {
  const blocks = html.split(/data-hook="review"/i).slice(1);
  const reviews: AmazonReview[] = [];

  for (const block of blocks) {
    const idMatch = block.match(/\bid="(R[A-Z0-9]+)"/i) || block.match(/customer_review-([A-Z0-9]+)/i);
    const name = reviewField(block, 'genome-widget') || stripTags(block.match(/class="a-profile-name"[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? '');
    const rating = asRating(block.match(/([0-9.]+)\s+out of 5 stars/i)?.[1] ?? undefined);
    const title = reviewField(block, 'review-title');
    const body = reviewField(block, 'review-body');
    const date = reviewField(block, 'review-date');
    const verified = /verified purchase/i.test(block);

    if (!name || !body || rating == null) continue;

    reviews.push({
      id: idMatch?.[1] ?? `${name}-${date}-${reviews.length}`,
      name,
      rating,
      title,
      body,
      date,
      verified,
    });
  }

  return reviews;
}

export function fallbackSnapshot(): AmazonReviewSnapshot {
  return {
    asin: fallback.asin,
    rating: fallback.rating,
    ratingCount: fallback.ratingCount,
    ratingLabel: `${fallback.rating.toFixed(1)} out of 5 stars`,
    sourceUrl: 'https://www.amazon.com/dp/196637254X',
    reviewsUrl: fallback.url,
    reviews: fallback.reviews.map((review) => ({
      id: review.id,
      name: review.author,
      rating: review.rating,
      title: review.title,
      body: review.body,
      date: review.date,
      verified: review.verified,
      format: review.format,
      url: 'url' in review ? review.url : undefined,
      featuredHeroQuote: 'featuredHeroQuote' in review ? review.featuredHeroQuote : undefined,
    })),
    fetchedAt: fallback.fetchedAt,
    source: 'fallback',
  };
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: BROWSER_HEADERS,
      next: { revalidate: AMAZON_REVALIDATE_SECONDS },
    });
    if (!response.ok) return null;
    const html = await response.text();
    if (!html || /captcha|robot check|enter the characters you see/i.test(html)) return null;
    return html;
  } catch {
    return null;
  }
}

async function fetchViaFirecrawl(url: string): Promise<string | null> {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) return null;

  try {
    const response = await fetch('https://api.firecrawl.dev/v1/scrape', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url,
        formats: ['html'],
        onlyMainContent: false,
      }),
      next: { revalidate: AMAZON_REVALIDATE_SECONDS },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { data?: { html?: string } };
    return payload.data?.html ?? null;
  } catch {
    return null;
  }
}

function snapshotFromHtml(html: string, sourceUrl: string): AmazonReviewSnapshot | null {
  const parsed = parseAmazonRating(html);
  if (!parsed) return null;
  const reviews = parseAmazonReviews(html);
  return {
    asin: AMAZON_PAPERBACK_ASIN,
    rating: parsed.rating,
    ratingCount: parsed.ratingCount,
    ratingLabel: `${parsed.rating.toFixed(1)} out of 5 stars`,
    sourceUrl,
    reviewsUrl: AMAZON_REVIEWS_URL,
    reviews,
    fetchedAt: new Date().toISOString(),
    source: 'live',
  };
}

export async function getAmazonReviews(): Promise<AmazonReviewSnapshot> {
  const fallbackData = fallbackSnapshot();
  const urls = [AMAZON_PRODUCT_URL, `https://www.amazon.com/dp/${AMAZON_KINDLE_ASIN}`];

  for (const url of urls) {
    const html = (await fetchViaFirecrawl(url)) ?? (await fetchHtml(url));
    if (!html) continue;
    const live = snapshotFromHtml(html, url);
    if (!live) continue;

    return {
      ...live,
      reviews: live.reviews.length > 0 ? live.reviews : fallbackData.reviews,
      ratingCount: live.ratingCount ?? fallbackData.ratingCount,
    };
  }

  return fallbackData;
}

export function featuredReview(snapshot: AmazonReviewSnapshot): AmazonReview | null {
  const featured = snapshot.reviews.find((review) => review.featuredHeroQuote);
  if (featured) return featured;
  const verified = snapshot.reviews.filter((review) => review.verified && review.body);
  const pool = verified.length > 0 ? verified : snapshot.reviews.filter((review) => review.body);
  if (pool.length === 0) return null;
  return [...pool].sort((a, b) => a.body.length - b.body.length)[0] ?? null;
}
