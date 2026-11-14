import type { Metadata } from 'next';
import { JourneysList } from '@/components/journeys/Journeys';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/journeys', title: m.journeys.list.seoTitle, description: m.journeys.list.seoDescription });
}

export default async function JourneysPage({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return <JourneysList list={m.journeys.list} items={m.journeys.items} />;
}
