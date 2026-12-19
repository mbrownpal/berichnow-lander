import type { Metadata } from 'next';
import KickstarterPage from './KickstarterPage';
import { STORE_URL } from '@/lib/store';

export const metadata: Metadata = {
  title: 'Be Rich Now: How to Want Everything You Have',
  description: 'Be Rich Now is available now.',
  openGraph: {
    title: 'Be Rich Now: How to Want Everything You Have',
    description: 'Be Rich Now is available now.',
    type: 'website',
  },
};

export default function Page() {
  return <KickstarterPage storeUrl={STORE_URL} />;
}
