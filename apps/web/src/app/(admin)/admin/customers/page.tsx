import { Suspense } from 'react';
import { CustomersAdmin } from '@/components/admin/Admin';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CustomersAdmin />
    </Suspense>
  );
}
