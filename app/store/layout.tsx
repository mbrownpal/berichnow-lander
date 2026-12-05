import type { Metadata } from 'next';
import { BOOK, STORE_URL } from '@/lib/store';

const title = `${BOOK.title}: ${BOOK.subtitle}`;
const description = BOOK.description;
const imageUrl = `https://www.berichnow.com${BOOK.coverSrc}`;

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: STORE_URL,
  },
  openGraph: {
    title: BOOK.title,
    description: `${BOOK.subtitle}. A book by ${BOOK.author}.`,
    url: STORE_URL,
    siteName: 'Be Rich Now',
    type: 'website',
    images: [
      {
        url: imageUrl,
        width: BOOK.coverWidth,
        height: BOOK.coverHeight,
        alt: BOOK.coverAlt,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: BOOK.title,
    description: `${BOOK.subtitle}. A book by ${BOOK.author}.`,
    images: [imageUrl],
  },
};

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return children;
}
