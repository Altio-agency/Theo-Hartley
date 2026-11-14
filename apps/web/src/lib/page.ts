import { notFound } from 'next/navigation';
import { brand, type Locale } from '@/data/brand.config';
import { getMessages, hasLocale } from '@/i18n';

export type LocaleParams = { params: Promise<{ locale: string }> };

/** Validates the locale segment of a page and returns it with the page copy. */
export async function pageLocale(params: Promise<{ locale: string }>): Promise<{ locale: Locale; m: ReturnType<typeof getMessages> }> {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  return { locale, m: getMessages(locale) };
}

export const localeParams = () => brand.locales.map((locale) => ({ locale }));

/** Every locale combined with a list of slugs, for static export of detail pages. */
export const withLocales = <T extends string>(key: string, values: readonly T[]) =>
  brand.locales.flatMap((locale) => values.map((v) => ({ locale, [key]: v })));
