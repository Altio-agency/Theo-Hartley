import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/en';
import { fr } from '@/i18n/fr';

// Every language must have exactly the same keys, no empty text, and the same {placeholders} as English.
const flat = (value: unknown, prefix = ''): Record<string, string> => {
  if (typeof value === 'string') return { [prefix]: value };
  if (Array.isArray(value)) return value.reduce<Record<string, string>>((acc, v, i) => ({ ...acc, ...flat(v, `${prefix}[${i}]`) }), {});
  if (value && typeof value === 'object') return Object.entries(value).reduce<Record<string, string>>((acc, [k, v]) => ({ ...acc, ...flat(v, prefix ? `${prefix}.${k}` : k) }), {});
  return {};
};
const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');

describe('translations', () => {
  const a = flat(en);
  const b = flat(fr);
  it('French has every English key and nothing extra', () => {
    expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
  });
  it('no empty strings (except intentional blanks in English)', () => {
    const empty = Object.entries(b).filter(([k, v]) => v.trim() === '' && a[k]?.trim() !== '');
    expect(empty).toEqual([]);
  });
  it('placeholders match', () => {
    const bad = Object.keys(a).filter((k) => holes(a[k]) !== holes(b[k] ?? ''));
    expect(bad).toEqual([]);
  });
  it('emphasis stars are balanced', () => {
    const bad = Object.entries({ ...a, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [`fr:${k}`, v])) }).filter(([, v]) => (v.match(/\*/g) ?? []).length % 2 === 1);
    expect(bad).toEqual([]);
  });
});
