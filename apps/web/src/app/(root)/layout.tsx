import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/instrument-serif/400.css';
import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource/dm-mono/400.css';
import '@/styles/globals.scss';

export const metadata: Metadata = { title: 'Theo Hartley', robots: { index: false } };

// The root address only forwards to the default language (see page.tsx).
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
