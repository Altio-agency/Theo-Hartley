import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JournalPost } from '@/components/pages/Story';
import { brand } from '@/data/brand.config';
import { photoSrc } from '@/data/photos';
import { posts } from '@/data/site';
import { pageLocale } from '@/lib/page';
import { absoluteUrl, breadcrumbLd, jsonLd, localePath, pageMeta } from '@/lib/seo';

type Props = { params: Promise<{ locale: string; slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => brand.locales.flatMap((locale) => posts.map((p) => ({ locale, slug: p.slug })));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { locale, m } = await pageLocale(params);
  const meta = posts.find((p) => p.slug === slug);
  if (!meta) return {};
  const post = m.site.journal.posts[slug as keyof typeof m.site.journal.posts];
  return pageMeta({ locale, path: '/journal/' + slug, title: post.title, description: post.excerpt, image: photoSrc(meta.cover, 1600) });
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const { locale, m } = await pageLocale(params);
  const meta = posts.find((p) => p.slug === slug);
  if (!meta) notFound();
  const post = m.site.journal.posts[slug as keyof typeof m.site.journal.posts];
  const ld = { '@context': 'https://schema.org', '@type': 'Article', headline: post.title, description: post.excerpt, datePublished: meta.date, author: { '@type': 'Person', name: brand.name }, image: absoluteUrl(photoSrc(meta.cover, 1600)), mainEntityOfPage: absoluteUrl(localePath(locale, '/journal/' + slug)) };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbLd([{ name: m.site.journal.seoTitle, path: '/journal' }, { name: post.title, path: '/journal/' + slug }], locale)) }} />
      <JournalPost m={m.site.journal} slug={slug} />
    </>
  );
}
