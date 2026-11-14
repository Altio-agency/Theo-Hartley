import type { Metadata } from 'next';
import { JournalList } from '@/components/pages/Story';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/journal', title: m.site.journal.seoTitle, description: m.site.journal.seoDescription });
}

export default async function Page({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <JournalList m={m.site.journal} />
  );
}
