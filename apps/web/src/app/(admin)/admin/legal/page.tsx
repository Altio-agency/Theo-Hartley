import { Suspense } from 'react';
import { LegalAdmin } from '@/components/admin/Admin';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <LegalAdmin />
    </Suspense>
  );
}
