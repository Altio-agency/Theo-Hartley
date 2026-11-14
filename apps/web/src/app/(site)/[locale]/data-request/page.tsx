import type { Metadata } from 'next';
import { DataRequestPage } from '@/components/pages/Forms';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/data-request', title: m.site.data.seoTitle, description: m.site.data.lead });
}

export default async function Page({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <DataRequestPage m={m.site.data} />
  );
}
