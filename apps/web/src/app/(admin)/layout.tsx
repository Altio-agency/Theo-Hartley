import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import '@/styles/globals.scss';
import { ToastProvider } from '@/components/ui/Toast';
import { getMessages } from '@/i18n';
import { Providers } from '@/lib/i18n-client';

export const metadata: Metadata = { title: { absolute: 'Owner area' }, robots: { index: false, follow: false } };

// The owner area is English only, never indexed, and shares the design tokens with the public site.
export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('th-theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}" }} />
      </head>
      <body>
        <Providers locale="en" common={getMessages('en').common}>
          <ToastProvider>{children}</ToastProvider>
        </Providers>
      </body>
    </html>
  );
}
