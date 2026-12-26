import { describe, expect, it } from 'vitest';
import {
  fallbackSnapshot,
  featuredReview,
  parseAmazonRating,
  parseAmazonReviews,
} from './amazon-reviews';

const productHtml = `
  <span id="acrPopover" title="4.9 out of 5 stars"></span>
  <span id="acrCustomerReviewText">(29)</span>
`;

const reviewHtml = `
  <div data-hook="review" id="R1EXAMPLE">
    <span class="a-profile-name">Alex Reader</span>
    <i data-hook="review-star-rating"><span>5.0 out of 5 stars</span></i>
    <a data-hook="review-title"><span>Worth reading</span></a>
    <span data-hook="review-date">Reviewed in the United States on December 20, 2026</span>
    <span data-hook="avp-badge">Verified Purchase</span>
    <span data-hook="review-body"><span>A clear, honest book.</span></span>
  </div>
`;

describe('amazon review parsing', () => {
  it('reads the public rating and rating count', () => {
    expect(parseAmazonRating(productHtml)).toEqual({ rating: 4.9, ratingCount: 29 });
  });

  it('returns null when the page has no rating', () => {
    expect(parseAmazonRating('<html><body>Sign in</body></html>')).toBeNull();
  });

  it('keeps only reviews that include a name, rating, and body', () => {
    expect(parseAmazonReviews(reviewHtml)).toEqual([
      {
        id: 'R1EXAMPLE',
        name: 'Alex Reader',
        rating: 5,
        title: 'Worth reading',
        body: 'A clear, honest book.',
        date: 'Reviewed in the United States on December 20, 2026',
        verified: true,
      },
    ]);
    expect(parseAmazonReviews('<div data-hook="review"><span class="a-profile-name">No Body</span></div>')).toEqual([]);
  });

  it('uses the verified fallback rating and does not invent reviews', () => {
    const snapshot = fallbackSnapshot();
    expect(snapshot.rating).toBe(4.9);
    expect(snapshot.ratingCount).toBe(29);
    expect(snapshot.reviews).toEqual([]);
    expect(featuredReview(snapshot)).toBeNull();
  });
});
