import { brand } from '@/data/brand.config';
import type { Currency, Locale } from '@/lib/types';

const tag = (locale: Locale) => (locale === 'fr' ? 'fr-FR' : 'en-GB');

/** Convert from the stored EUR minor units to the selected display currency (display only). */
export function convert(minor: number, to: Currency): number {
  return Math.round(minor * brand.rates[to]);
}

export function formatMoney(minor: number, currency: Currency, locale: Locale): string {
  return new Intl.NumberFormat(tag(locale), {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(convert(minor, currency) / 100);
}

type DateStyle = 'short' | 'long' | 'day' | 'monthYear' | 'time' | 'dateTime';

export function formatDate(iso: string, locale: Locale, style: DateStyle = 'short'): string {
  const d = new Date(iso);
  const opts: Record<DateStyle, Intl.DateTimeFormatOptions> = {
    short: { day: 'numeric', month: 'short' },
    long: { day: 'numeric', month: 'long', year: 'numeric' },
    day: { day: '2-digit' },
    monthYear: { month: 'long', year: 'numeric' },
    time: { hour: '2-digit', minute: '2-digit' },
    dateTime: { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
  };
  return new Intl.DateTimeFormat(tag(locale), { ...opts[style], timeZone: brand.timeZone }).format(d);
}

export function formatMonth(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(tag(locale), { month: 'short', timeZone: brand.timeZone }).format(new Date(iso));
}

export function dateRange(startIso: string, endIso: string, locale: Locale): string {
  return `${formatDate(startIso, locale, 'short')} – ${formatDate(endIso, locale, 'short')}`;
}

export function splitRemaining(ms: number): { h: number; m: number; s: number } {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 };
}

export const pad2 = (n: number) => String(n).padStart(2, '0');

export function whatsappLink(text: string): string {
  return `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(text)}`;
}
