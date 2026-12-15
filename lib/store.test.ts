import { describe, expect, it } from 'vitest';
import {
  BOOK,
  DEFAULT_FORMAT_ID,
  FORMATS,
  NOTIFY_HREF,
  NOTIFY_LABEL,
  formatAction,
  homepageBuyLinks,
  missingFormatUrls,
  STORE_BUY_HREF,
  STORE_BUY_LABEL,
  secondaryLink,
} from './store';

const kindleUrl = 'https://www.amazon.com/dp/B0H98BXCQV';
const hardcoverUrl = 'https://www.amazon.com/dp/1966372566';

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

  it('links Kindle to Amazon and sends formats without a url to the list', () => {
    const kindle = FORMATS.find((format) => format.id === 'kindle');
    expect(kindle).toMatchObject({
      retailer: 'Amazon',
      url: kindleUrl,
      mode: 'external',
      summary: 'Kindle edition on Amazon',
    });
    expect(formatAction(kindle!)).toEqual({
      kind: 'buy',
      href: kindleUrl,
      label: 'Buy on Amazon',
    });

    const hardcover = FORMATS.find((format) => format.id === 'hardcover');
    expect(hardcover).toMatchObject({
      retailer: 'Amazon',
      price: '$29.99',
      url: hardcoverUrl,
      summary: 'Hardcover on Amazon, $29.99. Preorder.',
    });
    expect(formatAction(hardcover!)).toEqual({
      kind: 'buy',
      href: hardcoverUrl,
      label: 'Buy on Amazon',
    });
    expect(DEFAULT_FORMAT_ID).toBe('hardcover');
    expect(homepageBuyLinks().map((format) => format.id)).toEqual(['hardcover', 'kindle']);

    expect(missingFormatUrls().map((format) => format.id)).toEqual([]);
    for (const format of missingFormatUrls()) {
      expect(formatAction(format)).toEqual({
        kind: 'notify',
        href: NOTIFY_HREF,
        label: NOTIFY_LABEL,
      });
      expect(secondaryLink(format)).toEqual({
        href: kindleUrl,
        label: 'Buy the Kindle edition',
        external: true,
      });
    }
  });

  it('turns a pasted url into a buy link without another code change', () => {
    expect(
      formatAction({
        id: 'paperback',
        name: 'Paperback',
        summary: 'Paperback',
        retailer: 'Amazon',
        url: 'https://www.amazon.com/dp/example',
        mode: 'external',
      }),
    ).toEqual({
      kind: 'buy',
      href: 'https://www.amazon.com/dp/example',
      label: 'Buy on Amazon',
    });
  });

  it('links the audiobook to Audible and shows no audiobook price', () => {
    const audiobook = FORMATS.find((format) => format.id === 'audiobook');
    expect(audiobook).toMatchObject({
      retailer: 'Audible',
      url: 'https://www.audible.com/pd/Be-Rich-Now-Audiobook/B0HTT8VRGB',
    });
    expect(audiobook?.price).toBeUndefined();
    expect(audiobook?.summary).toBe('Audiobook on Audible. December 15.');
    expect(formatAction(audiobook!)).toEqual({
      kind: 'buy',
      href: 'https://www.audible.com/pd/Be-Rich-Now-Audiobook/B0HTT8VRGB',
      label: 'Buy on Audible',
    });
    expect(FORMATS.find((format) => format.id === 'paperback')).toMatchObject({
      retailer: 'Amazon',
      url: 'https://www.amazon.com/dp/196637254X',
      summary: 'Paperback on Amazon',
    });
  });

  it('gives the store one Buy on Amazon button to the paperback listing', () => {
    expect(STORE_BUY_LABEL).toBe('Buy on Amazon');
    expect(STORE_BUY_HREF).toBe('https://www.amazon.com/dp/196637254X');

  });

  it('points the Kindle secondary link at the chapter signup', () => {
    const kindle = FORMATS.find((format) => format.id === 'kindle')!;
    expect(secondaryLink(kindle)).toEqual({
      href: NOTIFY_HREF,
      label: 'Read the first chapter',
      external: false,
    });
  });

  it('uses the list signup for direct mode until on-site checkout exists', () => {
    const action = formatAction({
      id: 'paperback',
      name: 'Paperback',
      summary: 'Paperback',
      mode: 'direct',
    });
    expect(action).toEqual({
      kind: 'notify',
      href: NOTIFY_HREF,
      label: NOTIFY_LABEL,
    });
    expect(action).toHaveProperty('href');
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
