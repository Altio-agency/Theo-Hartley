import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LegalPage } from '@/components/pages/Forms';
import { brand } from '@/data/brand.config';
import { legalDocs, type LegalDoc } from '@/data/site';
import { stripEm } from '@/i18n';
import { pageLocale } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

type Props = { params: Promise<{ locale: string; doc: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => brand.locales.flatMap((locale) => legalDocs.map((doc) => ({ locale, doc })));

const isDoc = (d: string): d is LegalDoc => (legalDocs as readonly string[]).includes(d);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { doc } = await params;
  const { locale, m } = await pageLocale(params);
  if (!isDoc(doc)) return {};
  return pageMeta({ locale, path: '/legal/' + doc, title: stripEm(m.legal.docs[doc].title), description: m.legal.notice });
}

export default async function Page({ params }: Props) {
  const { doc } = await params;
  const { m } = await pageLocale(params);
  if (!isDoc(doc)) notFound();
  return <LegalPage m={m.legal} doc={doc} />;
}
