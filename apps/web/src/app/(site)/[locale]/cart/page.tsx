import type { Metadata } from 'next';
import { CartPage } from '@/components/pages/Shop';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/cart', title: m.site.cart.seoTitle, noindex: true });
}

export default async function Page({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <CartPage m={m.site.cart} />
  );
}
