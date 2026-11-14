import { Suspense } from 'react';
import { MessagesAdmin } from '@/components/admin/Admin';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MessagesAdmin />
    </Suspense>
  );
}
