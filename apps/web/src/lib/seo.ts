import type { Metadata } from 'next';
import { brand, type Locale } from '@/data/brand.config';
import { getMessages, stripEm } from '@/i18n';

const abs = (path: string) => new URL(path, brand.siteUrl).toString();

/** Locale-prefixed path with trailing slash (matches next.config trailingSlash). */
export const localePath = (locale: Locale, path: string) => `/${locale}${path === '/' ? '' : path.replace(/\/+$/, '')}/`;

type Input = {
  locale: Locale;
  path: string; // path without the locale, e.g. '/journeys'
  title?: string; // page title (the site name is appended); omit for the home page
  description?: string;
  image?: string;
  noindex?: boolean;
};

/** Search snippets read best at 110 to 155 characters: a short description gets the site line added, a long one is cut at a word. */
export function fitDescription(text: string, suffix: string): string {
  let d = text.trim();
  if (d.length < 110) d = `${d} ${suffix}`;
  if (d.length > 155) d = `${d.slice(0, 154).replace(/\s+\S*$/, '').replace(/[,;:.\s]+$/, '')}…`;
  return d;
}

/** One place for titles, canonical URLs, hreflang alternates and social cards. Titles up to 60 characters, descriptions 120-155. */
export function pageMeta({ locale, path, title, description, image = '/og.jpg', noindex }: Input): Metadata {
  const common = getMessages(locale).common;
  const t = title ? `${stripEm(title)} · ${brand.name}` : common.siteTitle;
  const d = fitDescription(description ?? common.siteDescription, common.descriptionSuffix);
  const languages: Record<string, string> = {};
  for (const l of brand.locales) languages[l] = abs(localePath(l, path));
  languages['x-default'] = abs(localePath(brand.defaultLocale, path));
  return {
    title: { absolute: t },
    description: d,
    alternates: { canonical: abs(localePath(locale, path)), languages },
    openGraph: {
      title: t,
      description: d,
      url: abs(localePath(locale, path)),
      siteName: brand.name,
      locale: locale === 'fr' ? 'fr_FR' : 'en_GB',
      type: 'website',
      images: [{ url: abs(image), width: 1200, height: 630, alt: brand.name }],
    },
    twitter: { card: 'summary_large_image', title: t, description: d, images: [abs(image)] },
    robots: noindex ? { index: false, follow: false } : undefined,
  };
}

/** Safe JSON-LD: "<" is escaped so the data can never close the script tag. */
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

export function organizationLd(locale: Locale) {
  const m = getMessages(locale).common;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TravelAgency',
        '@id': abs('/#business'),
        name: brand.name,
        description: m.siteDescription,
        url: abs(`/${locale}/`),
        image: abs('/og.jpg'),
        telephone: brand.phone,
        email: brand.email,
        address: { '@type': 'PostalAddress', addressLocality: 'Tangier', addressCountry: 'MA' },
        areaServed: 'MA',
        sameAs: [brand.social.instagram, brand.social.youtube],
      },
      { '@type': 'WebSite', '@id': abs('/#website'), url: abs('/'), name: brand.name, inLanguage: brand.locales },
    ],
  };
}

export const breadcrumbLd = (items: { name: string; path: string }[], locale: Locale) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(localePath(locale, it.path)) })),
});

export const absoluteUrl = abs;
