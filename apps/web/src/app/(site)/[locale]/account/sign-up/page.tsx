import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SignUpPage } from '@/components/account/Account';
import { pageLocale, type LocaleParams } from '@/lib/page';
import { pageMeta } from '@/lib/seo';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, m } = await pageLocale(params);
  return pageMeta({ locale, path: '/account/sign-up', title: m.account.signUp.seoTitle, noindex: true });
}

export default async function Page({ params }: LocaleParams) {
  const { m } = await pageLocale(params);
  return (
    <Suspense fallback={null}>
      <SignUpPage m={m.account.signUp} />
    </Suspense>
  );
}
