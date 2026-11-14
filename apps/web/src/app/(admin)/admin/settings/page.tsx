import { Suspense } from 'react';
import { SettingsAdmin } from '@/components/admin/Admin';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <SettingsAdmin />
    </Suspense>
  );
}
