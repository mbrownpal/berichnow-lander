import HomeClient from './HomeClient';
import { getAmazonReviews } from '@/lib/amazon-reviews';

export const revalidate = 43200;

export default async function Page() {
  const amazon = await getAmazonReviews();
  return <HomeClient amazon={amazon} />;
}
