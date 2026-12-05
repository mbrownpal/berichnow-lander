import { describe, expect, it } from 'vitest';
import {
  BOOK,
  FORMATS,
  UNAVAILABLE_LABEL,
  formatDetail,
  formatPurchase,
  missingFormatUrls,
} from './store';

describe('store formats', () => {
  it('keeps every format in one catalog, external until checkout exists', () => {
    expect(FORMATS.map((format) => format.id)).toEqual([
      'kindle',
      'paperback',
      'hardcover',
      'audiobook',
    ]);
    expect(FORMATS.every((format) => format.mode === 'external')).toBe(true);
  });

  it('links Kindle to Amazon and leaves the other formats without a url', () => {
    const kindle = FORMATS.find((format) => format.id === 'kindle');
    expect(kindle).toMatchObject({
      retailer: 'Amazon',
      url: 'https://www.amazon.com/dp/B0H98BXCQV',
      mode: 'external',
    });
    expect(formatPurchase(kindle!)).toEqual({
      state: 'external',
      href: 'https://www.amazon.com/dp/B0H98BXCQV',
      label: 'Buy on Amazon',
    });

    expect(missingFormatUrls().map((format) => format.id)).toEqual([
      'paperback',
      'hardcover',
      'audiobook',
    ]);
    for (const format of missingFormatUrls()) {
      expect(formatPurchase(format)).toEqual({
        state: 'unavailable',
        label: UNAVAILABLE_LABEL,
      });
    }
  });

  it('shows the known audiobook price and retailer without inventing others', () => {
    const audiobook = FORMATS.find((format) => format.id === 'audiobook');
    expect(audiobook).toMatchObject({ retailer: 'Audible', price: '$18.99' });
    expect(formatDetail(audiobook!)).toBe('Audible · $18.99');
    expect(formatDetail(FORMATS.find((format) => format.id === 'paperback')!)).toBeNull();
    expect(formatDetail(FORMATS.find((format) => format.id === 'kindle')!)).toBe('Amazon');
  });

  it('reserves direct mode for on-site checkout and does not emit a link', () => {
    const purchase = formatPurchase({
      id: 'paperback',
      name: 'Paperback',
      mode: 'direct',
    });
    expect(purchase).toEqual({ state: 'direct', formatId: 'paperback' });
    expect(purchase).not.toHaveProperty('href');
  });

  it('reuses the homepage description and does not invent a biography', () => {
    expect(BOOK.subtitle).toBe('How to Want Everything You Have');
    expect(BOOK.description).toBe(
      'Be Rich Now is a book for people who have built a successful life and still feel the gap. It examines why financial success fails to deliver the freedom it promised, and what actually does.',
    );
    expect(BOOK.description.toLowerCase()).not.toMatch(/pilot|aviator/);
    expect(BOOK.author).toBe('Michael Winslow Brown');
  });
});
