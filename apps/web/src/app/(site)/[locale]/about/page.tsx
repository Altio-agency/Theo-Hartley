import type { Metadata } from 'next';
import { AboutPage } from '@/components/pages/Story';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/about', title: m.site.about.seoTitle, description: m.site.about.seoDescription });
}

export default async function Page({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <AboutPage m={m.site.about} />
  );
}
