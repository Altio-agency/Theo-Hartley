import type { MetadataRoute } from 'next';
import { brand } from '@/data/brand.config';
import { journeys } from '@/data/journeys';
import { legalDocs, posts, shopPhotos } from '@/data/site';
import { absoluteUrl, localePath } from '@/lib/seo';

export const dynamic = 'force-static';

// Public, indexable pages only. Account, cart, booking and admin pages are noindex and left out.
const fixed = ['/', '/journeys', '/the-bus', '/gallery', '/prints', '/journal', '/about', '/faq', '/contact', '/data-request'];

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    ...fixed,
    ...journeys.filter((j) => j.status !== 'draft').map((j) => `/journeys/${j.slug}`),
    ...posts.map((p) => `/journal/${p.slug}`),
    ...shopPhotos.map((id) => `/prints/${id}`),
    ...legalDocs.map((d) => `/legal/${d}`),
  ];
  return paths.flatMap((p) =>
    brand.locales.map((locale) => ({
      url: absoluteUrl(localePath(locale, p)),
      changeFrequency: p === '/' || p === '/journeys' ? ('weekly' as const) : ('monthly' as const),
      priority: p === '/' ? 1 : p === '/journeys' ? 0.9 : 0.6,
      alternates: { languages: Object.fromEntries(brand.locales.map((l) => [l, absoluteUrl(localePath(l, p))])) },
    })),
  );
}
