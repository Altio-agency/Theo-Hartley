'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { brand, type Currency, type Locale } from '@/data/brand.config';
import { nextJourney } from '@/data/journeys';
import { fmt } from '@/i18n';
import { pathFor, useCurrency, useI18n } from '@/lib/i18n-client';
import { currentUser, seatsFor, useDemo, resetDemo } from '@/lib/store';
import { useDialog } from '@/lib/useDialog';
import { Button, LocLink } from '@/components/ui/Primitives';
import styles from './Chrome.module.scss';

export function Monogram({ size = 34 }: { size?: number }) {
  return (
    <svg viewBox="0 0 44 40" width={size} height={Math.round(size * 0.91)} aria-hidden="true" fill="currentColor">
      <rect x="4" y="6" width="20" height="5" rx="1" />
      <rect x="12" y="6" width="5" height="28" rx="1" />
      <rect x="24" y="6" width="5" height="28" rx="1" />
      <rect x="37" y="6" width="5" height="28" rx="1" />
      <rect x="24" y="18" width="18" height="5" />
    </svg>
  );
}

export function Logo({ onDark }: { onDark?: boolean }) {
  return (
    <LocLink href="/" className={`${styles.logo} ${onDark ? styles.logoDark : ''}`} aria-label={`${brand.name}, home`}>
      <span className={styles.logoMark}>
        <Monogram />
      </span>
      <span className={styles.logoName}>{brand.name}</span>
    </LocLink>
  );
}

const NAV = [
  { key: 'journeys', href: '/journeys' },
  { key: 'bus', href: '/the-bus' },
  { key: 'gallery', href: '/gallery' },
  { key: 'prints', href: '/prints' },
  { key: 'journal', href: '/journal' },
  { key: 'about', href: '/about' },
] as const;

export function TopBar() {
  const { t, locale } = useI18n();
  const demo = useDemo();
  const j = nextJourney;
  const left = seatsFor(demo, j.slug).seats;
  const date = new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { day: '2-digit', month: '2-digit', timeZone: brand.timeZone }).format(new Date(j.start));
  return (
    <div className={styles.topbar}>
      <div className={`container ${styles.topbarInner}`}>
        <span className={styles.topbarLead}>
          <span className={styles.dot} aria-hidden="true" />
          {t.topbar.next} {date}
        </span>
        <span className={styles.topbarMid}>
          {brand.name.split(' ')[0]} · {j.towns[0]} → {j.towns[j.towns.length - 1]} · {fmt(t.units.days, { n: j.days })}
        </span>
        <LocLink href={`/journeys/${j.slug}`} className={styles.topbarLink}>
          {fmt(t.topbar.tail, { left })}
        </LocLink>
      </div>
    </div>
  );
}

export function ThemeToggle() {
  const { t } = useI18n();
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === 'dark'), []);
  const toggle = () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem('th-theme', next);
    } catch {
      /* storage blocked */
    }
    setDark(!dark);
  };
  return (
    <button type="button" className={styles.iconBtn} onClick={toggle} aria-label={t.nav.theme} aria-pressed={dark}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        {dark ? <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" /> : <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>}
      </svg>
    </button>
  );
}

export function LocaleSwitch() {
  const { locale, t } = useI18n();
  const pathname = usePathname() ?? `/${locale}/`;
  const rest = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, '') || '/';
  return (
    <nav className={styles.langs} aria-label={t.nav.language}>
      {brand.locales.map((l: Locale, i: number) => (
        <span key={l}>
          {i > 0 && <span aria-hidden="true"> / </span>}
          <Link prefetch={false} href={`/${l}${rest.startsWith('/') ? rest : `/${rest}`}`} hrefLang={l} lang={l} aria-current={l === locale ? 'true' : undefined} className={l === locale ? styles.langOn : styles.lang}>
            {l.toUpperCase()}
          </Link>
        </span>
      ))}
    </nav>
  );
}

function AccountButton() {
  const { t } = useI18n();
  const demo = useDemo();
  const user = currentUser(demo);
  if (user) {
    return (
      <LocLink href="/account/bookings" className={styles.me} aria-label={t.nav.account}>
        <span className={styles.meMark}>{user.firstName.charAt(0).toUpperCase()}</span>
        <span className={styles.meName}>{user.firstName}</span>
      </LocLink>
    );
  }
  return (
    <LocLink href="/journeys" className="hbtn">
      {t.nav.bookSeat}
    </LocLink>
  );
}

export function Header() {
  const { t } = useI18n();
  const pathname = usePathname() ?? '';
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useDialog(menuRef, open, () => setOpen(false));
  useEffect(() => setOpen(false), [pathname]);

  const isActive = (href: string) => pathname.replace(/^\/[a-z]{2}/, '').startsWith(href);

  return (
    <header className={styles.header}>
      <div className={`container ${styles.headerInner}`}>
        <Logo />
        <nav className={styles.nav} aria-label={t.nav.main}>
          {NAV.map((n) => (
            <LocLink key={n.key} href={n.href} className={`${styles.navLink} ${isActive(n.href) ? styles.navOn : ''}`} aria-current={isActive(n.href) ? 'page' : undefined}>
              {t.nav[n.key]}
            </LocLink>
          ))}
        </nav>
        <div className={styles.actions}>
          <span className={styles.desktopOnly}>
            <LocaleSwitch />
          </span>
          <ThemeToggle />
          <span className={styles.desktopOnly}>
            <AccountButton />
          </span>
          <button type="button" className={`${styles.iconBtn} ${styles.menuBtn}`} onClick={() => setOpen(true)} aria-expanded={open} aria-controls="mobile-menu" aria-label={t.nav.menu}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M3 7h18M3 12h18M3 17h18" />
            </svg>
          </button>
        </div>
      </div>
      {open && (
        <div id="mobile-menu" ref={menuRef} className={styles.menu} role="dialog" aria-modal="true" aria-label={t.nav.menu} tabIndex={-1}>
          <div className={`container ${styles.menuTop}`}>
            <Logo />
            <button type="button" className={styles.iconBtn} onClick={() => setOpen(false)} aria-label={t.nav.close}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M5 5l14 14M19 5L5 19" />
              </svg>
            </button>
          </div>
          <nav className={`container ${styles.menuList}`} aria-label={t.nav.main}>
            {NAV.map((n) => (
              <LocLink key={n.key} href={n.href} className={styles.menuLink} onClick={() => setOpen(false)}>
                {t.nav[n.key]}
              </LocLink>
            ))}
          </nav>
          <div className={`container ${styles.menuFoot}`}>
            <AccountButton />
            <LocaleSwitch />
          </div>
        </div>
      )}
    </header>
  );
}

export function Footer() {
  const { t } = useI18n();
  const { currency, setCurrency } = useCurrency();
  const [email, setEmail] = useState('');
  const [joined, setJoined] = useState(false);
  const year = new Date().getFullYear();

  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.cols}>
          <div className={styles.about}>
            <Logo onDark />
            <p className={styles.aboutText}>{fmt(t.footer.tagline, { base: brand.base })}</p>
            <div className={styles.contact}>
              <a href={`https://wa.me/${brand.whatsapp}`} target="_blank" rel="noopener noreferrer">
                WhatsApp
              </a>
              <a href={`mailto:${brand.email}`}>{brand.email}</a>
            </div>
          </div>
          <div>
            <h2 className={styles.colTitle}>{t.footer.explore}</h2>
            <ul className={styles.list}>
              {NAV.slice(0, 5).map((n) => (
                <li key={n.key}>
                  <LocLink href={n.href}>{t.nav[n.key]}</LocLink>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className={styles.colTitle}>{t.footer.help}</h2>
            <ul className={styles.list}>
              <li><LocLink href="/faq">{t.footer.faq}</LocLink></li>
              <li><LocLink href="/contact">{t.footer.contact}</LocLink></li>
              <li><LocLink href="/legal/terms-of-travel">{t.footer.terms}</LocLink></li>
              <li><LocLink href="/legal/privacy">{t.footer.privacy}</LocLink></li>
              <li><LocLink href="/data-request">{t.footer.data}</LocLink></li>
            </ul>
          </div>
          <div>
            <h2 className={styles.colTitle}>{t.footer.letters}</h2>
            <p className={styles.small}>{t.footer.lettersText}</p>
            <form
              className={styles.news}
              onSubmit={(e) => {
                e.preventDefault();
                if (/.+@.+\..+/.test(email)) setJoined(true);
              }}
            >
              <label className="sr-only" htmlFor="footer-email">
                {t.footer.emailLabel}
              </label>
              <input id="footer-email" type="email" inputMode="email" autoComplete="email" placeholder={t.footer.emailPlaceholder} value={email} onChange={(e) => setEmail(e.target.value)} className={styles.newsInput} />
              <button type="submit" className={styles.newsBtn}>
                {t.footer.join}
              </button>
            </form>
            {joined && <p className={styles.joined} role="status">{t.footer.joined}</p>}
          </div>
        </div>
        <div className={styles.bottom}>
          <span>{fmt(t.footer.rights, { year, name: brand.name })}</span>
          <span className={styles.prefs}>
            <LocaleSwitch />
            <label className={styles.currency}>
              <span className="sr-only">{t.footer.currency}</span>
              <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} aria-label={t.footer.currency}>
                {brand.currencies.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
          </span>
          <span className={styles.legalLinks}>
            <LocLink href="/legal/cookies">{t.footer.cookies}</LocLink>
            <LocLink href="/legal/accessibility">{t.footer.accessibility}</LocLink>
            <LocLink href="/legal/terms-of-sale">{t.footer.sale}</LocLink>
          </span>
        </div>
        {brand.demoMode && (
          <div className={styles.demo}>
            <span>{t.demo.banner}</span>
            <button type="button" onClick={() => resetDemo()}>{t.demo.reset}</button>
            <Link prefetch={false} href="/admin/login/">Admin</Link>
          </div>
        )}
        <p className={styles.credit}>
          {t.footer.demoCredit}{' '}
          <a href="https://altioagency.com" target="_blank" rel="noopener">
            Altio
          </a>
        </p>
      </div>
    </footer>
  );
}

export function CookieBanner() {
  const { t } = useI18n();
  const [state, setState] = useState<'hidden' | 'banner' | 'prefs'>('hidden');
  const [analytics, setAnalytics] = useState(false);
  const prefsRef = useRef<HTMLDivElement>(null);
  useDialog(prefsRef, state === 'prefs', () => setState('banner'));

  useEffect(() => {
    try {
      if (!window.localStorage.getItem('th-consent')) setState('banner');
    } catch {
      setState('banner');
    }
  }, []);

  const save = (choice: 'necessary' | 'all') => {
    try {
      window.localStorage.setItem('th-consent', JSON.stringify({ analytics: choice === 'all' || analytics, at: new Date().toISOString() }));
    } catch {
      /* storage blocked: the choice applies to this visit only */
    }
    setState('hidden');
  };

  if (state === 'hidden') return null;
  return (
    <>
      <div className={styles.cookie} role="region" aria-label={t.cookie.title}>
        <div className={styles.cookieText}>
          <b>{t.cookie.title}</b>
          <p>{t.cookie.text}</p>
        </div>
        <div className={styles.cookieActions}>
          <button type="button" className="tbtn tbtn--line" onClick={() => save('necessary')}>{t.cookie.necessary}</button>
          <button type="button" className="tbtn tbtn--line" onClick={() => setState('prefs')}>{t.cookie.prefs}</button>
          <button type="button" className="tbtn tbtn--lime" onClick={() => save('all')}>{t.cookie.accept}</button>
        </div>
      </div>
      {state === 'prefs' && (
        <div className={styles.scrim}>
          <div ref={prefsRef} className={`box box--pad-lg ${styles.prefsBox}`} role="dialog" aria-modal="true" aria-label={t.cookie.prefsTitle} tabIndex={-1}>
            <h2 className="title">{t.cookie.prefsTitle}</h2>
            <div className="stack" style={{ marginBlock: '1.5rem' }}>
              <label className="check"><input type="checkbox" checked disabled readOnly /><span>{t.cookie.necessaryLabel}</span></label>
              <label className="check"><input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} /><span>{t.cookie.analyticsLabel}</span></label>
            </div>
            <Button onClick={() => save('necessary')} size="sm" arrow={false}>{t.cookie.savePrefs}</Button>
          </div>
        </div>
      )}
    </>
  );
}

export { pathFor };
