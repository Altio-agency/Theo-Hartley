'use client';

import { useEffect } from 'react';
import { brand } from '@/data/brand.config';

// A static site cannot read the browser language on the server, so the first visit is forwarded here, in the browser.
export default function RootRedirect() {
  useEffect(() => {
    const preferred = (navigator.language || '').slice(0, 2).toLowerCase();
    const target = (brand.locales as string[]).includes(preferred) ? preferred : brand.defaultLocale;
    window.location.replace(`/${target}/`);
  }, []);
  return (
    <noscript>
      <meta httpEquiv="refresh" content={`0;url=/${brand.defaultLocale}/`} />
      <p style={{ padding: '2rem' }}>
        {brand.locales.map((l) => (
          <a key={l} href={`/${l}/`} style={{ marginInlineEnd: '1rem' }}>
            {l.toUpperCase()}
          </a>
        ))}
      </p>
    </noscript>
  );
}
