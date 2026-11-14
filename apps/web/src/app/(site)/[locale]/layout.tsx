import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import '@/styles/globals.scss';
import { CookieBanner, Footer, Header, TopBar } from '@/components/layout/Chrome';
import { ToastProvider } from '@/components/ui/Toast';
import { brand, isRtl } from '@/data/brand.config';
import { getMessages, hasLocale } from '@/i18n';
import { Providers } from '@/lib/i18n-client';
import { jsonLd, organizationLd } from '@/lib/seo';

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return brand.locales.map((locale) => ({ locale }));
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover', // lets the layout use the whole iPhone screen; safe-area padding keeps content clear of the notch
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#2336c7' },
    { media: '(prefers-color-scheme: dark)', color: '#0a1020' },
  ],
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return {
    metadataBase: new URL(brand.siteUrl),
    applicationName: brand.name,
    icons: { icon: '/icon.svg', apple: '/icons/apple-touch-icon.png' },
    manifest: '/manifest.webmanifest',
    formatDetection: { telephone: false },
    other: { 'content-language': locale },
  };
}

// Sets the saved theme before the first paint so there is no flash.
const themeScript = `try{var t=localStorage.getItem('th-theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}`;

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const m = getMessages(locale);
  return (
    <html lang={locale} dir={isRtl(locale) ? 'rtl' : 'ltr'} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(organizationLd(locale)) }} />
      </head>
      <body>
        <Providers locale={locale} common={m.common}>
          <ToastProvider>
            <a className="skip-link" href="#main">
              {m.common.skip}
            </a>
            <TopBar />
            <Header />
            <main id="main" tabIndex={-1}>
              {children}
            </main>
            <Footer />
            <CookieBanner />
          </ToastProvider>
        </Providers>
      </body>
    </html>
  );
}
