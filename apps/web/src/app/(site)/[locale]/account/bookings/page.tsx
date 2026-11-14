import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingsPage } from '@/components/account/Account';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/account/bookings', title: m.account.bookings.seoTitle, noindex: true });
}

export default async function Page({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <Suspense fallback={null}>
      <BookingsPage hub={m.account.hub} m={m.account.bookings} items={m.journeys.items} />
    </Suspense>
  );
}
