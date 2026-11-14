import { Suspense } from 'react';
import { OrdersAdmin } from '@/components/admin/Admin';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <OrdersAdmin />
    </Suspense>
  );
}
