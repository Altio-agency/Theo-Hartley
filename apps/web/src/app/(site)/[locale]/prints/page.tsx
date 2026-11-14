import type { Metadata } from 'next';
import { ShopList } from '@/components/pages/Shop';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/prints', title: m.site.shop.seoTitle, description: m.site.shop.seoDescription });
}

export default async function Page({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <ShopList m={m.site.shop} />
  );
}
