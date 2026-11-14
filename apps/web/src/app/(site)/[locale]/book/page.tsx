import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingDetails } from '@/components/journeys/Booking';
import { countries } from '@/data/site';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/book', title: m.journeys.book.seoTitle, noindex: true });
}

export default async function BookPage({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <Suspense fallback={null}>
      <BookingDetails m={m.journeys} items={m.journeys.items} countries={countries} />
    </Suspense>
  );
}
