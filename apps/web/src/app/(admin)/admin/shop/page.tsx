import { Suspense } from 'react';
import { ShopAdmin } from '@/components/admin/Admin';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ShopAdmin />
    </Suspense>
  );
}
