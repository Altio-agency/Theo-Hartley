import type { Metadata } from 'next';
import { BusPage } from '@/components/pages/Story';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/the-bus', title: m.site.bus.seoTitle, description: m.site.bus.seoDescription, image: '/images/bus-aisle-1600.webp' });
}

export default async function Page({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <BusPage m={m.site.bus} />
  );
}
