import type { Metadata } from 'next';
import { Suspense } from 'react';
import { HoldView } from '@/components/journeys/Booking';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/booking', title: m.journeys.hold.seoTitle, noindex: true });
}

export default async function BookingPage({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <Suspense fallback={null}>
      <HoldView m={m.journeys} items={m.journeys.items} />
    </Suspense>
  );
}
