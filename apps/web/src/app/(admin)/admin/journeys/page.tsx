import { Suspense } from 'react';
import { JourneysAdmin } from '@/components/admin/Admin';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <JourneysAdmin />
    </Suspense>
  );
}
