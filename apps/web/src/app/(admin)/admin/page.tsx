import { Suspense } from 'react';
import { Dashboard } from '@/components/admin/Admin';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Dashboard />
    </Suspense>
  );
}
