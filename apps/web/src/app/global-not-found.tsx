import type { Metadata } from 'next';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource/dm-mono/400.css';
import '@/styles/globals.scss';
import { brand } from '@/data/brand.config';
import { getMessages } from '@/i18n';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };

// Used for every address that does not exist (the static host serves it as 404.html).
export default function GlobalNotFound() {
  const m = getMessages(brand.defaultLocale).site.notFound;
  return (
    <html lang={brand.defaultLocale}>
      <body>
        <main className="container page-head" style={{ minHeight: '80svh', display: 'grid', alignContent: 'center', gap: '1.5rem' }}>
          <div className="eyebrow">{m.kicker}</div>
          <h1 className="display-1">{m.title}</h1>
          <p className="lead">{m.text}</p>
          <p>
            <a className="link-underline" href={`/${brand.defaultLocale}/`}>
              {m.home}
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
