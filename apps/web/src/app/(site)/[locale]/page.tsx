import type { Metadata } from 'next';
import Home from '@/components/home/Home';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/', title: undefined, description: m.common.siteDescription });
}

export default async function HomePage({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return <Home home={m.home} items={m.journeys.items} rule={m.home.board.rule} />;
}
