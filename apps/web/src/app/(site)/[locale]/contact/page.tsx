import type { Metadata } from 'next';
import { ContactPage } from '@/components/pages/Forms';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/contact', title: m.site.contact.seoTitle, description: m.site.contact.seoDescription });
}

export default async function Page({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <ContactPage m={m.site.contact} />
  );
}
