'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { brand, type Currency, type Locale } from '@/data/brand.config';
import { formatMoney } from '@/lib/format';
import type { Messages } from '@/i18n';

type I18nValue = { locale: Locale; t: Messages['common'] };
const I18nContext = createContext<I18nValue | null>(null);

type CurrencyValue = { currency: Currency; setCurrency: (c: Currency) => void };
const CurrencyContext = createContext<CurrencyValue>({ currency: brand.currency, setCurrency: () => undefined });

const CURRENCY_KEY = 'th-currency';

export function Providers({ locale, common, children }: { locale: Locale; common: Messages['common']; children: ReactNode }) {
  const [currency, setCurrencyState] = useState<Currency>(brand.currency);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CURRENCY_KEY) as Currency | null;
      if (saved && brand.currencies.includes(saved)) setCurrencyState(saved);
    } catch {
      /* storage blocked */
    }
  }, []);

  const setCurrency = useCallback((c: Currency) => {
    setCurrencyState(c);
    try {
      window.localStorage.setItem(CURRENCY_KEY, c);
    } catch {
      /* storage blocked */
    }
  }, []);

  const i18n = useMemo(() => ({ locale, t: common }), [locale, common]);
  const money = useMemo(() => ({ currency, setCurrency }), [currency, setCurrency]);
  return (
    <I18nContext.Provider value={i18n}>
      <CurrencyContext.Provider value={money}>{children}</CurrencyContext.Provider>
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nValue {
  const v = useContext(I18nContext);
  if (!v) throw new Error('useI18n must be used inside <Providers>');
  return v;
}

export const useCurrency = () => useContext(CurrencyContext);

/** Locale-prefixed path with the trailing slash the static export uses: pathFor('fr', '/journeys') -> /fr/journeys/ */
export function pathFor(locale: Locale, href: string): string {
  if (/^(https?:|mailto:|tel:|#)/.test(href)) return href;
  const clean = href === '/' ? '' : href.replace(/\/+$/, '');
  const [path, query] = clean.split('?');
  return `/${locale}${path}/${query ? `?${query}` : ''}`;
}

export function useFormatMoney() {
  const { locale } = useI18n();
  const { currency } = useCurrency();
  return useCallback((minor: number) => formatMoney(minor, currency, locale), [currency, locale]);
}
