import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JourneyDetail } from '@/components/journeys/Journeys';
import { getJourney, journeys } from '@/data/journeys';
import { pageLocale } from '@/lib/page';
import { breadcrumbLd, jsonLd, pageMeta, absoluteUrl, localePath } from '@/lib/seo';
import { brand } from '@/data/brand.config';
import { photoSrc } from '@/data/photos';

type Props = { params: Promise<{ locale: string; slug: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return brand.locales.flatMap((locale) => journeys.filter((j) => j.status !== 'draft').map((j) => ({ locale, slug: j.slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { locale, m } = await pageLocale(params);
  const j = getJourney(slug);
  if (!j) return {};
  const c = m.journeys.items[slug as keyof typeof m.journeys.items];
  return pageMeta({ locale, path: `/journeys/${slug}`, title: c.title, description: c.tagline, image: photoSrc(j.cover, 1600) });
}

export default async function JourneyPage({ params }: Props) {
  const { slug } = await params;
  const { locale, m } = await pageLocale(params);
  const j = getJourney(slug);
  if (!j || j.status === 'draft') notFound();
  const c = m.journeys.items[slug as keyof typeof m.journeys.items];
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'TouristTrip',
    name: c.title,
    description: c.tagline,
    touristType: 'Small group',
    itinerary: j.towns.map((t) => ({ '@type': 'Place', name: t })),
    offers: { '@type': 'Offer', price: (j.price / 100).toFixed(2), priceCurrency: 'EUR', availability: j.status === 'open' ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut', url: absoluteUrl(localePath(locale, `/journeys/${slug}`)) },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbLd([{ name: m.journeys.detail.breadcrumb, path: '/journeys' }, { name: c.title, path: `/journeys/${slug}` }], locale)) }} />
      <JourneyDetail journey={j} m={m.journeys} />
    </>
  );
}
