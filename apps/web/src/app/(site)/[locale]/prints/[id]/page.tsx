import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PhotoDetail } from '@/components/pages/Shop';
import { brand } from '@/data/brand.config';
import { photo, photoSrc } from '@/data/photos';
import { shopMeta, shopPhotos } from '@/data/site';
import { pageLocale } from '@/lib/page';
import { absoluteUrl, jsonLd, pageMeta } from '@/lib/seo';

type Props = { params: Promise<{ locale: string; id: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => brand.locales.flatMap((locale) => shopPhotos.map((id) => ({ locale, id })));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { locale, m } = await pageLocale(params);
  if (!shopPhotos.includes(id)) return {};
  return pageMeta({ locale, path: '/prints/' + id, title: photo(id).cap[locale], description: `${photo(id).cap[locale]}, ${shopMeta[id].place}. ${m.site.shop.seoDescription}`, image: photoSrc(id, 1600) });
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  const { locale, m } = await pageLocale(params);
  if (!shopPhotos.includes(id)) notFound();
  const meta = photo(id);
  const ld = { '@context': 'https://schema.org', '@type': 'ImageObject', name: meta.cap[locale], description: meta.alt[locale], contentUrl: absoluteUrl(photoSrc(id, 1600)), creator: { '@type': 'Person', name: brand.name } };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <PhotoDetail m={m.site.photo} id={id} />
    </>
  );
}
