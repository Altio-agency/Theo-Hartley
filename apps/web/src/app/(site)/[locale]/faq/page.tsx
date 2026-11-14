import type { Metadata } from 'next';
import { FaqPage } from '@/components/pages/Story';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { jsonLd, pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/faq', title: m.site.faq.seoTitle, description: m.site.faq.seoDescription });
}

export default async function Page({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: m.site.faq.items.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })) };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <FaqPage m={m.site.faq} />
    </>
  );
}
