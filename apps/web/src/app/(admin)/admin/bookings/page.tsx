import { Suspense } from 'react';
import { BookingsAdmin } from '@/components/admin/Admin';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <BookingsAdmin />
    </Suspense>
  );
}
