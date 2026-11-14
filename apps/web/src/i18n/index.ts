import { brand, type Locale } from '@/data/brand.config';
import { en } from './en';
import { fr } from './fr';
import type { DeepString } from './types';

// The English dictionary is the source of truth. Every other language must match its shape (checked by the compiler).
export type Messages = DeepString<typeof en>;

const dictionaries: Record<Locale, Messages> = { en, fr };

export const locales = brand.locales;
export const hasLocale = (value: string): value is Locale => (locales as readonly string[]).includes(value);
export const getMessages = (locale: Locale): Messages => dictionaries[locale] ?? dictionaries[brand.defaultLocale];

/** Fill {placeholders}: fmt('{n} days', { n: 9 }) */
export function fmt(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => (key in vars ? String(vars[key]) : `{${key}}`));
}

/** Split 'The long *way round* Morocco.' into plain and emphasised parts. */
export function splitEm(text: string): { text: string; em: boolean }[] {
  return text
    .split('*')
    .map((part, i) => ({ text: part, em: i % 2 === 1 }))
    .filter((p) => p.text.length > 0);
}

export const stripEm = (text: string) => text.replace(/\*/g, '');
