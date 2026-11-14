import type { Metadata } from 'next';
import { Suspense } from 'react';
import GalleryPage from '@/components/pages/Gallery';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/gallery', title: m.site.gallery.seoTitle, description: m.site.gallery.seoDescription, image: '/images/dunes-last-light-1600.webp' });
}

export default async function Page({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <Suspense fallback={null}>
      <GalleryPage m={m.site.gallery} />
    </Suspense>
  );
}
