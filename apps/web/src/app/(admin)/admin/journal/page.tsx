import { Suspense } from 'react';
import { JournalAdmin } from '@/components/admin/Admin';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <JournalAdmin />
    </Suspense>
  );
}
